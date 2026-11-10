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
const pg = new EmbeddedPostgres({ databaseDir: await mkdtemp(path.join(os.tmpdir(), 'amirant-admin-requests-')), user: 'postgres', password: 'test-only', port, persistent: false, initdbFlags: ['--no-locale', '--encoding=UTF8'] });
let http: Server | undefined;
let closeDatabase: (() => Promise<void>) | undefined;
try {
  await pg.initialise(); await pg.start(); await pg.createDatabase('admin_requests_test');
  process.env.DATABASE_URL = `postgres://postgres:test-only@localhost:${port}/admin_requests_test`;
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
  for (const [uid, phone, role] of [['test-admin', '09121110000', 'admin'], ['test-referrer', '09121110001', 'customer'], ['test-buyer', '09121110002', 'customer'], ['test-operator', '09121110003', 'operator']] as const) {
    await db.insert(s.users).values({ uid, phoneNumber: phone, firstName: 'تست', lastName: uid, role, dateJoined: 'test', walletBalance: 1000000 });
    await db.insert(s.sessions).values({ token: uid, userId: uid, expiresAt: new Date(Date.now() + 3600000) });
  }
  await db.insert(s.services).values({ id: 'test-service', title: 'خدمت تست', description: 'test', price: 100000, estCompletionDays: 1, category: 'test', requiredDocuments: [], formSchema: [], isActive: true, icon: 'FileText' });
  http = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => http!.once('listening', resolve));
  const origin = `http://127.0.0.1:${(http.address() as net.AddressInfo).port}`;
  async function api(url: string, method = 'GET', body?: unknown, token = 'test-admin', cookie = '') {
    const res = await fetch(origin + '/api/v1' + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') || '', cacheControl: res.headers.get('cache-control') };
  }
  const created = await api('/requests', 'POST', { serviceId: 'test-service', customerId: 'test-buyer', formData: {} }, 'test-buyer');
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const id = created.body.request.id;
  assert.equal((await api('/requests', 'GET', undefined, '')).status, 401);
  assert.equal((await api('/requests', 'GET', undefined, 'test-referrer')).body.requests.length, 0);
  let list = (await api('/requests')).body.requests;
  assert.ok(list.some((r: any) => r.id === id), 'admin receives customer request');
  assert.equal((await api(`/requests/${id}/status`, 'PATCH', { status: 'in_progress' }, 'test-buyer')).status, 403);
  assert.equal((await api(`/requests/${id}/status`, 'PATCH', { status: 'invalid' })).status, 400);
  const beforeInvalidActions = (await api('/requests')).body.requests.find((r: any) => r.id === id);
  for (const status of [undefined, null, '', '   ', false, 0, {}, [], 'invalid']) {
    const rejected = await api(`/requests/${id}/status`, 'PATCH', { status, operatorId: 'test-operator', messageText: 'نباید ذخیره شود' }, 'test-operator');
    assert.equal(rejected.status, 400, `operator status must be valid: ${JSON.stringify(status)}`);
  }
  assert.deepEqual((await api('/requests')).body.requests.find((r: any) => r.id === id), beforeInvalidActions, 'invalid operator actions must not mutate the case');
  assert.equal((await api(`/requests/${id}/status`, 'PATCH', { status: 'in_progress', operatorId: 'test-operator' }, 'test-operator')).status, 200);
  assert.equal((await api('/requests')).body.requests.find((r: any) => r.id === id).status, 'in_progress');
  for (const status of ['under_review', 'in_progress']) {
    assert.equal((await api(`/requests/${id}/status`, 'PATCH', { status, messageText: 'پیگیری مدیر' })).status, 200);
  }
  let updated = (await api('/requests')).body.requests.find((r: any) => r.id === id);
  assert.equal(updated.status, 'in_progress');
  assert.ok(updated.timeline.every((e: any) => e.title));
  assert.equal(updated.messages.at(-1).senderId, 'test-admin');
  assert.equal(updated.messages.at(-1).senderRole, 'admin');
  assert.equal((await api(`/requests/${id}/messages`, 'POST', { content: 'پاسخ مدیر' })).status, 200);
  const customerInbox = await api('/requests', 'GET', undefined, 'test-buyer');
  assert.equal(customerInbox.cacheControl, 'private, no-store');
  assert.equal(customerInbox.body.requests.find((r: any) => r.id === id).messages.at(-1).content, 'پاسخ مدیر');
  assert.equal((await api(`/requests/${id}/messages`, 'POST', { content: 'پاسخ متقاضی' }, 'test-buyer')).status, 200);
  const adminInbox = await api('/requests');
  assert.equal(adminInbox.cacheControl, 'private, no-store');
  assert.equal(adminInbox.body.requests.find((r: any) => r.id === id).messages.at(-1).content, 'پاسخ متقاضی');
  assert.equal((await api(`/requests/${id}/status`, 'PATCH', { resultFile: { url: '/uploads/fake.pdf' } })).status, 400);
  const form = new FormData();
  form.append('file', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'result.pdf');
  const upload = await fetch(origin + '/api/v1/uploads', { method: 'POST', headers: { Authorization: 'Bearer test-admin' }, body: form });
  assert.equal(upload.status, 201);
  const file = await upload.json();
  const resultFile = { name: file.fileName, url: file.url, fileType: file.mimeType, size: file.size };
  assert.equal((await api(`/requests/${id}/status`, 'PATCH', { status: 'completed', resultFile })).status, 200);
  updated = (await api('/requests', 'GET', undefined, 'test-buyer')).body.requests.find((r: any) => r.id === id);
  assert.equal(updated.status, 'completed');
  assert.equal(updated.finalDocument.url, file.url);
  const download = await fetch(origin + file.url, { headers: { Authorization: 'Bearer test-buyer' } });
  assert.equal(download.status, 200, 'applicant can download manager result');
  assert.match(await download.text(), /%PDF/);
  assert.equal((await fetch(origin + file.url, { headers: { Authorization: 'Bearer test-referrer' } })).status, 403);
  console.log('PASS: customer request reaches admin; customer isolation; staff-only changes; valid timeline; real admin identity; messaging; fake result rejected; real upload and completion; applicant download; unrelated customer denied.');

} finally {
  if (http) await new Promise<void>(resolve => http!.close(() => resolve()));
  await closeDatabase?.();
  await pg.stop();
}
process.exit(0);
