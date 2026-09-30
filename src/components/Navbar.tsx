import React, { useState } from 'react';
import { ShieldAlert, Bell, LogIn, UserCheck, LogOut, ChevronDown, User as UserIcon, UserPlus, LayoutDashboard, Sparkles, Wallet, BookOpen } from 'lucide-react';
import { User, UserRole } from '../types.js';
import { formatPrice, formatNumber } from '../utils/jalali.js';

interface NavbarProps {
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onNavigateHome: () => void;
  onNavigateDashboard: () => void;
  onNavigateCatalog: () => void;
  activeView?: string;
  notifications: any[];
  onMarkNotificationsRead: () => void;
}

export default function Navbar({
  currentUser,
  onOpenAuth,
  onLogout,
  onNavigateHome,
  onNavigateDashboard,
  onNavigateCatalog,
  activeView,
  notifications,
  onMarkNotificationsRead
}: NavbarProps) {
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadNotifications = notifications.filter(n => !n.read);

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return <span className="text-xs bg-purple-100 text-purple-900 border border-purple-200 font-extrabold px-2.5 py-1 rounded-full">مدیر کل</span>;
      case 'operator':
        return <span className="text-xs bg-purple-50 text-purple-700 border border-purple-200 font-extrabold px-2.5 py-1 rounded-full">کارشناس اپراتور</span>;
      default:
        return <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold px-2.5 py-1 rounded-full">متقاضی خدمت</span>;
    }
  };

  const getRoleText = (role: UserRole) => {
    switch (role) {
      case 'admin': return 'مدیر کل سامانه';
      case 'operator': return 'کارشناس پرونده';
      default: return 'متقاضی خدمت';
    }
  };

  return (
    <nav className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-purple-100/90 px-4 sm:px-6 lg:px-8 py-3 rtl-dir text-right shadow-sm shadow-purple-900/5">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        
        {/* Right Side: Logo & Main Actions */}
        <div className="flex items-center gap-6 sm:gap-10">
          <div
            onClick={onNavigateHome}
            className="flex items-center gap-3 cursor-pointer group select-none shrink-0"
          >
            <div className="relative shrink-0">
              <div className="absolute -inset-1 rounded-xl bg-purple-600/30 blur-sm group-hover:bg-purple-600/50 transition-all duration-300"></div>
              <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-700 via-[#9c27b0] to-purple-900 flex items-center justify-center text-white font-black text-xl shadow-md border border-purple-300/30 group-hover:scale-105 transition-transform duration-300">
                <span className="font-serif">آ</span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight leading-none whitespace-nowrap">امیرانت</h1>
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[#9c27b0] animate-pulse"></span>
              </div>
              {/* Hidden on small screens: the slogan would otherwise wrap into a
                  five-line column and squeeze the navbar controls. */}
              <p className="hidden sm:block text-xs font-bold text-slate-500 mt-1 whitespace-nowrap">سامانه جامع خدمات اداری و ثبتی</p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs sm:text-sm font-bold text-slate-600">
            <button 
              onClick={onNavigateCatalog} 
              className={`transition-all duration-300 cursor-pointer flex items-center gap-1.5 relative py-1 group ${
                activeView === 'catalog' ? 'text-[#9c27b0]' : 'hover:text-[#9c27b0]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#9c27b0]" />
              <span>کاتالوگ خدمات</span>
              <span className={`absolute bottom-0 right-0 h-0.5 bg-[#9c27b0] transition-all duration-300 ${
                activeView === 'catalog' ? 'w-full' : 'w-0 group-hover:w-full'
              }`}></span>
            </button>
            <a 
              href="#how-it-works" 
              onClick={(e) => {
                if (activeView !== 'home') {
                  e.preventDefault();
                  onNavigateHome();
                  setTimeout(() => {
                    const el = document.getElementById('how-it-works');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }, 100);
                }
              }}
              className="hover:text-[#9c27b0] transition-all duration-300 flex items-center gap-1 relative py-1 group"
            >
              <span>راهنمای مراحل</span>
              <span className="absolute bottom-0 right-0 w-0 h-0.5 bg-[#9c27b0] transition-all duration-300 group-hover:w-full"></span>
            </a>
          </div>
        </div>

        {/* Left Side: Auth, Switcher, Alerts, Wallet */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          
          {/* Quick Mobile Catalog Button */}
          <button
            onClick={onNavigateCatalog}
            className={`flex md:hidden items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
              activeView === 'catalog'
                ? 'bg-[#9c27b0] text-white border-[#9c27b0] shadow-xs'
                : 'bg-purple-50 text-[#9c27b0] border-purple-200/80 hover:bg-purple-100'
            }`}
            title="مشاهده کاتالوگ همه خدمات"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {/* Icon-only on phones so the dashboard/logout buttons stay on screen */}
            <span className="hidden sm:inline">کاتالوگ خدمات</span>
          </button>
          
          {/* DEMO ROLE SWITCHER — removed for production. Access control is
              now enforced server-side per authenticated user. */}
          {/* WALLET BADGE / BUTTON (When user is logged in) */}
          {currentUser && (
            <button
              onClick={onNavigateDashboard}
              className="px-3 py-1.5 sm:py-2 bg-gradient-to-r from-amber-500/10 to-amber-500/20 hover:from-amber-500/20 hover:to-amber-500/30 border border-amber-300 text-amber-900 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs"
              title="مشاهده موجودی و شارژ کیف پول"
            >
              <div className="hidden sm:flex w-5 h-5 rounded-md bg-amber-500 text-white items-center justify-center shrink-0 shadow-xs">
                <Wallet className="w-3.5 h-3.5" />
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xs text-amber-800 hidden md:inline">کیف پول:</span>
                <span className="font-extrabold">{formatPrice(currentUser.walletBalance || 0)}</span>
              </div>
            </button>
          )}

          {/* Notification Box */}
          {currentUser && (
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                }}
                className="p-2 sm:p-2.5 bg-slate-50 hover:bg-purple-50 rounded-xl border border-slate-200/80 text-slate-600 hover:text-[#9c27b0] transition-colors relative cursor-pointer"
                title="اعلان‌ها"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white animate-pulse"></span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute left-0 mt-2 w-80 bg-white border border-purple-100 rounded-2xl shadow-2xl p-4 z-50 text-right text-xs space-y-3 animate-fade-in">
                  <div className="flex justify-between items-center pb-2 border-b border-purple-50">
                    <span className="font-black text-sm text-slate-800">صندوق اعلان‌ها و رویدادها</span>
                    <span className="text-xs text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md font-bold">{formatNumber(notifications.length)} پیام</span>
                  </div>
                  
                  <div className="max-h-72 overflow-y-auto space-y-2.5 divide-y divide-slate-50">
                    {notifications.length === 0 ? (
                      <p className="text-center text-slate-400 py-6 font-bold text-xs">پیام جدیدی وجود ندارد.</p>
                    ) : (
                      notifications.map((notif) => (
                        <div key={notif.id} className="pt-2 hover:bg-purple-50/50 p-2.5 rounded-xl border border-slate-100 text-xs space-y-1 transition-all">
                          <p className="font-black text-slate-800 text-xs">{notif.title}</p>
                          <p className="text-slate-600 leading-relaxed font-medium text-xs">{notif.description}</p>
                          <p className="text-xs text-slate-400 text-left font-mono">{notif.timestamp}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Auth Status & Nav actions */}
          {currentUser ? (
            <div className="flex items-center gap-2">
              {/* Go to Panel / Dashboard */}
              <button
                onClick={onNavigateDashboard}
                className="px-3.5 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-purple-900/15 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                {/* Full role label on wide screens, short label on phones where
                    the row would otherwise overflow. */}
                <span className="hidden sm:inline">
                  {currentUser.role === 'admin' 
                    ? 'پنل مدیریت' 
                    : currentUser.role === 'operator' 
                    ? 'پنل کارشناسی' 
                    : 'پنل کاربری'
                  }
                </span>
                <span className="sm:hidden">پنل</span>
              </button>

              {/* Profile Avatar Name info */}
              <div className="hidden lg:flex items-center gap-2.5 px-3 py-1.5 bg-purple-50/80 border border-purple-100 rounded-xl select-none">
                <div className="text-right flex flex-col">
                  <span className="text-xs font-black text-slate-800 leading-tight">{currentUser.firstName} {currentUser.lastName}</span>
                  <span className="text-[11px] text-[#9c27b0] font-bold">{getRoleText(currentUser.role)}</span>
                </div>
                <div className="w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center bg-purple-200/80 text-[#9c27b0] border border-purple-300">
                  {currentUser.firstName[0]}
                </div>
              </div>

              {/* Logout */}
              <button
                onClick={onLogout}
                className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl border border-rose-100 transition-colors cursor-pointer"
                title="خروج از کاربری"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl text-xs sm:text-sm font-black shadow-md shadow-purple-900/15 transition-all flex items-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>ورود / عضویت</span>
            </button>
          )}

        </div>

      </div>
    </nav>
  );
}
