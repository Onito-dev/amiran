import { useEffect, useRef, useState } from 'react';
import { ArrowUpLeft } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { formatPrice } from '../utils/jalali';

type PaymentGatewayProps = {
  amount: number;
  serviceTitle: string;
  onCancel: () => void;
} & ({ type: 'wallet' } | { type: 'request'; trackingCode: string; requestId: string });

export default function PaymentGateway(props: PaymentGatewayProps) {
  const { amount, serviceTitle, onCancel } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const section = useRef<HTMLElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    section.current?.focus();
    const resetBusy = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
    window.addEventListener('pageshow', resetBusy);
    return () => {
      request.current?.abort();
      window.removeEventListener('pageshow', resetBusy);
    };
  }, []);

  async function startPayment() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      const payment = props.type === 'request'
        ? { type: props.type, targetId: props.requestId }
        : { type: props.type, amount };
      const response = await apiFetch('/api/v1/payment/payping/request', {
        method: 'POST',
        body: JSON.stringify(payment),
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || typeof data.paymentUrl !== 'string') {
        setError(data.error || 'ساخت پرداخت ممکن نشد. دوباره تلاش کنید.');
        setBusy(false);
        return;
      }
      window.location.assign(data.paymentUrl);
    } catch {
      if (!controller.signal.aborted) {
        setError('ارتباط با سامانه برقرار نشد. دوباره تلاش کنید.');
        setBusy(false);
      }
    } finally {
      request.current = null;
    }
  }

  return (
    <section ref={section} tabIndex={-1} dir="rtl" aria-label="پرداخت با پی‌پینگ" className="app-panel mx-auto w-full max-w-xl space-y-4 p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">پرداخت با پی‌پینگ</h2>
        <p className="mt-1 text-sm text-slate-600">{serviceTitle}</p>
      </div>
      <dl className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
        {props.type === 'request' && (
          <div className="flex flex-wrap justify-between gap-2">
            <dt>شماره پرونده</dt><dd><bdi className="font-semibold">{props.trackingCode}</bdi></dd>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <dt>مبلغ پرداخت</dt><dd className="font-bold">{formatPrice(amount)}</dd>
        </div>
      </dl>
      <p className="text-sm leading-6 text-slate-600">اطلاعات کارت را در صفحهٔ رسمی درگاه وارد می‌کنید. مبلغ نهایی با احتساب کارمزد احتمالی در درگاه نمایش داده می‌شود.</p>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2" aria-busy={busy}>
        <button type="button" className="primary-button disabled:opacity-60" disabled={busy} onClick={startPayment}>
          {busy ? 'در حال اتصال به پی‌پینگ…' : 'ادامه به درگاه'}
          <ArrowUpLeft size={17} aria-hidden="true" />
        </button>
        <button type="button" className="secondary-button disabled:opacity-60" disabled={busy} onClick={onCancel}>بازگشت</button>
      </div>
    </section>
  );
}
