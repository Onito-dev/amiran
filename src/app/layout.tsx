import type { Metadata } from 'next';
import '../index.css';
export const metadata: Metadata = {
  metadataBase: new URL('https://amirant.ir'),
  title: 'امیرانت | خدمات اداری و ثبتی آنلاین',
  description: 'خدمات اداری، ثبتی و مالیاتی را آنلاین به کارشناس بسپارید. مشاهده مدارک و هزینه، ثبت درخواست و پیگیری مرحله‌به‌مرحله در امیرانت.',
  alternates: { canonical: '/' },
  icons: { icon: '/logo.svg' },
  openGraph: { locale: 'fa_IR', type: 'website', siteName: 'امیرانت', title: 'امیرانت | کارهای اداری، به سادگی آنلاین', description: 'انتخاب خدمت، ثبت آنلاین مدارک و پیگیری پرونده با کارشناس.' },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fa" dir="rtl"><head>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
    <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  </head><body><a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>{children}</body></html>;
}
