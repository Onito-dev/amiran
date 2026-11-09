import Link from 'next/link';

export default function NotFound() {
  return <main id="main-content" className="min-h-[70vh] flex flex-col items-center justify-center gap-5 px-5 text-center" dir="rtl">
    <p className="text-purple-800 font-bold">۴۰۴</p>
    <h1 className="text-2xl font-black text-slate-900">این صفحه یا خدمت پیدا نشد</h1>
    <p className="text-slate-600">از فهرست خدمات، خدمت مورد نیاز خود را پیدا کنید.</p>
    <div className="flex gap-3"><Link className="primary-button" href="/services">مشاهده خدمات</Link><Link className="secondary-button" href="/">صفحه اصلی</Link></div>
  </main>;
}
