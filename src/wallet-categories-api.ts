import type express from 'express';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, isNotNull, or } from 'drizzle-orm';
import { db } from './db/index';
import { financeCategories, walletClassifications, serviceRequests, paymentSessions, referralRewards } from './db/schema';
import type { Invoice } from './types';

export async function walletGatewayCredits(userId?: string) {
  const credits = await db.select({
    authority: paymentSessions.authority,
    userId: paymentSessions.userId,
    amount: paymentSessions.amount,
    refId: paymentSessions.refId,
    type: paymentSessions.type,
    createdAt: paymentSessions.createdAt,
    creditedAt: paymentSessions.walletCreditedAt,
  }).from(paymentSessions).where(and(
    eq(paymentSessions.status, 'verified'),
    or(eq(paymentSessions.type, 'wallet'), isNotNull(paymentSessions.walletCreditedAt)),
    userId ? eq(paymentSessions.userId, userId) : undefined,
  )).orderBy(desc(paymentSessions.createdAt));
  return credits.map(payment => ({
    id: `topup:${payment.authority}`,
    userId: payment.userId,
    title: payment.type === 'wallet' ? 'شارژ کیف پول از درگاه' : 'واریز پرداخت پرونده به کیف پول',
    amount: payment.amount,
    refId: payment.refId,
    date: (payment.creditedAt ?? payment.createdAt)?.toISOString() || '',
  }));
}

export async function walletTransactions() {
  const [cases, topups, rewards] = await Promise.all([
    db.select().from(serviceRequests),
    walletGatewayCredits(),
    db.select().from(referralRewards),
  ]);
  const rows: { id: string; userId: string; title: string; amount: number; kind: 'income' | 'expense'; date: string }[] = [];
  for (const request of cases) {
    const invoice = request.invoice as Invoice | null;
    if (invoice?.status === 'paid' && invoice.paymentMethod === 'wallet') rows.push({ id: `payment:${request.id}`, userId: request.customerId, title: `پرداخت پرونده ${request.trackingCode}`, amount: invoice.amount, kind: 'expense', date: invoice.paid_at || request.createdAt });
    if (invoice?.refunded) rows.push({ id: `refund:${request.id}`, userId: request.customerId, title: `بازگشت وجه ${request.trackingCode}`, amount: invoice.amount, kind: 'income', date: invoice.refunded_at || request.updatedAt });
  }
  for (const { id, userId, title, amount, date } of topups) rows.push({ id, userId, title, amount, date, kind: 'income' });
  for (const reward of rewards) rows.push({ id: `referral:${reward.customerId}`, userId: reward.referrerId, title: 'پاداش دعوت', amount: reward.amount, kind: 'income', date: reward.createdAt.toISOString() });
  return rows;
}

export function registerWalletCategoryRoutes(app: express.Express, authenticate: express.RequestHandler, admin: express.RequestHandler) {
  app.get('/api/v1/admin/wallet', authenticate, admin, async (_req, res) => {
    try {
      const [transactions, categories, assignments] = await Promise.all([walletTransactions(), db.select().from(financeCategories), db.select().from(walletClassifications)]);
      const categoryByTransaction = new Map(assignments.map(row => [row.transactionId, row.categoryId]));
      res.json({ categories, transactions: transactions.map(row => ({ ...row, categoryId: categoryByTransaction.get(row.id) || '' })) });
    } catch { res.status(500).json({ error: 'دریافت دسته‌بندی و تراکنش‌های کیف پول ممکن نشد.' }); }
  });
  app.post('/api/v1/admin/wallet/categories', authenticate, admin, async (req, res) => {
    const { name, kind } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || !['income', 'expense'].includes(kind)) return res.status(400).json({ error: 'عنوان دسته (حداکثر ۸۰ نویسه) و نوع درآمد/هزینه را مشخص کنید.' });
    try {
      const [category] = await db.insert(financeCategories).values({ id: randomUUID(), name: name.trim(), kind }).onConflictDoNothing().returning();
      if (!category) return res.status(409).json({ error: 'این عنوان دسته‌بندی قبلاً ثبت شده است.' });
      res.status(201).json({ category });
    } catch { res.status(500).json({ error: 'ثبت دسته‌بندی انجام نشد.' }); }
  });
  app.patch('/api/v1/admin/wallet/classification', authenticate, admin, async (req, res) => {
    const { transactionId, categoryId } = req.body || {};
    if (typeof transactionId !== 'string' || typeof categoryId !== 'string') return res.status(400).json({ error: 'تراکنش و دسته‌بندی معتبر انتخاب کنید.' });
    try {
      const transaction = (await walletTransactions()).find(row => row.id === transactionId);
      if (!transaction) return res.status(404).json({ error: 'تراکنش یافت نشد.' });
      if (!categoryId) {
        await db.delete(walletClassifications).where(eq(walletClassifications.transactionId, transactionId));
      } else {
        const [category] = await db.select().from(financeCategories).where(eq(financeCategories.id, categoryId));
        if (!category || category.kind !== transaction.kind) return res.status(400).json({ error: 'نوع دسته‌بندی باید با درآمد یا هزینه بودن تراکنش یکسان باشد.' });
        await db.insert(walletClassifications).values({ transactionId, categoryId }).onConflictDoUpdate({ target: walletClassifications.transactionId, set: { categoryId } });
      }
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'ذخیره دسته‌بندی تراکنش انجام نشد.' }); }
  });
}
