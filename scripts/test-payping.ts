// Uses disposable PostgreSQL and mocked PayPing HTTP responses.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import type { Server } from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const probe = net.createServer();
await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = (probe.address() as net.AddressInfo).port;
await new Promise<void>(resolve => probe.close(() => resolve()));
const pg = new EmbeddedPostgres({
  databaseDir: await mkdtemp(path.join(os.tmpdir(), 'amirant-payping-')),
  user: 'postgres', password: 'test-only', port, persistent: false,
  initdbFlags: ['--no-locale', '--encoding=UTF8'],
});
const nativeFetch = globalThis.fetch;
let http: Server | undefined;
let closeDatabase: (() => Promise<void>) | undefined;

try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('payping_test');
  Object.assign(process.env, {
    DATABASE_URL: `postgres://postgres:test-only@localhost:${port}/payping_test`,
    DATABASE_URL_FILE: '', NODE_ENV: 'test', PAYPING_TOKEN: 'mock-payping-token',
    APP_URL: 'https://merchant.example', PAYPING_DOMAIN: 'payping.ir',
  });

  const { db } = await import('../src/db/index');
  closeDatabase = () => db.$client.end();
  const { initDatabaseIfNeeded } = await import('../src/db/init');
  const { users, serviceRequests, sessions } = await import('../src/db/schema');
  const { eq } = await import('drizzle-orm');
  const { default: app } = await import('../server');
  await initDatabaseIfNeeded();

  const uid = 'payping-test-user';
  const another = 'payping-other-user';
  await db.insert(users).values([
    { uid, phoneNumber: '09121112233', firstName: 'Test', lastName: 'Owner', role: 'customer', dateJoined: 'test', walletBalance: 50000 },
    { uid: another, phoneNumber: '09123334455', firstName: 'Test', lastName: 'Other', role: 'customer', dateJoined: 'test' },
  ]);
  await db.insert(sessions).values([uid, another].map(userId => ({
    token: userId, userId, expiresAt: new Date(Date.now() + 60000),
  })));
  const id = 'payping-test-case';
  await db.insert(serviceRequests).values({
    id, trackingCode: 'PAYPING-TEST', serviceId: 'test', customerId: uid,
    customerName: 'Test Owner', customerPhone: '09121112233', status: 'pending', currentStep: 3,
    documents: [], timeline: [], messages: [], formData: {},
    invoice: { id: 'invoice', amount: 25000, status: 'unpaid' }, createdAt: 'test', updatedAt: 'test',
  });

  http = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => http!.once('listening', resolve));
  const origin = `http://127.0.0.1:${(http.address() as net.AddressInfo).port}`;
  const prefix = '/api/v1/payment/payping';
  const refId = '9223372036854775806';
  const walletRefId = '9223372036854775805';
  const checkouts = new Map<string, { amount: number; returnUrl: string; clientRefId: string }>();
  let verifies = 0;

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url.startsWith(origin + '/')) return nativeFetch(input, init);
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer mock-payping-token');
    assert.equal(init?.method, 'POST');
    const raw = String(init?.body);
    const body = JSON.parse(raw);
    if (url === 'https://api.payping.ir/v3/pay') {
      const paymentCode = 'code-' + (checkouts.size + 1);
      checkouts.set(paymentCode, body);
      return Response.json({ paymentCode, amount: body.amount, url: 'https://api.payping.ir/v3/pay/start/' + paymentCode });
    }
    assert.equal(url, 'https://api.payping.ir/v3/pay/verify');
    const checkout = checkouts.get(body.paymentCode)!;
    assert.equal(body.amount, checkout.amount);
    const expectedRefId = body.paymentCode === 'code-1' ? refId : walletRefId;
    assert.match(raw, new RegExp('"paymentRefId":' + expectedRefId + ','));
    verifies++;
    if (verifies === 1) return new Response(null, { status: 202 });
    if (verifies === 2) {
      return new Response(`{"metaData":{"code":110,"message":{"Code":"${body.paymentCode}","ClientRefId":"${checkout.clientRefId}","Amount":${body.amount},"PaymentRefId":${refId}}}}`, { status: 409 });
    }
    if (body.paymentCode === 'code-4') {
      return new Response(`{"metaData":{"code":110,"message":{"Code":"wrong-code","ClientRefId":"${checkout.clientRefId}","Amount":${body.amount},"PaymentRefId":${expectedRefId}}}}`, { status: 409 });
    }
    return new Response(`{"code":"${body.paymentCode}","clientRefId":"${checkout.clientRefId}","amount":${body.amount},"paymentRefId":${expectedRefId}}`, { status: 200 });
  };

  const api = (path: string, data: object, token = uid) =>
    fetch(origin + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(data) });
  const status = (code: string, token = uid) => api(prefix + '/result', { paymentCode: code }, token);
  const callback = (code: string, paid = true, amount = checkouts.get(code)!.amount) => {
    const checkout = checkouts.get(code)!;
    const data = `{"paymentCode":"${code}","clientRefId":"${checkout.clientRefId}","amount":${amount},"paymentRefId":${code === 'code-1' ? refId : walletRefId}}`;
    const url = new URL(checkout.returnUrl);
    return fetch(origin + url.pathname + url.search, {
      method: 'POST', redirect: 'manual',
      body: new URLSearchParams({ status: paid ? '1' : '0', ...(paid ? { data } : {}) }),
    });
  };

  assert.equal((await api(prefix + '/request', { type: 'request', targetId: id, amount: 1000 }, another)).status, 404);
  assert.equal((await api(prefix + '/request', { type: 'request', targetId: id, amount: 1000 })).status, 200);
  assert.equal(checkouts.get('code-1')!.amount, 25000);
  assert.equal((await api('/api/v1/requests/' + id + '/pay', { paymentMethod: 'wallet' })).status, 409);
  assert.equal((await callback('code-1', true, 1000)).headers.get('location'), '/dashboard?payping=failed');
  assert.equal(verifies, 0);
  const returned = await callback('code-1');
  assert.equal(returned.status, 303);
  assert.equal(returned.headers.get('location'), '/dashboard?payping=code-1&tab=cases');
  assert.equal((await status('code-1', another)).status, 404);
  assert.equal((await status('code-1')).status, 200);
  const [paid] = await db.select().from(serviceRequests).where(eq(serviceRequests.id, id));
  assert.equal(paid.status, 'under_review');
  assert.equal(paid.paymentTrackingCode, refId);

  assert.equal((await api(prefix + '/request', { type: 'wallet', amount: 20000 })).status, 200);
  await Promise.all([callback('code-2'), callback('code-2')]);
  const topup = await (await status('code-2')).json();
  assert.deepEqual(topup, { status: 'verified', amount: 20000, refId: walletRefId });
  const [owner] = await db.select().from(users).where(eq(users.uid, uid));
  assert.equal(owner.walletBalance, 70000);
  assert.equal(verifies, 3);

  assert.equal((await api(prefix + '/request', { type: 'wallet', amount: 20000 })).status, 200);
  assert.equal((await callback('code-3', false)).headers.get('location'), '/dashboard?payping=failed&tab=wallet');
  assert.equal((await (await status('code-3')).json()).status, 'failed');
  assert.equal(verifies, 3);
  assert.equal((await api(prefix + '/request', { type: 'wallet', amount: 20000 })).status, 200);
  await callback('code-4');
  assert.equal((await (await status('code-4')).json()).status, 'failed');
  const [walletAfterMismatch] = await db.select().from(users).where(eq(users.uid, uid));
  assert.equal(walletAfterMismatch.walletBalance, 70000);
  console.log('PASS: PayPing invoice, ownership, callback, pending retry, int64 ref, cancellation and concurrent wallet credit.');
} finally {
  globalThis.fetch = nativeFetch;
  if (http) await new Promise<void>(resolve => http!.close(() => resolve()));
  await closeDatabase?.();
  await pg.stop();
}
