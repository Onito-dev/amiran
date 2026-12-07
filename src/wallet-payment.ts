import crypto from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from './db/index';
import { users, serviceRequests, notifications } from './db/schema';
import { hasActivePaypingCheckout } from './payping-payment';
import type { Invoice } from './types';

// Locks both the invoice and wallet so retries cannot debit twice and referral
// credits cannot be overwritten by a concurrent payment.
export async function settleWalletRequest(id: string, caller: { uid: string; role: string }) {
  return db.transaction(async tx => {
    const [request] = await tx.select().from(serviceRequests).where(eq(serviceRequests.id, id)).for('update');
    if (!request) return { status: 404, body: { error: 'درخواست یافت نشد.' } };
    if (caller.uid !== request.customerId && !['admin', 'operator'].includes(caller.role)) return { status: 403, body: { error: 'شما به این پرونده دسترسی ندارید.' } };
    const invoice = request.invoice as Invoice | null;
    if (!invoice || !Number.isSafeInteger(invoice.amount) || invoice.amount < 0) return { status: 400, body: { error: 'فاکتور معتبر نیست.' } };
    if (invoice.status === 'paid') return { status: 200, body: { message: 'پرداخت قبلاً ثبت شده است.', request } };
    if (['cancelled', 'rejected'].includes(request.status)) return { status: 400, body: { error: 'پرونده لغوشده یا ردشده قابل پرداخت نیست.' } };
    if (await hasActivePaypingCheckout(tx, id)) {
      return { status: 409, body: { error: 'برای این فاکتور پرداختی در پی‌پینگ باز است. ابتدا آن را تکمیل یا در درگاه لغو کنید.' } };
    }
    const [customer] = await tx.select().from(users).where(eq(users.uid, request.customerId)).for('update');
    if (!customer || customer.walletBalance < invoice.amount) return { status: 400, body: { error: 'موجودی کیف پول برای پرداخت این فاکتور کافی نیست.' } };
    const timestamp = new Date().toLocaleString('fa-IR');
    const tracking = 'WAL-' + crypto.randomUUID();
    const timeline = [...request.timeline as object[], { id: crypto.randomUUID(), status: 'under_review', title: 'پرداخت موفق از کیف پول', description: `مبلغ ${invoice.amount.toLocaleString('fa-IR')} تومان از کیف پول کسر شد. شماره سند: ${tracking}`, timestamp }];
    await tx.update(users).set({ walletBalance: sql`${users.walletBalance} - ${invoice.amount}` }).where(eq(users.uid, customer.uid));
    const [updated] = await tx.update(serviceRequests).set({ invoice: { ...invoice, status: 'paid', paid_at: timestamp, paymentMethod: 'wallet' }, paymentTrackingCode: tracking, currentStep: 5, status: 'under_review', operatorId: 'user-op', timeline, updatedAt: timestamp }).where(eq(serviceRequests.id, id)).returning();
    await tx.insert(notifications).values({ id: crypto.randomUUID(), userId: customer.uid, title: 'پرداخت پرونده از کیف پول', description: `مبلغ ${invoice.amount.toLocaleString('fa-IR')} تومان بابت پرونده ${request.trackingCode} پرداخت شد.`, timestamp, read: false });
    return { status: 200, body: { message: 'پرداخت با موفقیت انجام شد.', request: updated } };
  });
}
