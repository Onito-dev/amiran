import React, { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api';
import { formatPrice, formatNumber } from '../utils/jalali';

interface ReferralInfo { code: string; enabled: boolean; reward: number; count: number; total: number; rewards: { amount: number; createdAt: string }[] }
export default function ReferralCard() {
  const [data, setData] = useState<ReferralInfo | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true); setMessage('');
    try { const res = await apiFetch('/api/v1/referrals/me'); const body = await res.json(); if (!res.ok) throw new Error(body.error); setData(body); }
    catch { setMessage('دریافت اطلاعات دعوت ناموفق بود. دوباره تلاش کنید.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const link = data && typeof window !== 'undefined' ? `${window.location.origin}/?ref=${data.code}` : '';
  return <section className="sleek-card p-5 space-y-4" aria-labelledby="referral-title">
    <h2 id="referral-title" className="font-bold text-slate-900">دعوت دوستان و دریافت اعتبار</h2>
    {loading && <p role="status">در حال دریافت اطلاعات دعوت…</p>}
    {data && <>
      <p className="text-sm text-slate-600">{data.enabled ? `با ثبت‌نام هر دوست از لینک شما، ${formatPrice(data.reward)} به کیف پولتان اضافه می‌شود.` : 'پرداخت پاداش دعوت در حال حاضر غیرفعال است.'}</p>
      <p className="text-sm text-slate-600">اولین لینک دعوت تا ۳ روز در همین مرورگر معتبر می‌ماند، حتی پس از بستن مرورگر. پاداش فقط برای حساب جدید با شماره تأییدشده است.</p>
      <label htmlFor="personal-referral" className="block text-sm font-bold">لینک شخصی شما</label>
      <div className="flex flex-col sm:flex-row gap-3">
        <input id="personal-referral" readOnly dir="ltr" value={link} className="w-full min-w-0 rounded-xl border border-slate-200 p-3 text-sm" onFocus={e => e.target.select()} />
        <button type="button" className="btn-primary min-h-11 shrink-0 px-5" onClick={async () => { try { await navigator.clipboard.writeText(link); setMessage('لینک دعوت کپی شد.'); } catch { setMessage('لینک را از کادر بالا انتخاب و کپی کنید.'); } }}>کپی لینک</button>
      </div>
      <p className="text-sm">ثبت‌نام موفق: {formatNumber(data.count)} · مجموع اعتبار: {formatPrice(data.total)}</p>
      {data.rewards.length > 0 && <details><summary className="cursor-pointer py-3">تاریخچه پاداش‌ها</summary><ul className="space-y-2 text-sm">{data.rewards.map((r, i) => <li key={i}>{new Date(r.createdAt).toLocaleString('fa-IR')} — {formatPrice(r.amount)}</li>)}</ul></details>}
    </>}
    <p role="status" className="text-sm min-h-6">{message}</p>
    {!data && !loading && <button type="button" onClick={load} className="btn-primary min-h-11 px-4">تلاش مجدد</button>}
  </section>;
}
