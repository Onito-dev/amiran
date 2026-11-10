import type { Express, RequestHandler, Request } from 'express';
import crypto from 'node:crypto';
import { and, eq, sql, lt, desc } from 'drizzle-orm';
import { db } from './db/index';
import { users, notifications, referralLinks, referralVisits, referralRewards, referralSettings, discountCodes, discountUses, services } from './db/schema';
import { discountAmount, normalizeDiscountCode } from './lib/promotions';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const cookieName = 'amirant_referral';
function visitToken(req: Request) {
  return (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1) || '';
}
export async function rewardReferral(tx: Transaction, req: Request, customerId: string) {
  const [visit] = await tx.select().from(referralVisits).where(eq(referralVisits.token, visitToken(req)));
  if (!visit || visit.expiresAt.getTime() <= Date.now() || visit.referrerId === customerId) return;
  const [settings] = await tx.select().from(referralSettings).where(eq(referralSettings.id, 1)).for('share');
  const [link] = await tx.select().from(referralLinks).where(eq(referralLinks.userId, visit.referrerId)).for('share');
  if (!settings?.enabled || !link?.enabled) return;
  const [reward] = await tx.insert(referralRewards).values({ customerId, referrerId: visit.referrerId, amount: settings.reward }).onConflictDoNothing().returning();
  if (!reward) return;
  await tx.update(users).set({ walletBalance: sql`${users.walletBalance} + ${reward.amount}` }).where(eq(users.uid, visit.referrerId));
  await tx.insert(notifications).values({ id: crypto.randomUUID(), userId: visit.referrerId, title: 'پاداش دعوت دوستان', description: `با ثبت‌نام یک دوست، ${reward.amount.toLocaleString('fa-IR')} تومان به کیف پول شما اضافه شد.`, timestamp: new Date().toLocaleString('fa-IR'), read: false });
}

export async function quoteDiscount(tx: Transaction, rawCode: unknown, serviceId: string, price: number, userId: string) {
  const code = normalizeDiscountCode(rawCode);
  if (!code) return { amount: price, originalAmount: price, discountAmount: 0, discountCode: undefined as string | undefined };
  const [coupon] = await tx.select().from(discountCodes).where(eq(discountCodes.code, code)).for('update');
  const now = Date.now();
  if (!coupon?.enabled || (coupon.startsAt && coupon.startsAt.getTime() > now) || (coupon.expiresAt && coupon.expiresAt.getTime() <= now) || (coupon.serviceId && coupon.serviceId !== serviceId) || price < coupon.minAmount) throw new Error('کد تخفیف معتبر نیست، منقضی شده یا شرایط این خدمت را ندارد.');
  const [counts] = await tx.select({ total: sql<number>`count(*)::int`, mine: sql<number>`count(*) filter (where ${discountUses.userId} = ${userId})::int` }).from(discountUses).where(eq(discountUses.code, code));
  if ((coupon.maxUses !== null && counts.total >= coupon.maxUses) || counts.mine >= coupon.perUserLimit) throw new Error('سقف استفاده از این کد تخفیف تکمیل شده است.');
  const reduction = discountAmount(price, coupon.kind, coupon.value, coupon.cap);
  return { amount: price - reduction, originalAmount: price, discountAmount: reduction, discountCode: code };
}

export function registerPromotionRoutes(app: Express, authenticate: RequestHandler, admin: RequestHandler, captureLimit: RequestHandler) {
  const route = (fn: RequestHandler): RequestHandler => (req, res, next) => { Promise.resolve(fn(req, res, next)).catch(err => { console.error('Promotions API:', err); if (!res.headersSent) res.status(500).json({ error: 'خطا در پردازش اطلاعات؛ دوباره تلاش کنید.' }); }); };
  app.post('/api/v1/referrals/capture', captureLimit, route(async (req, res) => {
    await db.delete(referralVisits).where(lt(referralVisits.expiresAt, new Date()));
    const [existing] = await db.select().from(referralVisits).where(eq(referralVisits.token, visitToken(req)));
    if (existing && existing.expiresAt.getTime() > Date.now()) { res.json({ success: true }); return; }
    const [settings] = await db.select().from(referralSettings).where(eq(referralSettings.id, 1));
    const [link] = await db.select().from(referralLinks).where(and(eq(referralLinks.code, String(req.body.code || '')), eq(referralLinks.enabled, true)));
    if (!settings?.enabled || !link) { res.status(400).json({ error: 'لینک دعوت معتبر نیست.' }); return; }
    const token = crypto.randomBytes(32).toString('hex');
    await db.insert(referralVisits).values({ token, referrerId: link.userId, expiresAt: new Date(Date.now() + 3 * 86400000) });
    res.cookie(cookieName, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 3 * 86400000, path: '/' });
    res.json({ success: true });
  }));
  app.get('/api/v1/referrals/me', authenticate, route(async (req, res) => {
    const uid = (req as any).authUser.uid;
    await db.insert(referralLinks).values({ userId: uid, code: crypto.randomBytes(16).toString('hex') }).onConflictDoNothing();
    const [link] = await db.select().from(referralLinks).where(eq(referralLinks.userId, uid));
    const [settings] = await db.select().from(referralSettings).where(eq(referralSettings.id, 1));
    const rewards = await db.select().from(referralRewards).where(eq(referralRewards.referrerId, uid)).orderBy(desc(referralRewards.createdAt));
    res.json({ code: link.code, enabled: settings.enabled && link.enabled, reward: settings.reward, count: rewards.length, total: rewards.reduce((n, r) => n + r.amount, 0), rewards: rewards.map(r => ({ amount: r.amount, createdAt: r.createdAt })) });
  }));
  app.post('/api/v1/discounts/quote', authenticate, route(async (req, res) => {
    const [service] = await db.select().from(services).where(eq(services.id, String(req.body.serviceId)));
    if (!service?.isActive) { res.status(404).json({ error: 'خدمت یافت نشد.' }); return; }
    try { res.json(await db.transaction(tx => quoteDiscount(tx, req.body.code, service.id, service.price, (req as any).authUser.uid))); }
    catch (err) { res.status(400).json({ error: (err as Error).message }); }
  }));
  app.get('/api/v1/admin/promotions', authenticate, admin, route(async (_req, res) => {
    const [settings] = await db.select().from(referralSettings).where(eq(referralSettings.id, 1));
    res.json({ settings, codes: await db.select().from(discountCodes), uses: await db.select().from(discountUses).orderBy(desc(discountUses.createdAt)).limit(200), rewards: await db.select().from(referralRewards).orderBy(desc(referralRewards.createdAt)).limit(200), links: await db.select({ userId: referralLinks.userId, code: referralLinks.code, enabled: referralLinks.enabled, firstName: users.firstName, lastName: users.lastName }).from(referralLinks).innerJoin(users, eq(users.uid, referralLinks.userId)) });
  }));
  app.put('/api/v1/admin/promotions/referrals', authenticate, admin, route(async (req, res) => {
    const { reward, enabled } = req.body;
    if (!Number.isSafeInteger(reward) || reward < 0 || reward > 100000000 || typeof enabled !== 'boolean') { res.status(400).json({ error: 'مبلغ پاداش یا وضعیت نامعتبر است.' }); return; }
    await db.update(referralSettings).set({ reward, enabled }).where(eq(referralSettings.id, 1));
    res.json({ success: true });
  }));
  app.put('/api/v1/admin/promotions/referrals/:uid', authenticate, admin, route(async (req, res) => {
    if (typeof req.body.enabled !== 'boolean') { res.status(400).json({ error: 'وضعیت نامعتبر است.' }); return; }
    await db.update(referralLinks).set({ enabled: req.body.enabled }).where(eq(referralLinks.userId, req.params.uid));
    res.json({ success: true });
  }));
  app.put('/api/v1/admin/promotions/discounts/:code', authenticate, admin, route(async (req, res) => {
    const code = normalizeDiscountCode(req.params.code);
    const b = req.body;
    const startsAt = b.startsAt ? new Date(b.startsAt) : null, expiresAt = b.expiresAt ? new Date(b.expiresAt) : null;
    const positive = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0 && Number(v) <= 100000000;
    if (!/^[A-Z0-9_-]{3,40}$/.test(code) || !['fixed', 'percent'].includes(b.kind) || !positive(b.value) || (b.kind === 'percent' && b.value > 100) || !Number.isSafeInteger(b.minAmount) || b.minAmount < 0 || b.minAmount > 100000000 || !positive(b.perUserLimit) || (b.cap !== null && !positive(b.cap)) || (b.maxUses !== null && !positive(b.maxUses)) || typeof b.enabled !== 'boolean' || (startsAt && !Number.isFinite(startsAt.getTime())) || (expiresAt && !Number.isFinite(expiresAt.getTime())) || (startsAt && expiresAt && startsAt >= expiresAt)) { res.status(400).json({ error: 'مقادیر کد تخفیف یا بازه زمانی معتبر نیست.' }); return; }
    if (b.serviceId && !(await db.select().from(services).where(eq(services.id, b.serviceId)))[0]) { res.status(400).json({ error: 'خدمت معتبر نیست.' }); return; }
    const values = { kind: b.kind, value: b.value, cap: b.cap, minAmount: b.minAmount, maxUses: b.maxUses, perUserLimit: b.perUserLimit, serviceId: b.serviceId || null, startsAt, expiresAt, enabled: b.enabled };
    await db.insert(discountCodes).values({ code, ...values }).onConflictDoUpdate({ target: discountCodes.code, set: values });
    res.json({ success: true });
  }));
}
