import { randomUUID } from 'node:crypto';
import express, { type Request, type RequestHandler } from 'express';
import { and, eq, gt, isNotNull, isNull, like, or, sql } from 'drizzle-orm';
import { db } from './db/index';
import { notifications, paymentSessions, serviceRequests, users } from './db/schema';
import type { Invoice, TimelineEvent } from './types';

const route = '/api/v1/payment/payping';
const prefix = 'payping:';
const attemptLifetime = 60 * 60 * 1000;
const checkoutError = 'ارتباط با درگاه پی‌پینگ برقرار نشد. دوباره تلاش کنید.';
const minAmount = 1000;
const maxAmount = 50_000_000;
const tomans = new Intl.NumberFormat('fa-IR');

type Case = typeof serviceRequests.$inferSelect;
type Account = typeof users.$inferSelect;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Result = 'verified' | 'pending' | 'failed';
type PaymentDetails = {
  amount?: number;
  clientRefId?: string;
  paymentRefId?: string | number;
  code?: string;
};
type PaypingData = PaymentDetails & {
  paymentCode?: string;
  url?: string;
  metaData?: { code?: number; message?: PaymentDetails & {
    Amount?: number;
    ClientRefId?: string;
    PaymentRefId?: string | number;
    Code?: string;
  } };
};

function gatewayConfig() {
  const token = process.env.PAYPING_TOKEN?.trim();
  const domain = process.env.PAYPING_DOMAIN?.trim() || 'payping.ir';
  if (!token || !['payping.ir', 'payping.io'].includes(domain)) return null;
  return { token, api: 'https://api.' + domain + '/v3/pay' };
}

function returnUrl(clientRefId: string) {
  try {
    const url = new URL(route + '/callback', process.env.APP_URL);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    url.searchParams.set('attempt', clientRefId);
    return url.href;
  } catch {
    return null;
  }
}

function paymentCode(value: unknown) {
  if (typeof value === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(value)) return value;
  return null;
}

function paymentReference(value: unknown) {
  const id = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  return typeof id === 'string' && /^[1-9][0-9]{0,18}$/.test(id)
    && BigInt(id) <= BigInt('9223372036854775807') ? id : null;
}

// PayPing sends paymentRefId as int64. Preserve the source digits on Node 22+.
function parsePaypingJson(raw: string): PaypingData | null {
  return JSON.parse(raw, (key, value, context?: { source?: string }) =>
    /^(paymentRefId|PaymentRefId)$/.test(key) && typeof value === 'number' && context?.source
      ? context.source
      : value);
}

function account(req: Request) {
  return (req as Request & { authUser: Account }).authUser;
}

function payableInvoice(target: Case) {
  const invoice = target.invoice as Invoice | null;
  return invoice?.status === 'unpaid' && !['cancelled', 'rejected', 'completed'].includes(target.status)
    ? invoice
    : null;
}

function activePayments(type: 'wallet' | 'request', targetId: string) {
  return and(
    like(paymentSessions.authority, prefix + '%'),
    eq(paymentSessions.type, type),
    eq(paymentSessions.targetId, targetId),
    eq(paymentSessions.status, 'pending'),
    or(gt(paymentSessions.expiresAt, new Date()), isNotNull(paymentSessions.refId)),
  );
}

// The caller holds a row lock on the case, as does the checkout route.
export async function hasActivePaypingCheckout(tx: Transaction, caseId: string) {
  const [attempt] = await tx.select({ authority: paymentSessions.authority })
    .from(paymentSessions).where(activePayments('request', caseId)).limit(1);
  return Boolean(attempt);
}

async function gatewayPost(config: NonNullable<ReturnType<typeof gatewayConfig>>, path: string, body: string) {
  const response = await fetch(config.api + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.token, Accept: 'application/json', 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  const raw = await response.text();
  let data: PaypingData | null = null;
  try {
    data = parsePaypingJson(raw);
  } catch {
    // Error and pending responses can have an empty body.
  }
  return { status: response.status, data };
}

function checkoutUrl(value: unknown) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const trustedHost = ['payping.ir', 'payping.io'].some(domain =>
      url.hostname === domain || url.hostname.endsWith('.' + domain));
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && trustedHost ? url.href : null;
  } catch {
    return null;
  }
}

async function settle(authority: string, callbackRefId?: string): Promise<Result> {
  const config = gatewayConfig();
  if (!config) return 'pending';

  return db.transaction(async tx => {
    const [session] = await tx.select().from(paymentSessions)
      .where(eq(paymentSessions.authority, authority)).for('update');
    if (!session) return 'failed';
    if (session.status === 'verified' || session.status === 'failed') return session.status;
    const refId = callbackRefId ?? paymentReference(session.refId);
    if (!session.callbackUrl) return 'failed';
    if (!refId) return session.expiresAt > new Date() ? 'pending' : 'failed';

    const isWallet = session.type === 'wallet';
    const [target] = isWallet ? [] : await tx.select().from(serviceRequests)
      .where(eq(serviceRequests.id, session.targetId)).for('update');
    const invoice = target?.customerId === session.userId ? payableInvoice(target) : null;
    const settlesInvoice = target && invoice?.amount === session.amount;
    // A case can be cancelled or its invoice changed while the payer is at the gateway.
    // Apply the confirmed funds to the owner's wallet if the case can no longer accept them.
    const [owner] = !settlesInvoice ? await tx.select({ walletBalance: users.walletBalance }).from(users)
      .where(eq(users.uid, session.userId)).for('update') : [];
    if (!settlesInvoice && (!owner || owner.walletBalance > 2_147_483_647 - session.amount)) {
      return 'pending';
    }

    const clientRefId = new URL(session.callbackUrl).searchParams.get('attempt');
    if (!clientRefId) return 'failed';
    const code = authority.slice(prefix.length);
    const verifyBody = `{"paymentCode":${JSON.stringify(code)},"paymentRefId":${refId},"amount":${session.amount}}`;
    let result: Awaited<ReturnType<typeof gatewayPost>>;
    try {
      result = await gatewayPost(config, '/verify', verifyBody);
    } catch {
      console.warn('PayPing verification connection failed', { code });
      return 'pending';
    }
    // Recovery if PayPing acknowledged verification before the local transaction committed.
    const conflict = result.status === 409 && result.data?.metaData?.code === 110
      ? result.data.metaData.message
      : undefined;
    const details = result.status === 200 ? result.data : conflict;
    const confirmed = (details?.amount ?? conflict?.Amount) === session.amount
      && (details?.clientRefId ?? conflict?.ClientRefId) === clientRefId
      && (details?.code ?? conflict?.Code) === code
      && paymentReference(details?.paymentRefId ?? conflict?.PaymentRefId) === refId;
    if (!confirmed) {
      console.warn('PayPing verification did not confirm the stored payment', { code, status: result.status });
      if (result.status === 202 || result.status >= 500 || [401, 403, 429].includes(result.status)) return 'pending';
      await tx.update(paymentSessions).set({ status: 'failed' }).where(eq(paymentSessions.authority, authority));
      return 'failed';
    }

    const now = new Date();
    const timestamp = now.toLocaleString('fa-IR');
    const title = settlesInvoice ? 'پرداخت پرونده از طریق پی‌پینگ' : 'واریز پرداخت پی‌پینگ به کیف پول';
    const description = `مبلغ ${tomans.format(session.amount)} تومان با شماره پیگیری ${refId} ${settlesInvoice ? 'پرداخت شد.' : 'به کیف پول شما واریز شد.'}`;
    if (settlesInvoice) {
      const timeline = [...target.timeline as TimelineEvent[], {
        id: randomUUID(), status: 'under_review', title, description, timestamp,
      }];
      await tx.update(serviceRequests).set({
        invoice: { ...invoice, status: 'paid', paid_at: timestamp, paymentMethod: 'gateway' } satisfies Invoice,
        paymentTrackingCode: refId,
        currentStep: 5,
        status: 'under_review',
        operatorId: 'user-op',
        timeline,
        updatedAt: timestamp,
      }).where(eq(serviceRequests.id, target.id));
    } else {
      await tx.update(users).set({ walletBalance: sql`${users.walletBalance} + ${session.amount}` })
        .where(eq(users.uid, session.userId));
    }
    await tx.insert(notifications).values({
      id: randomUUID(), userId: session.userId, title, description, timestamp, read: false,
    });
    await tx.update(paymentSessions).set({ status: 'verified', refId, walletCreditedAt: settlesInvoice ? null : now })
      .where(eq(paymentSessions.authority, authority));
    return 'verified';
  });
}

function dashboard(paymentCode: string, type?: string) {
  const params = new URLSearchParams({ payping: paymentCode });
  if (type === 'wallet') params.set('tab', 'wallet');
  if (type === 'request') params.set('tab', 'cases');
  return '/dashboard?' + params;
}

export function registerPaypingRoutes(app: express.Express, authenticate: RequestHandler, limit: RequestHandler) {
  app.post(route + '/request', authenticate, limit, async (req, res) => {
    const config = gatewayConfig();
    const clientRefId = randomUUID();
    const callbackUrl = returnUrl(clientRefId);
    if (!config || !callbackUrl) {
      return res.status(503).json({ error: 'درگاه پی‌پینگ هنوز پیکربندی نشده است.' });
    }

    const me = account(req);
    const { type, targetId, amount: requestedAmount } = req.body ?? {};
    if (type !== 'wallet' && (type !== 'request' || typeof targetId !== 'string')) {
      return res.status(400).json({ error: 'نوع پرداخت یا شناسه پرونده نامعتبر است.' });
    }

    try {
      const result = await db.transaction(async tx => {
        let amount = requestedAmount;
        let paymentTarget = me.uid;
        let description = 'شارژ کیف پول امیرانت';
        if (type === 'request') {
          const [target] = await tx.select().from(serviceRequests)
            .where(and(eq(serviceRequests.id, targetId), eq(serviceRequests.customerId, me.uid))).for('update');
          if (!target) return { status: 404, body: { error: 'فاکتور پرونده یافت نشد.' } };
          const invoice = payableInvoice(target);
          if (!invoice) return { status: 409, body: { error: 'فاکتور قابل پرداخت نیست.' } };
          amount = invoice.amount;
          paymentTarget = target.id;
          description = 'پرداخت پرونده امیرانت ' + target.trackingCode;
        }
        if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < minAmount || amount > maxAmount) {
          return { status: 400, body: { error: 'مبلغ باید بین ۱٬۰۰۰ تا ۵۰٬۰۰۰٬۰۰۰ تومان باشد.' } };
        }
        if (type === 'wallet') {
          const [owner] = await tx.select({ walletBalance: users.walletBalance }).from(users)
            .where(eq(users.uid, me.uid)).for('update');
          if (!owner || owner.walletBalance > 2_147_483_647 - amount) {
            return { status: 400, body: { error: 'امکان شارژ کیف پول با این مبلغ وجود ندارد.' } };
          }
        }

        const [existing] = await tx.select().from(paymentSessions).where(and(
          activePayments(type, paymentTarget),
          type === 'wallet' ? eq(paymentSessions.amount, amount) : undefined,
        )).limit(1);
        if (existing) {
          if (existing.amount === amount && existing.refId) {
            return { status: 200, body: { paymentUrl: dashboard(existing.authority.slice(prefix.length), type) } };
          }
          if (existing.amount === amount && !existing.refId && existing.paymentUrl) {
            return { status: 200, body: { paymentUrl: existing.paymentUrl } };
          }
          return { status: 409, body: { error: 'یک پرداخت برای این مبلغ در حال بررسی است. وضعیت آن را در کارتابل ببینید.' } };
        }

        const { status, data } = await gatewayPost(config, '', JSON.stringify({
          amount,
          returnUrl: callbackUrl,
          clientRefId,
          description,
          payerIdentity: me.phoneNumber,
          payerName: [me.firstName, me.lastName].filter(Boolean).join(' ').trim() || 'کاربر امیرانت',
        }));
        const code = paymentCode(data?.paymentCode);
        const paymentUrl = checkoutUrl(data?.url);
        if (status !== 200 || !code || !paymentUrl || data?.amount !== amount) {
          console.warn('PayPing create payment failed', { status });
          return { status: 502, body: { error: checkoutError } };
        }
        await tx.insert(paymentSessions).values({
          authority: prefix + code, amount, description, type, targetId: paymentTarget,
          userId: me.uid, callbackUrl, paymentUrl, expiresAt: new Date(Date.now() + attemptLifetime),
        });
        return { status: 200, body: { paymentUrl } };
      });
      return res.set('Cache-Control', 'no-store').status(result.status).json(result.body);
    } catch (error) {
      console.error('PayPing checkout error', error);
      return res.status(502).json({ error: checkoutError });
    }
  });

  app.post(route + '/callback', express.urlencoded({ extended: false, limit: '16kb' }), async (req, res) => {
    const attempt = req.query.attempt;
    const { status, data: rawData } = req.body ?? {};
    if (typeof attempt !== 'string' || !/^[a-f0-9-]{36}$/.test(attempt)) return res.redirect(303, dashboard('failed'));

    let resultCode = 'failed';
    let type: string | undefined;
    try {
      if (status === '0' || status === 0) {
        const callbackUrl = returnUrl(attempt);
        if (callbackUrl) {
          const [session] = await db.update(paymentSessions).set({ status: 'failed' }).where(and(
            eq(paymentSessions.callbackUrl, callbackUrl), like(paymentSessions.authority, prefix + '%'),
            eq(paymentSessions.status, 'pending'), isNull(paymentSessions.refId),
          )).returning({ type: paymentSessions.type });
          type = session?.type;
        }
      } else if ((status === '1' || status === 1) && typeof rawData === 'string') {
        const data = parsePaypingJson(rawData);
        const code = paymentCode(data?.paymentCode);
        const refId = paymentReference(data?.paymentRefId);
        if (code && refId && data?.clientRefId === attempt) {
          const authority = prefix + code;
          const [session] = await db.select().from(paymentSessions).where(eq(paymentSessions.authority, authority));
          if (session?.callbackUrl && new URL(session.callbackUrl).searchParams.get('attempt') === attempt
            && session.amount === data.amount) {
            resultCode = code;
            type = session.type;
            if (session.status === 'pending') {
              await db.update(paymentSessions).set({ refId }).where(and(
                eq(paymentSessions.authority, authority), eq(paymentSessions.status, 'pending'),
                isNull(paymentSessions.refId),
              ));
              await settle(authority, refId);
            }
          }
        }
      }
    } catch (error) {
      console.error('PayPing callback error', error);
    }
    return res.set('Cache-Control', 'no-store').redirect(303, dashboard(resultCode, type));
  });

  app.post(route + '/result', authenticate, limit, async (req, res) => {
    const code = paymentCode(req.body?.paymentCode);
    if (!code) return res.status(400).json({ error: 'شناسه پرداخت نامعتبر است.' });
    const authority = prefix + code;
    try {
      const [session] = await db.select().from(paymentSessions).where(and(
        eq(paymentSessions.authority, authority), eq(paymentSessions.userId, account(req).uid),
      ));
      if (!session) return res.status(404).json({ error: 'پرداخت یافت نشد.' });
      const status = session.status === 'pending' ? await settle(authority) : session.status;
      const [confirmed] = status === 'verified' && session.status !== 'verified'
        ? await db.select().from(paymentSessions).where(eq(paymentSessions.authority, authority))
        : [session];
      return res.set('Cache-Control', 'no-store').json({
        status,
        amount: session.amount,
        refId: status === 'verified' ? confirmed?.refId : undefined,
        creditedToWallet: status === 'verified' && session.type === 'request' && confirmed?.walletCreditedAt ? true : undefined,
      });
    } catch (error) {
      console.error('PayPing result error', error);
      return res.status(503).json({ error: 'دریافت وضعیت پرداخت ممکن نشد. دوباره تلاش کنید.' });
    }
  });
}
