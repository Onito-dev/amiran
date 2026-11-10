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
try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('wallet_test');
  Object.assign(process.env, {
    DATABASE_URL: `postgres://postgres:test-only@localhost:${port}/wallet_test`,
    DATABASE_URL_FILE: '', NODE_ENV: 'test', ZARINPAL_MERCHANT_ID: '',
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
  // Seed the session that the payment-request endpoint normally creates.
  const authority = 'A000WALLETTEST';
  await db.insert(s.paymentSessions).values({ authority, amount: 200000, description: 'Wallet test', type: 'wallet', targetId: uid, userId: uid, callbackUrl: '/', status: 'pending', expiresAt: new Date(Date.now() + 3600000) });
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
  const verify = () => api('/payment/zarinpal/verify', 'POST', { authority, amount: 999999, type: 'request' });
  const results = await Promise.all([verify(), verify()]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const settled = results.find(result => result.status === 200)!;
  assert.equal(settled.body.walletBalance, 250000);
  assert.equal(settled.body.addedAmount, 200000);
  const [stored] = await db.select().from(s.users).where(eq(s.users.uid, uid));
  assert.equal(stored.walletBalance, 250000);
  assert.equal((await api('/payment/zarinpal/verify', 'POST', { authority: 'A000UNKNOWN', amount: 200000, type: 'wallet' })).status, 400);
  assert.equal((await api('/auth/logout', 'POST')).status, 200);
  assert.equal((await api('/auth/me')).status, 401);
  await db.insert(s.otpCodes).values({ phoneNumber, code: '12345', e164: '+98' + phoneNumber.slice(1), attempts: 0, lastSentAt: new Date(), expiresAt: new Date(Date.now() + 120000) });
  const login = await api('/auth/verify-otp', 'POST', { phoneNumber, code: '12345', scope: 'customer' }, '');
  assert.equal(login.status, 200);
  assert.equal(login.body.user.id, uid);
  assert.equal(login.body.user.walletBalance, 250000);
  const token = login.body.token.accessToken;
  assert.equal((await api('/auth/me', 'GET', undefined, token)).body.user.walletBalance, 250000);
  assert.equal((await api(`/users/${uid}/wallet`, 'GET', undefined, token)).body.walletBalance, 250000);
  assert.equal((await api('/payment/zarinpal/verify', 'POST', { authority }, token)).status, 409);
  console.log('PASS: wallet top-up persists across logout, OTP login and session restoration; concurrent retries credit once; stored payment amount/type are authoritative; unknown simulated payments are rejected.');
} finally {
  if (http) await new Promise<void>(resolve => http!.close(() => resolve()));
  await closeDatabase?.();
  await pg.stop();
}
process.exit(0);
