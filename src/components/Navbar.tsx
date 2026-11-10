import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bell, BookOpen, ChevronLeft, Headphones, LayoutDashboard, Layers3, LogOut, Search, SearchCheck, UserRound, Wallet, X } from 'lucide-react';
import type { User, Notification } from '../types';
import { formatPrice, formatNumber } from '../utils/jalali';

interface Props {
  currentUser: User | null; onOpenAuth: () => void; onLogout: () => void;
  activeView?: string; notifications: Notification[]; onMarkNotificationsRead: () => void;
}
export default function Navbar({ currentUser, onOpenAuth, onLogout, activeView, notifications, onMarkNotificationsRead }: Props) {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsRef = useRef<HTMLDivElement>(null);
  const unread = notifications.filter(n => !n.read).length;
  const accountPath = currentUser && currentUser.role !== 'customer' ? '/admin' : '/dashboard';
  const items = [
    { href: '/', label: 'پیشخوان', icon: LayoutDashboard, active: activeView === 'home' },
    { href: '/services', label: 'خدمات', icon: Layers3, active: ['catalog', 'service-detail', 'request-wizard'].includes(activeView || '') },
    { href: '/tracking', label: 'پیگیری درخواست', icon: SearchCheck, active: activeView === 'tracking' },
    { href: accountPath, label: 'کارتابل من', icon: UserRound, active: activeView === 'dashboard' },
  ];
  const title = activeView === 'catalog' ? 'همه خدمات' : activeView === 'service-detail' ? 'جزئیات خدمت' : activeView === 'request-wizard' ? 'ثبت درخواست' : activeView === 'tracking' ? 'پیگیری درخواست' : activeView === 'dashboard' ? 'کارتابل من' : 'نمای کلی';
  useEffect(() => {
    if (!alertsOpen) return;
    function dismiss(event: PointerEvent) { if (!alertsRef.current?.contains(event.target as Node)) setAlertsOpen(false); }
    function escape(event: KeyboardEvent) { if (event.key === 'Escape') { setAlertsOpen(false); alertsRef.current?.querySelector('button')?.focus(); } }
    document.addEventListener('pointerdown', dismiss); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', dismiss); document.removeEventListener('keydown', escape); };
  }, [alertsOpen]);
  const brand = <Link href="/" className="brand" aria-label="امیرانت، پیشخوان خدمات"><img src="/logo.svg" alt="" width="40" height="40" /><span><b>امیرانت<span className="brand-dot">.</span></b><small>پیشخوان خدمات آنلاین</small></span></Link>;
  return <>
    <aside className="app-sidebar" aria-label="منوی پیشخوان">
      <div className="sidebar-brand">{brand}</div>
      <div className="workspace-label"><span className="workspace-icon"><Layers3 size={18} aria-hidden="true" /></span><span><b>میز خدمات شما</b><small>اداری، ثبتی و مالیاتی</small></span></div>
      <span className="nav-section-label">دسترسی سریع</span>
      <nav className="sidebar-nav" aria-label="ناوبری اصلی">{items.map(({ href, label, icon: Icon, active }) => <Link key={href} href={href} className={active ? 'selected' : ''} aria-current={active ? 'page' : undefined}><Icon size={20} aria-hidden="true" /><span>{label}</span>{active && <ChevronLeft size={15} className="nav-chevron" aria-hidden="true" />}</Link>)}</nav>
      <div className="sidebar-guide"><span className="nav-section-label">راهنما و همراهی</span><Link href="/#how-it-works"><BookOpen size={18} aria-hidden="true" /> راهنمای ثبت درخواست</Link><Link href="/#faq"><Headphones size={18} aria-hidden="true" /> پرسش‌های متداول</Link></div>
      <div className="sidebar-bottom">
        <div className="sidebar-support"><Headphones size={23} aria-hidden="true" /><b>در کنارتان هستیم</b><p>برای انتخاب خدمت راهنمایی می‌خواهید؟</p><a href="tel:02188990011">تماس با پشتیبانی <ArrowLeft size={16} aria-hidden="true" /></a></div>
        {currentUser ? <div className="sidebar-account"><span className="account-avatar">{currentUser.firstName?.[0] || <UserRound size={18} />}</span><Link href={accountPath}><b>{currentUser.firstName || 'حساب کاربری'} {currentUser.lastName}</b><small><Wallet size={13} aria-hidden="true" />{formatPrice(currentUser.walletBalance || 0)}</small></Link><button className="icon-button" onClick={onLogout} aria-label="خروج از حساب"><LogOut size={18} /></button></div> : <button className="sidebar-signin" onClick={onOpenAuth}><span className="account-avatar"><UserRound size={20} aria-hidden="true" /></span><span><b>حساب کاربری شما</b><small>ورود یا ساخت حساب</small></span><ArrowLeft size={17} aria-hidden="true" /></button>}
      </div>
    </aside>
    <header className="app-topbar">
      <div className="topbar-location"><span>میز خدمات</span><ChevronLeft size={15} aria-hidden="true" /><b>{title}</b></div>
      <div className="mobile-brand">{brand}</div>
      <div className="topbar-actions"><Link href="/services" className="topbar-search"><Search size={18} aria-hidden="true" /><span>جستجو در خدمات</span></Link><span className="topbar-divider" />
        {currentUser ? <><div className="notification-wrapper" ref={alertsRef}><button className="icon-button" aria-label={'اعلان‌ها، ' + formatNumber(unread) + ' خوانده‌نشده'} aria-expanded={alertsOpen} aria-controls="notifications-panel" onClick={() => { setAlertsOpen(!alertsOpen); if (!alertsOpen) onMarkNotificationsRead(); }}><Bell size={20} />{unread > 0 && <span className="unread-dot" />}</button>{alertsOpen && <div className="notification-panel" id="notifications-panel"><div className="notification-heading"><b>اعلان‌های شما</b><button className="icon-button" onClick={() => setAlertsOpen(false)} aria-label="بستن اعلان‌ها"><X size={18} /></button></div>{notifications.length ? notifications.map(n => <div key={n.id}><strong>{n.title}</strong><p>{n.description}</p></div>) : <p>اعلان جدیدی ندارید.</p>}</div>}</div><Link className="topbar-account" href={accountPath}><span className="account-avatar">{currentUser.firstName?.[0] || <UserRound size={18} />}</span><span>{currentUser.firstName || 'حساب من'}</span></Link><button className="icon-button topbar-logout" onClick={onLogout} aria-label="خروج از حساب"><LogOut size={18} /></button></> : <button className="primary-button account-button" onClick={onOpenAuth}><UserRound size={18} aria-hidden="true" /><span>ورود / ثبت‌نام</span></button>}
      </div>
    </header>
    <nav className="app-bottom-nav" aria-label="ناوبری موبایل">{items.map(({ href, label, icon: Icon, active }) => <Link key={href} href={href} className={active ? 'selected' : ''} aria-current={active ? 'page' : undefined}><span><Icon size={21} aria-hidden="true" /></span>{label}</Link>)}</nav>
  </>;
}
