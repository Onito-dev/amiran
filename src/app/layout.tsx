import type { Metadata } from 'next';
import '../index.css';
import { fontVariables } from '../looks/fonts';
import { LOOK_BOOT_SCRIPT, DEFAULT_LOOK } from '../looks/registry';
import { LookProvider } from '../looks/LookContext';
import DevLookSwitcher from '../looks/DevLookSwitcher';
import LookGlobals from '../looks/LookGlobals';
import { themeCss } from '../looks/themes';
import { DEFAULT_FONT, DEFAULT_PALETTE } from '../looks/themes';
const THEME_CSS = themeCss();
export const metadata: Metadata = {
  metadataBase: new URL('https://amirant.ir'),
  title: 'امیرانت | خدمات اداری و ثبتی آنلاین',
  description: 'خدمات اداری، ثبتی و مالیاتی را آنلاین به کارشناس بسپارید. مشاهده مدارک و هزینه، ثبت درخواست و پیگیری مرحله‌به‌مرحله در امیرانت.',
  alternates: { canonical: '/' },
  icons: { icon: '/logo.svg' },
  openGraph: { locale: 'fa_IR', type: 'website', siteName: 'امیرانت', title: 'امیرانت | کارهای اداری، به سادگی آنلاین', description: 'انتخاب خدمت، ثبت آنلاین مدارک و پیگیری پرونده با کارشناس.' },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fa" dir="rtl" data-look={DEFAULT_LOOK} data-palette={DEFAULT_PALETTE} data-font={DEFAULT_FONT} data-mode="light" className={fontVariables} suppressHydrationWarning><head>
    <script dangerouslySetInnerHTML={{ __html: LOOK_BOOT_SCRIPT }} />
    <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
  </head><body><a className="skip-link" href="#main-content">رفتن به محتوای اصلی</a>
    <LookProvider>{children}<LookGlobals /><DevLookSwitcher /></LookProvider>
  </body></html>;
}
