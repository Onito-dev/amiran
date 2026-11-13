import React, { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api';
import { formatPrice } from '../utils/jalali';

type Category = { id: string; name: string; kind: 'income' | 'expense' };
type Transaction = { id: string; title: string; userId: string; amount: number; kind: Category['kind']; date: string; categoryId: string };
const control = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm';

export default function WalletCategoriesAdmin() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Category['kind']>('income');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const res = await apiFetch('/api/v1/admin/wallet'); const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCategories(data.categories); setTransactions(data.transactions);
    } catch (err) { setError(err instanceof Error ? err.message : 'دریافت تراکنش‌ها ممکن نشد.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const assign = async (transactionId: string, categoryId: string) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const res = await apiFetch('/api/v1/admin/wallet/classification', { method: 'PATCH', body: JSON.stringify({ transactionId, categoryId }) }); const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setTransactions(previous => previous.map(row => row.id === transactionId ? { ...row, categoryId } : row));
      setMessage('دسته‌بندی تراکنش ذخیره شد.');
    } catch (err) { setError(err instanceof Error ? err.message : 'ذخیره انجام نشد.'); }
    finally { setBusy(false); }
  };
  return <section className="space-y-5" aria-busy={busy || loading}>
    <div><h2 className="text-lg font-bold">کیف پول و دسته‌بندی تراکنش‌ها</h2><p className="mt-2 text-sm leading-7 text-slate-600">درآمد یعنی افزایش موجودی کیف پول مشتری و هزینه یعنی پرداخت از آن. دسته‌بندی برای گزارش‌گیری است و مبلغ یا موجودی را تغییر نمی‌دهد.</p></div>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
    <form className="sleek-card space-y-4 p-5" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setError(''); setMessage('');
      try {
        const res = await apiFetch('/api/v1/admin/wallet/categories', { method: 'POST', body: JSON.stringify({ name, kind }) }); const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setCategories(previous => [...previous, data.category]); setName(''); setMessage('دسته‌بندی جدید ذخیره شد.');
      } catch (err) { setError(err instanceof Error ? err.message : 'ثبت دسته‌بندی انجام نشد.'); }
      finally { setBusy(false); }
    }}>
      <h3 className="font-bold">افزودن دسته‌بندی مالی</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-2"><span className="text-sm">عنوان دسته‌بندی</span><input className={control} required maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="مثلاً شارژ مشتری یا هزینه خدمات" /></label>
        <label className="space-y-2"><span className="text-sm">نوع</span><select className={control} value={kind} onChange={e => setKind(e.target.value as Category['kind'])}><option value="income">درآمد / افزایش موجودی</option><option value="expense">هزینه / کاهش موجودی</option></select></label>
      </div>
      <button className="primary-button" disabled={busy || loading || !name.trim()}>{busy ? 'در حال ذخیره…' : 'افزودن دسته‌بندی'}</button>
    </form>
    <div className="sleek-card space-y-4 p-5">
      <label className="block space-y-2"><span className="text-sm font-bold">فیلتر دسته‌بندی</span><select className={control} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">همه تراکنش‌ها</option><option value="none">بدون دسته‌بندی</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name} ({category.kind === 'income' ? 'درآمد' : 'هزینه'})</option>)}</select></label>
      <button type="button" className="text-button" onClick={() => void load()} disabled={loading || busy}>دریافت دوباره تراکنش‌ها</button>
      {loading ? <p role="status">در حال دریافت تراکنش‌ها…</p> : <div className="space-y-3">{transactions.filter(row => filter === 'all' || (filter === 'none' ? !row.categoryId : row.categoryId === filter)).map(row => <article key={row.id} className="grid items-center gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
        <div className="min-w-0"><h3 className="text-sm font-bold">{row.title}</h3><p className="mt-1 text-xs text-slate-500" dir="auto">{row.date}</p><p className="mt-2 text-sm font-bold">{row.kind === 'income' ? 'افزایش موجودی' : 'پرداخت از کیف پول'}: {formatPrice(row.amount)}</p></div>
        <label className="space-y-2"><span className="text-xs">دسته‌بندی {row.title}</span><select className={control} disabled={busy} value={row.categoryId} onChange={event => void assign(row.id, event.target.value)}><option value="">بدون دسته‌بندی</option>{categories.filter(category => category.kind === row.kind).map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      </article>)}{!transactions.some(row => filter === 'all' || (filter === 'none' ? !row.categoryId : row.categoryId === filter)) && <p className="text-sm text-slate-600">تراکنشی در این دسته وجود ندارد.</p>}</div>}
    </div>
  </section>;
}
