import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../utils/api';
import { formatPrice } from '../utils/jalali';

type PaymentResult = { status: 'verified' | 'failed' | 'pending'; amount?: number; refId?: string };

export default function PaypingResult({ code, onVerified, onDismiss }: {
  code: string;
  onVerified: () => void;
  onDismiss: () => void;
}) {
  const [result, setResult] = useState<PaymentResult | null>(code === 'failed' ? { status: 'failed' } : null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const notified = useRef(false);

  useEffect(() => {
    if (code === 'failed') return;
    const controller = new AbortController();
    async function check() {
      try {
        const response = await apiFetch('/api/v1/payment/payping/result', {
          method: 'POST',
          body: JSON.stringify({ paymentCode: code }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok) setResult(data);
        else setError(data.error || 'دریافت وضعیت پرداخت ممکن نشد.');
      } catch {
        if (!controller.signal.aborted) setError('دریافت وضعیت پرداخت ممکن نشد.');
      }
    }
    void check();
    return () => controller.abort();
  }, [code, attempt]);

  useEffect(() => {
    if (result?.status !== 'pending' || attempt >= 3) return;
    const timer = window.setTimeout(() => {
      setResult(null);
      setAttempt(value => value + 1);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [result, attempt]);

  useEffect(() => {
    if (result?.status === 'verified' && !notified.current) {
      notified.current = true;
      onVerified();
    }
  }, [result, onVerified]);

  const loading = !result && !error;
  const retry = () => {
    setError('');
    setResult(null);
    setAttempt(value => value + 1);
  };

  return (
    <section dir="rtl" aria-label="نتیجه پرداخت پی‌پینگ" className="app-panel space-y-3 p-4">
      <div role="status" className="space-y-1 text-sm leading-6">
        {loading && <p>در حال بررسی پرداخت پی‌پینگ…</p>}
        {error && <p className="text-rose-700">{error}</p>}
        {result?.status === 'pending' && <p>تأیید پرداخت در حال انجام است. چند لحظه دیگر وضعیت را دوباره بررسی کنید.</p>}
        {result?.status === 'failed' && <p className="text-rose-700">پرداخت لغو شد یا تأیید نشد.</p>}
        {result?.status === 'verified' && (
          <>
            <p className="font-bold text-emerald-800">پرداخت {formatPrice(result.amount ?? 0)} تأیید شد.</p>
            {result.refId && <p>شماره پیگیری <bdi className="font-semibold">{result.refId}</bdi></p>}
          </>
        )}
      </div>
      {!loading && (
        <div className="flex flex-wrap gap-2">
          {(error || result?.status === 'pending') && <button type="button" className="primary-button" onClick={retry}>بررسی دوباره</button>}
          <button type="button" className="secondary-button" onClick={onDismiss}>بستن</button>
        </div>
      )}
    </section>
  );
}
