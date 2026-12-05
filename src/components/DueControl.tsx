import React, { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { ServiceRequest } from '../types';
import { dueFromWorkdays, dueLeft, formatDue, getDue } from '../utils/due';

const DAY_CHOICES = [0, 1, 2, 3, 5, 7, 10];
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
const fa = (n: number) => new Intl.NumberFormat('fa-IR').format(n);

// Staff pick when the order will be done: working days from today + an hour.
// value: undefined = unchanged, null = clear it, string = new ISO time.
export function DueControl({ request, value, onChange }: { request: ServiceRequest; value: string | null | undefined; onChange: (v: string | null | undefined) => void }) {
  const current = getDue(request);
  const [days, setDays] = useState<number | null>(null);
  const [hour, setHour] = useState(14);
  useEffect(() => { setDays(null); setHour(14); }, [request.id]);
  const pick = (d: number, h = hour) => { setDays(d); onChange(dueFromWorkdays(d, h).toISOString()); };
  const chosen = typeof value === 'string' ? new Date(value) : null;
  const left = current ? dueLeft(current) : null;

  return <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
    <p className="flex items-center gap-2 text-xs font-bold text-slate-700"><CalendarClock className="h-4 w-4 text-[#9c27b0]" aria-hidden="true" />موعد انجام سفارش</p>
    <p className="text-xs text-slate-600">
      {current ? <>فعلی: <b className="text-slate-800">{formatDue(current)}</b> <span className={left?.late ? 'text-rose-700' : 'text-emerald-700'}>({left?.text})</span></> : 'هنوز موعدی اعلام نشده است.'}
    </p>
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="چند روز کاری دیگر">
      {DAY_CHOICES.map(d => <button key={d} type="button" aria-pressed={days === d && typeof value === 'string'} onClick={() => pick(d)}
        className={`min-h-9 rounded-xl border px-3 text-xs font-bold transition-colors ${days === d && typeof value === 'string' ? 'border-[#9c27b0] bg-[#9c27b0] text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>
        {d === 0 ? 'امروز' : `${fa(d)} روز کاری`}</button>)}
    </div>
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <label className="flex items-center gap-2 text-slate-600">ساعت
        <select value={hour} onChange={e => { const h = Number(e.target.value); setHour(h); if (days !== null) pick(days, h); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-bold text-slate-800">
          {HOURS.map(h => <option key={h} value={h}>{fa(h)}:۰۰</option>)}
        </select>
      </label>
      {current && <button type="button" onClick={() => { setDays(null); onChange(value === null ? undefined : null); }} className={`rounded-lg px-2 py-1.5 font-bold ${value === null ? 'bg-rose-100 text-rose-800' : 'text-rose-700 hover:bg-rose-50'}`}>{value === null ? 'موعد حذف می‌شود ✓' : 'حذف موعد'}</button>}
      {typeof value === 'string' && <button type="button" onClick={() => { setDays(null); onChange(undefined); }} className="rounded-lg px-2 py-1.5 text-slate-600 hover:bg-slate-100">انصراف</button>}
    </div>
    {chosen && <p className="text-xs font-bold text-purple-900" role="status">موعد جدید: {formatDue(chosen)} — پس از ثبت تغییرات برای متقاضی نمایش داده می‌شود.</p>}
  </div>;
}

// The applicant's other cases, so staff see the whole picture of this person.
export function CustomerCases({ request, requests, serviceTitle, onOpen, statusLabel }: { request: ServiceRequest; requests: ServiceRequest[]; serviceTitle: (id: string) => string; onOpen: (r: ServiceRequest) => void; statusLabel: (s: ServiceRequest['status']) => string }) {
  const others = requests.filter(r => r.id !== request.id && (r.customerId === request.customerId || (!!request.customerPhone && r.customerPhone === request.customerPhone)));
  return <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
    <p className="text-xs font-bold text-slate-700">پرونده‌های دیگر {request.customerName || 'این متقاضی'} <span className="font-normal text-slate-500">({fa(others.length)})</span></p>
    {others.length ? <ul className="divide-y divide-slate-100">
      {others.map(r => { const due = getDue(r); return <li key={r.id}><button type="button" onClick={() => onOpen(r)} className="flex w-full items-center justify-between gap-3 py-2 text-right text-xs hover:bg-slate-50">
        <span className="min-w-0"><b className="block truncate text-slate-800">{serviceTitle(r.serviceId)}</b><bdi className="text-slate-500">{r.trackingCode}</bdi>{due && <span className="text-slate-500"> · موعد {formatDue(due)}</span>}</span>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-700">{statusLabel(r.status)}</span>
      </button></li>; })}
    </ul> : <p className="text-xs text-slate-500">پروندهٔ دیگری از این متقاضی ثبت نشده است.</p>}
  </div>;
}
