// Integration tests run against a disposable PostgreSQL cluster, never the app database.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import type { Server } from 'node:http';
import EmbeddedPostgres from 'embedded-postgres';

const probe = net.createServer();
await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = (probe.address() as net.AddressInfo).port;
await new Promise<void>(resolve => probe.close(() => resolve()));
const pg = new EmbeddedPostgres({ databaseDir: await mkdtemp(path.join(os.tmpdir(), 'amirant-promotions-')), user: 'postgres', password: 'test-only', port, persistent: false, initdbFlags: ['--no-locale', '--encoding=UTF8'] });
let http: Server | undefined;
let closeDatabase: (() => Promise<void>) | undefined;
try {
  await pg.initialise(); await pg.start(); await pg.createDatabase('promotions_test');
  process.env.DATABASE_URL = `postgres://postgres:test-only@localhost:${port}/promotions_test`;
  process.env.DATABASE_URL_FILE = '';
  process.env.OTP_GATEWAY_URL = '';
  process.env.IPPANEL_API_KEY = '';
  process.env.IPPANEL_TOKEN = '';
  Object.assign(process.env, { NODE_ENV: 'test' });
  const { db } = await import('../src/db/index');
  closeDatabase = () => db.$client.end();
  const { initDatabaseIfNeeded } = await import('../src/db/init');
  const s = await import('../src/db/schema');
  const { eq } = await import('drizzle-orm');
  const { default: app } = await import('../server');
  await initDatabaseIfNeeded(); await initDatabaseIfNeeded();
  for (const [uid, phone, role] of [['test-admin', '09121110000', 'admin'], ['test-referrer', '09121110001', 'customer'], ['test-buyer', '09121110002', 'customer']] as const) {
    await db.insert(s.users).values({ uid, phoneNumber: phone, firstName: 'تست', lastName: uid, role, dateJoined: 'test', walletBalance: 1000000 });
    await db.insert(s.sessions).values({ token: uid, userId: uid, expiresAt: new Date(Date.now() + 3600000) });
  }
  await db.insert(s.services).values({ id: 'test-service', title: 'خدمت تست', description: 'test', price: 100000, estCompletionDays: 1, category: 'test', requiredDocuments: [], formSchema: [], isActive: true, icon: 'FileText' });
  http = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => http!.once('listening', resolve));
  const origin = `http://127.0.0.1:${(http.address() as net.AddressInfo).port}`;
  async function api(url: string, method = 'GET', body?: unknown, token = 'test-admin', cookie = '') {
    const res = await fetch(origin + '/api/v1' + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') || '' };
  }
  assert.equal((await api('/admin/promotions', 'GET', undefined, '')).status, 401);
  assert.equal((await api('/admin/promotions', 'GET', undefined, 'test-buyer')).status, 403);
  assert.equal((await api('/auth/register', 'POST', { phoneNumber: '09121119999', firstName: 'test', lastName: 'test' }, '')).status, 410);
  assert.equal((await api('/admin/promotions/referrals', 'PUT', { enabled: true, reward: 25000 })).status, 200);
  const ref = await api('/referrals/me', 'GET', undefined, 'test-referrer');
  const capture = await api('/referrals/capture', 'POST', { code: ref.body.code }, '');
  assert.match(capture.cookie, /Max-Age=259200/); assert.match(capture.cookie, /HttpOnly/); assert.match(capture.cookie, /SameSite=Lax/);
  const cookie = capture.cookie.split(';')[0];
  assert.equal((await api('/referrals/capture', 'POST', { code: 'invalid' }, '', cookie)).cookie, ''); // first link wins, expiry is not extended
  const verify = async (phone: string, cookie = '') => {
    await db.insert(s.otpCodes).values({ phoneNumber: phone, code: '12345', e164: '+98' + phone.slice(1), attempts: 0, lastSentAt: new Date(), expiresAt: new Date(Date.now() + 120000) }).onConflictDoUpdate({ target: s.otpCodes.phoneNumber, set: { code: '12345', attempts: 0, expiresAt: new Date(Date.now() + 120000) } });
    return api('/auth/verify-otp', 'POST', { phoneNumber: phone, code: '12345', scope: 'customer' }, '', cookie);
  };
  assert.equal((await verify('09121110003', cookie)).status, 200);
  assert.equal((await verify('09121110003', cookie)).status, 200); // existing account earns no second reward
  let [referrer] = await db.select().from(s.users).where(eq(s.users.uid, 'test-referrer'));
  assert.equal(referrer.walletBalance, 1025000);
  await db.update(s.referralVisits).set({ expiresAt: new Date(Date.now() - 1000) });
  assert.equal((await verify('09121110004', cookie)).status, 200);
  [referrer] = await db.select().from(s.users).where(eq(s.users.uid, 'test-referrer'));
  assert.equal(referrer.walletBalance, 1025000); // expired cookie is rejected server-side
  const coupon = { kind: 'percent', value: 20, cap: 15000, minAmount: 50000, maxUses: 1, perUserLimit: 1, serviceId: 'test-service', startsAt: null, expiresAt: null, enabled: true };
  assert.equal((await api('/admin/promotions/discounts/TEST20', 'PUT', coupon)).status, 200);
  assert.equal((await api('/admin/promotions/discounts/BAD', 'PUT', { ...coupon, value: 101 })).status, 400);
  const quote = await api('/discounts/quote', 'POST', { serviceId: 'test-service', code: ' test20 ' }, 'test-buyer');
  assert.equal(quote.body.amount, 85000); assert.equal(quote.body.discountAmount, 15000);
  const create = (code?: string, token = 'test-buyer') => api('/requests', 'POST', { serviceId: 'test-service', customerId: token, invoiceAmount: 1, formData: {}, discountCode: code }, token);
  const results = await Promise.all([create('TEST20'), create('TEST20', 'test-referrer')]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
  const request = results.find(r => r.status === 200)!.body.request;
  assert.equal(request.invoice.amount, 85000);
  const [beforePayment] = await db.select().from(s.users).where(eq(s.users.uid, request.customerId));
  const payments = await Promise.all([api(`/requests/${request.id}/pay`, 'POST', { paymentMethod: 'wallet' }, request.customerId), api(`/requests/${request.id}/pay`, 'POST', { paymentMethod: 'wallet' }, request.customerId)]);
  assert.deepEqual(payments.map(p => p.status), [200, 200]);
  const [afterPayment] = await db.select().from(s.users).where(eq(s.users.uid, request.customerId));
  assert.equal(afterPayment.walletBalance, beforePayment.walletBalance - 85000);
  assert.equal((await create()).body.request.invoice.amount, 100000); // client cannot choose the price
  assert.equal((await api('/discounts/quote', 'POST', { serviceId: 'test-service', code: 'TEST20' }, 'test-buyer')).status, 400);
  await api('/admin/promotions/discounts/EXPIRED', 'PUT', { ...coupon, expiresAt: '2020-01-01T00:00:00Z' });
  assert.equal((await create('EXPIRED')).status, 400);
  await api('/admin/promotions/discounts/DISABLED', 'PUT', { ...coupon, enabled: false });
  assert.equal((await create('DISABLED')).status, 400);
  await api('/admin/promotions/discounts/FUTURE', 'PUT', { ...coupon, startsAt: '2099-01-01T00:00:00Z' });
  assert.equal((await create('FUTURE')).status, 400);
  await api('/admin/promotions/discounts/MINIMUM', 'PUT', { ...coupon, minAmount: 100001 });
  assert.equal((await create('MINIMUM')).status, 400);
  await api('/admin/promotions/discounts/FIXED', 'PUT', { ...coupon, kind: 'fixed', value: 12000, cap: null, maxUses: null });
  assert.equal((await create('FIXED')).body.request.invoice.amount, 88000);
  assert.equal((await create('FIXED')).status, 400); // per-customer limit independent of global limit
  await api('/admin/promotions/discounts/FREE', 'PUT', { ...coupon, value: 100, cap: null, maxUses: null });
  const free = (await create('FREE')).body.request;
  assert.equal(free.invoice.amount, 0);
  const paid = await api(`/requests/${free.id}/pay`, 'POST', { paymentMethod: 'wallet' }, 'test-buyer');
  assert.equal(paid.status, 200); assert.equal(paid.body.request.invoice.status, 'paid');
  const freshVisit = await api('/referrals/capture', 'POST', { code: ref.body.code }, '');
  const freshCookie = freshVisit.cookie.split(';')[0];
  await api('/admin/promotions/referrals/test-referrer', 'PUT', { enabled: false });
  assert.equal((await verify('09121110005', freshCookie)).status, 200);
  const rewards = await db.select().from(s.referralRewards);
  assert.equal(rewards.length, 1);
  await api('/admin/promotions/referrals/test-referrer', 'PUT', { enabled: true });
  await api('/admin/promotions/referrals', 'PUT', { enabled: false, reward: 25000 });
  assert.equal((await verify('09121110006', freshCookie)).status, 200);
  assert.equal((await db.select().from(s.referralRewards)).length, 1);
  console.log('PASS: authorization, OTP-only registration, persistent referral cookie, first attribution, single reward, expiry, referral disable controls, coupon validation, caps, concurrent usage limit, concurrent payment retries, server pricing, fixed/percent discounts, per-user limits, future/disabled/expired codes and full discount checkout.');
} finally {
  if (http) await new Promise<void>(resolve => http!.close(() => resolve()));
  await closeDatabase?.();
  await pg.stop();
}
process.exit(0);
