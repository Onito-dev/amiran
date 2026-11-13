'use client';

import Link from 'next/link';

export default function ServiceError({ retry }: { error: unknown; retry: () => void }) {
  return <main className="app-page rtl-dir text-right"><div className="app-panel p-6 space-y-4" role="alert"><h1 className="text-xl font-bold">دریافت اطلاعات خدمت ممکن نشد</h1><p>دوباره تلاش کنید یا به فهرست خدمات برگردید.</p><button className="primary-button" onClick={retry}>تلاش دوباره</button><Link className="text-button" href="/services">فهرست خدمات</Link></div></main>;
}
