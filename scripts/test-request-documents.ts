// Runs only against a disposable database, never the configured application DB.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import type { Server } from 'node:http';
import EmbeddedPostgres from 'embedded-postgres';

const probe = net.createServer();
await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = (probe.address() as net.AddressInfo).port;
await new Promise<void>(resolve => probe.close(() => resolve()));
const databaseDir = await mkdtemp(path.join(os.tmpdir(), 'amirant-documents-'));
const pg = new EmbeddedPostgres({ databaseDir, user: 'postgres', password: 'test-only', port, persistent: true, initdbFlags: ['--no-locale', '--encoding=UTF8'] });
let http: Server | undefined;
let closeDatabase: (() => Promise<void>) | undefined;
try {
  await pg.initialise(); await pg.start(); await pg.createDatabase('documents_test');
  process.env.DATABASE_URL = `postgres://postgres:test-only@localhost:${port}/documents_test`;
  process.env.DATABASE_URL_FILE = '';
  process.env.IPPANEL_API_KEY = ''; process.env.IPPANEL_TOKEN = '';
  Object.assign(process.env, { NODE_ENV: 'test' });
  const { db } = await import('../src/db/index');
  closeDatabase = () => db.$client.end();
  const { initDatabaseIfNeeded } = await import('../src/db/init');
  const s = await import('../src/db/schema');
  const { eq } = await import('drizzle-orm');
  const { default: app } = await import('../server');
  await initDatabaseIfNeeded();
  for (const [uid, phone] of [['doc-owner', '09121110001'], ['doc-other', '09121110002']]) {
    await db.insert(s.users).values({ uid, phoneNumber: phone, firstName: 'تست', lastName: uid, role: 'customer', dateJoined: 'test' });
    await db.insert(s.sessions).values({ token: uid, userId: uid, expiresAt: new Date(Date.now() + 3600000) });
  }
  await db.insert(s.services).values({ id: 'doc-service', title: 'تست مدارک', description: 'test', price: 100000, estCompletionDays: 1, category: 'test', requiredDocuments: [], formSchema: [], isActive: true, icon: 'FileText' });
  http = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => http!.once('listening', resolve));
  const origin = `http://127.0.0.1:${(http.address() as net.AddressInfo).port}`;
  async function api(url: string, body: unknown, token = 'doc-owner') {
    const response = await fetch(origin + '/api/v1' + url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function upload(token = 'doc-owner') {
    const form = new FormData();
    form.append('file', new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), 'تصویر کارت ملی.pdf');
    const res = await fetch(origin + '/api/v1/uploads', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
    assert.equal(res.status, 201);
    const file = await res.json();
    assert.equal(file.fileName, 'تصویر کارت ملی.pdf', 'multipart Persian filenames survive decoding');
    return { name: file.fileName, url: file.url, fileType: file.mimeType, size: file.size };
  }
  const created = await api('/requests', { serviceId: 'doc-service', customerId: 'doc-owner', formData: {} });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const id = created.body.request.id;
  const endpoint = `/requests/${id}/documents`;
  assert.equal((await api(endpoint, { documents: [] })).status, 400);
  assert.equal((await api(endpoint, { documents: [{ name: 'fake', url: '/fake' }] })).status, 400);
  const foreign = await upload('doc-other');
  assert.equal((await api(endpoint, { documents: [foreign] })).status, 403);
  const first = await upload();
  assert.equal((await api(endpoint, { documents: [first] }, 'doc-other')).status, 403);
  let result = await api(endpoint, { documents: [{ ...first, docName: 'کارت ملی' }] });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.request.currentStep, 3);
  const firstDoc = result.body.request.documents[0];
  const second = await upload();
  result = await api(endpoint, { documents: [second] });
  assert.equal(result.body.request.documents.length, 2);
  const docs = result.body.request.documents.map((doc: any) => ({ ...doc, status: 'rejected', feedback: 'ناخوانا' }));
  const invoice = { ...result.body.request.invoice, status: 'paid' };
  await db.update(s.serviceRequests).set({ documents: docs, status: 'waiting_for_documents', currentStep: 4, invoice }).where(eq(s.serviceRequests.id, id));
  const revised = await upload();
  result = await api(endpoint, { documents: [{ ...revised, replaceDocumentId: firstDoc.id }] });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.request.status, 'waiting_for_documents', 'other rejected document still needs repair');
  assert.equal(result.body.request.documents.length, 2);
  const replacement = result.body.request.documents.find((doc: any) => doc.url === revised.url);
  assert.equal(replacement.status, 'pending'); assert.equal(replacement.feedback, undefined);
  assert.equal(replacement.docName, 'کارت ملی', 'replacement preserves the document slot');
  assert.equal(result.body.request.documents[0].url, revised.url, 'replacement stays at the same position');
  assert.ok(!result.body.request.documents.some((doc: any) => doc.id === firstDoc.id));
  const last = await upload();
  result = await api(endpoint, { documents: [{ ...last, replaceDocumentId: docs[1].id }] });
  assert.equal(result.body.request.status, 'under_review');
  assert.equal(result.body.request.currentStep, 4);
  assert.deepEqual(result.body.request.invoice, invoice, 'paid invoice is preserved');
  assert.equal((await api(endpoint, { documents: [{ ...last, replaceDocumentId: 'missing' }] })).status, 400);
  const [persisted] = await db.select().from(s.serviceRequests).where(eq(s.serviceRequests.id, id));
  assert.equal((persisted.documents as any[]).length, 2);
  const [storedFile] = await db.select().from(s.caseFiles).where(eq(s.caseFiles.id, last.url.split('/').pop()!));
  assert.equal(storedFile.requestId, id);
  await db.update(s.serviceRequests).set({ status: 'completed' }).where(eq(s.serviceRequests.id, id));
  assert.equal((await api(endpoint, { documents: [last] })).status, 409);
  const identity = { firstName: 'نام', lastName: 'خانوادگی', nationalId: '۰۰۱۲۳۴۵۶۷۸', postalCode: '', gender: 'female', birthDate: '۱۳۷۰/۰۱/۰۱', occupation: 'مهندس' };
  const patchProfile = (body: unknown) => fetch(origin + '/api/v1/users/doc-owner', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer doc-owner' }, body: JSON.stringify(body) });
  assert.equal((await patchProfile({ ...identity, nationalId: '123' })).status, 400);
  const savedProfile = await patchProfile(identity);
  assert.equal(savedProfile.status, 200);
  const profile = (await savedProfile.json()).user;
  assert.equal(profile.nationalId, '0012345678'); assert.equal(profile.birthDate, '1370/01/01'); assert.equal(profile.occupation, 'مهندس');
  await db.insert(s.users).values({ uid: 'finance-admin', phoneNumber: '09121110003', firstName: 'مدیر', lastName: 'تست', role: 'admin', dateJoined: 'test' });
  await db.insert(s.sessions).values({ token: 'finance-admin', userId: 'finance-admin', expiresAt: new Date(Date.now() + 3600000) });
  const ledgerPath = '/admin/wallet';
  assert.equal((await api(ledgerPath + '/categories', { name: 'هزینه خدمات', kind: 'expense' })).status, 403, 'customers cannot create financial categories');
  const category = await api(ledgerPath + '/categories', { name: 'هزینه خدمات', kind: 'expense' }, 'finance-admin');
  assert.equal(category.status, 201);
  assert.equal((await api(ledgerPath + '/categories', { name: 'هزینه خدمات', kind: 'expense' }, 'finance-admin')).status, 409);
  await db.update(s.serviceRequests).set({ invoice: { ...invoice, paymentMethod: 'wallet' } }).where(eq(s.serviceRequests.id, id));
  const classify = (categoryId: string) => fetch(origin + '/api/v1/admin/wallet/classification', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer finance-admin' }, body: JSON.stringify({ transactionId: `payment:${id}`, categoryId }) });
  assert.equal((await classify(category.body.category.id)).status, 200);
  const ledger = await fetch(origin + '/api/v1/admin/wallet', { headers: { Authorization: 'Bearer finance-admin' } });
  assert.equal((await ledger.json()).transactions.find((row: any) => row.id === `payment:${id}`).categoryId, category.body.category.id);
  const incomeCategory = await api(ledgerPath + '/categories', { name: 'شارژ', kind: 'income' }, 'finance-admin');
  assert.equal((await classify(incomeCategory.body.category.id)).status, 400, 'income categories cannot classify expenses');
  assert.equal((await classify('')).status, 200);
  if (process.argv.includes('--browser')) {
    await db.update(s.serviceRequests).set({ status: 'waiting_for_documents', documents: (persisted.documents as any[]).map((doc, index) => ({ ...doc, docName: index ? 'کارت سوخت' : 'کارت ملی', status: 'rejected', feedback: 'تصویر ناخوانا است' })), formData: { nationalCode: '0012345678', __pendingFileIds: ['SECRET_INTERNAL_FILE'] } }).where(eq(s.serviceRequests.id, id));
    await db.update(s.services).set({ title: 'سخا', requiredDocuments: ['کارت ملی', 'کارت سوخت'], formSchema: [
      { name: 'nationalCode', label: 'کد ملی', type: 'text', required: true },
      { name: 'plate_number', label: 'پلاک خودرو', type: 'iran-plate', required: true },
    ] }).where(eq(s.services.id, 'doc-service'));
    const { customerBrowserQA } = await import('./customer-browser-qa');
    await customerBrowserQA();
  }
  console.log('PASS: real uploads; ownership; initial step; supplementary files; rejected replacements; review reset; remaining defects; paid invoice and step preserved; persistence; closed case blocked.');
} finally {
  if (http) await new Promise<void>(resolve => http!.close(() => resolve()));
  await closeDatabase?.();
  await pg.stop();
  const resolved = path.resolve(databaseDir);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('amirant-documents-')) throw new Error('Unexpected test database directory');
  await rm(resolved, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
}
process.exit(0);
