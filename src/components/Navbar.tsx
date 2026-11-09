import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bell, ChevronDown, Headphones, LogOut, Menu, UserRound, Wallet, X } from 'lucide-react';
import type { User, Notification } from '../types';
import { formatPrice, formatNumber } from '../utils/jalali';
interface Props {
  currentUser: User | null; onOpenAuth: () => void; onLogout: () => void;
  onNavigateHome: () => void; onNavigateDashboard: () => void; onNavigateCatalog: () => void;
  activeView?: string; notifications: Notification[]; onMarkNotificationsRead: () => void;
}
export default function Navbar({ currentUser, onOpenAuth, onLogout, onNavigateHome, onNavigateDashboard, onNavigateCatalog, activeView, notifications, onMarkNotificationsRead }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const unread = notifications.filter(n => !n.read).length;
  return <header className="site-header">
    <div className="header-top"><div className="home-container"><span>یک پیشخوان آنلاین، برای کارهای اداری شما</span><a href="tel:02188990011"><Headphones size={14} /> پشتیبانی <span className="phone-number">۰۲۱–۸۸۹۹۰۰۱۱</span></a></div></div>
    <div className="home-container nav-main">
      <Link href="/" className="brand" aria-label="امیرانت، صفحه اصلی"><img src="/logo.svg" alt="" width="45" height="45" /><span><b>امیرانت<span className="brand-dot">.</span></b><small>همراه شما در مسیر کارهای اداری</small></span></Link>
      <nav className="desktop-nav" aria-label="ناوبری اصلی"><Link className={activeView === 'home' ? 'selected' : ''} href="/">خانه</Link><Link className={activeView === 'catalog' || activeView === 'service-detail' ? 'selected' : ''} href="/services">خدمات ما <ChevronDown size={13} /></Link><Link href="/tracking" className={activeView === 'tracking' ? 'selected' : ''}>پیگیری درخواست</Link><Link href="/#how-it-works">چطور کار می‌کند؟</Link><Link href="/#faq">سؤالات متداول</Link></nav>
      <div className="nav-actions">{currentUser ? <>
        <div className="notification-wrapper"><button className="icon-button" aria-label={`اعلان‌ها، ${formatNumber(unread)} خوانده‌نشده`} aria-expanded={alertsOpen} onClick={() => { setAlertsOpen(!alertsOpen); if (!alertsOpen) onMarkNotificationsRead(); }}><Bell size={20} />{unread > 0 && <span className="unread-dot" />}</button>{alertsOpen && <div className="notification-panel"><b>اعلان‌های شما</b>{notifications.length ? notifications.map(n => <div key={n.id}><strong>{n.title}</strong><p>{n.description}</p></div>) : <p>اعلان جدیدی ندارید.</p>}</div>}</div>
        <Link className="primary-button account-button" href={currentUser.role === 'customer' ? '/dashboard' : '/admin'}><UserRound size={17} />کارتابل من</Link><button className="icon-button" onClick={onLogout} aria-label="خروج از حساب"><LogOut size={18} /></button>
      </> : <button className="primary-button account-button" onClick={onOpenAuth}><UserRound size={17} />ورود / ثبت‌نام<ArrowLeft size={15} /></button>}
      <button className="icon-button mobile-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'} aria-expanded={menuOpen} aria-controls="mobile-navigation">{menuOpen ? <X /> : <Menu />}</button></div>
    </div>
    {menuOpen && <nav id="mobile-navigation" className="mobile-nav home-container" aria-label="ناوبری موبایل">{[['/', 'صفحه اصلی'], ['/services', 'همه خدمات'], ['/tracking', 'پیگیری درخواست'], ['/#how-it-works', 'چطور کار می‌کند؟'], ['/#faq', 'سؤالات متداول']].map(([href, label]) => <Link key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</Link>)}{currentUser && <span className="mobile-wallet"><Wallet size={17} /> موجودی: {formatPrice(currentUser.walletBalance || 0)}</span>}</nav>}
  </header>;
}
