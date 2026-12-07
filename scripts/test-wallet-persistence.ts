// Uses a disposable PostgreSQL cluster; never connects to the application DB.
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
const pg = new EmbeddedPostgres({ databaseDir: await mkdtemp(path.join(os.tmpdir(), 'amirant-wallet-')), user: 'postgres', password: 'test-only', port, persistent: false, initdbFlags: ['--no-locale', '--encoding=UTF8'] });
let http: Server | undefined;
let closeDatabase: (() => Promise<void>) | undefined;
const nativeFetch = globalThis.fetch;
try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('wallet_test');
  Object.assign(process.env, {
    DATABASE_URL: `postgres://postgres:test-only@localhost:${port}/wallet_test`,
    DATABASE_URL_FILE: '', NODE_ENV: 'test', PAYPING_TOKEN: 'mock-wallet-token', PAYPING_DOMAIN: 'payping.ir',
    OTP_GATEWAY_URL: '', IPPANEL_API_KEY: '', IPPANEL_TOKEN: '',
  });
  const { db } = await import('../src/db/index');
  closeDatabase = () => db.$client.end();
  const { initDatabaseIfNeeded } = await import('../src/db/init');
  const s = await import('../src/db/schema');
  const { eq } = await import('drizzle-orm');
  const { default: app } = await import('../server');
  await initDatabaseIfNeeded();
  const uid = 'wallet-test-user';
  const phoneNumber = '09121118888';
  await db.insert(s.users).values({ uid, phoneNumber, firstName: 'Wallet', lastName: 'Test', role: 'customer', dateJoined: 'test', walletBalance: 50000 });
  await db.insert(s.sessions).values({ token: 'wallet-before', userId: uid, expiresAt: new Date(Date.now() + 3600000) });
  // Seed the persisted state after a successful PayPing return and before verification.
  const code = 'wallet-test';
  const clientRefId = 'c2c50a30-8423-4f90-bd66-0648106cd990';
  const paymentRefId = 987654321;
  await db.insert(s.paymentSessions).values({
    authority: 'payping:' + code, amount: 200000, description: 'Wallet test', type: 'wallet',
    targetId: uid, userId: uid, refId: String(paymentRefId),
    callbackUrl: 'https://merchant.example/api/v1/payment/payping/callback?attempt=' + clientRefId,
    status: 'pending', expiresAt: new Date(Date.now() + 3600000),
  });
  let verifyCalls = 0;
  globalThis.fetch = async (input, init) => {
    if (String(input) !== 'https://api.payping.ir/v3/pay/verify') return nativeFetch(input, init);
    verifyCalls++;
    assert.deepEqual(JSON.parse(String(init?.body)), { paymentCode: code, paymentRefId, amount: 200000 });
    return Response.json({ code, paymentRefId, clientRefId, amount: 200000 });
  };
  http = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => http!.once('listening', resolve));
  const origin = `http://127.0.0.1:${(http.address() as net.AddressInfo).port}`;
  async function api(url: string, method = 'GET', body?: unknown, token = 'wallet-before') {
    const response = await fetch(origin + '/api/v1' + url, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  }
  const verify = () => api('/payment/payping/result', 'POST', { paymentCode: code, amount: 999999, type: 'request' });
  const results = await Promise.all([verify(), verify()]);
  for (const result of results) {
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { status: 'verified', amount: 200000, refId: String(paymentRefId) });
  }
  assert.equal(verifyCalls, 1);
  const [stored] = await db.select().from(s.users).where(eq(s.users.uid, uid));
  assert.equal(stored.walletBalance, 250000);
  assert.equal((await api('/payment/payping/result', 'POST', { paymentCode: 'unknown-payment' })).status, 404);
  assert.equal((await api('/auth/logout', 'POST')).status, 200);
  assert.equal((await api('/auth/me')).status, 401);
  await db.insert(s.otpCodes).values({ phoneNumber, code: '12345', e164: '+98' + phoneNumber.slice(1), attempts: 0, lastSentAt: new Date(), expiresAt: new Date(Date.now() + 120000) });
  const login = await api('/auth/verify-otp', 'POST', { phoneNumber, code: '12345', scope: 'customer' }, '');
  assert.equal(login.status, 200);
  assert.equal(login.body.user.id, uid);
  assert.equal(login.body.user.walletBalance, 250000);
  const token = login.body.token.accessToken;
  assert.equal((await api('/auth/me', 'GET', undefined, token)).body.user.walletBalance, 250000);
  const wallet = await api(`/users/${uid}/wallet`, 'GET', undefined, token);
  assert.equal(wallet.body.walletBalance, 250000);
  assert.equal(wallet.body.gatewayCredits.length, 1);
  assert.equal(wallet.body.gatewayCredits[0].refId, String(paymentRefId));
  assert.equal((await api('/payment/payping/result', 'POST', { paymentCode: code }, token)).body.status, 'verified');
  assert.equal(verifyCalls, 1);
  console.log('PASS: PayPing wallet credit and history persist across logout, OTP login, and session restoration; concurrent retries credit once.');
} finally {
  globalThis.fetch = nativeFetch;
  if (http) await new Promise<void>(resolve => http!.close(() => resolve()));
  await closeDatabase?.();
  await pg.stop();
}
process.exit(0);
