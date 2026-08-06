import React, { useState } from 'react';
import { ShieldAlert, Bell, LogIn, UserCheck, LogOut, ChevronDown, User as UserIcon, Layers, UserPlus, LayoutDashboard, Sparkles } from 'lucide-react';
import { User, UserRole } from '../types.js';

interface NavbarProps {
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSwitchRole: (role: UserRole) => void;
  onNavigateHome: () => void;
  onNavigateDashboard: () => void;
  notifications: any[];
  onMarkNotificationsRead: () => void;
}

export default function Navbar({
  currentUser,
  onOpenAuth,
  onLogout,
  onSwitchRole,
  onNavigateHome,
  onNavigateDashboard,
  notifications,
  onMarkNotificationsRead
}: NavbarProps) {
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadNotifications = notifications.filter(n => !n.read);

  const getRoleBadge = (role: UserRole) => {
    switch (role) {
      case 'admin':
        return <span className="text-[10px] bg-purple-100 text-purple-900 border border-purple-200 font-extrabold px-2.5 py-1 rounded-full">مدیر کل</span>;
      case 'operator':
        return <span className="text-[10px] bg-purple-50 text-purple-700 border border-purple-200 font-extrabold px-2.5 py-1 rounded-full">کارشناس اپراتور</span>;
      default:
        return <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold px-2.5 py-1 rounded-full">متقاضی خدمت</span>;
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
    <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-purple-100/80 px-4 sm:px-6 lg:px-8 py-3.5 rtl-dir text-right shadow-sm shadow-purple-900/5">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        
        {/* Right Side: Logo & Main Actions */}
        <div className="flex items-center gap-6 sm:gap-10">
          <div
            onClick={onNavigateHome}
            className="flex items-center gap-3 cursor-pointer group select-none"
          >
            <div className="relative">
              <div className="absolute -inset-1 rounded-xl bg-purple-600/30 blur-sm group-hover:bg-purple-600/50 transition-all duration-300"></div>
              <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-purple-700 via-[#9c27b0] to-purple-900 flex items-center justify-center text-white font-black text-lg shadow-md border border-purple-300/30 group-hover:scale-105 transition-transform duration-300">
                <span className="font-serif">آ</span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-black text-slate-900 tracking-tight leading-none">امیران</h1>
                <span className="inline-flex h-2 w-2 rounded-full bg-[#9c27b0] animate-pulse"></span>
              </div>
              <p className="text-[9px] font-bold text-slate-500 mt-1">سامانه ملی خدمات اداری و ثبتی</p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-600">
            <button 
              onClick={onNavigateHome} 
              className="hover:text-[#9c27b0] transition-all duration-300 cursor-pointer flex items-center gap-1 relative py-1 group"
            >
              <span>کاتالوگ خدمات</span>
              <span className="absolute bottom-0 right-0 w-0 h-0.5 bg-[#9c27b0] transition-all duration-300 group-hover:w-full"></span>
            </button>
            <a 
              href="#how-it-works" 
              className="hover:text-[#9c27b0] transition-all duration-300 flex items-center gap-1 relative py-1 group"
            >
              <span>راهنمای استفاده</span>
              <span className="absolute bottom-0 right-0 w-0 h-0.5 bg-[#9c27b0] transition-all duration-300 group-hover:w-full"></span>
            </a>
          </div>
        </div>

        {/* Left Side: Auth, Switcher, Alerts */}
        <div className="flex items-center gap-3">
          
          {/* DEMO ROLE SWITCHER */}
          <div className="relative">
            <button
              onClick={() => {
                setShowRoleDropdown(!showRoleDropdown);
                setShowNotifications(false);
              }}
              className="px-3.5 py-2 bg-purple-50/60 hover:bg-purple-100/80 text-purple-900 border border-purple-200/60 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-[#9c27b0]" />
              <span className="hidden sm:inline">شبیه‌ساز دسترسی</span>
              <ChevronDown className="w-3.5 h-3.5 text-purple-400" />
            </button>

            {showRoleDropdown && (
              <div className="absolute left-0 mt-2.5 w-52 bg-white border border-purple-100 rounded-2xl shadow-xl p-2.5 z-50 text-right text-xs space-y-1 animate-fade-in divide-y divide-purple-50">
                <div className="pb-1.5 px-2">
                  <p className="text-[9px] font-bold text-slate-400">تغییر فوری دسترسی نمایشی:</p>
                </div>
                <div className="pt-1.5 space-y-1">
                  <button
                    onClick={() => { onSwitchRole('customer'); setShowRoleDropdown(false); }}
                    className="w-full text-right px-3 py-2 hover:bg-purple-50 text-slate-700 hover:text-[#9c27b0] font-bold rounded-xl transition-all cursor-pointer flex items-center justify-between"
                  >
                    <span>پنل کاربری (مشتری)</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  </button>
                  <button
                    onClick={() => { onSwitchRole('operator'); setShowRoleDropdown(false); }}
                    className="w-full text-right px-3 py-2 hover:bg-purple-50 text-slate-700 hover:text-[#9c27b0] font-bold rounded-xl transition-all cursor-pointer flex items-center justify-between"
                  >
                    <span>پنل کارشناسی (اپراتور)</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#9c27b0]"></span>
                  </button>
                  <button
                    onClick={() => { onSwitchRole('admin'); setShowRoleDropdown(false); }}
                    className="w-full text-right px-3 py-2 hover:bg-purple-50 text-slate-700 hover:text-[#9c27b0] font-bold rounded-xl transition-all cursor-pointer flex items-center justify-between"
                  >
                    <span>پنل مدیریت (ادمین کل)</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-purple-900"></span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Notification Box */}
          {currentUser && (
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  setShowRoleDropdown(false);
                  if (!showNotifications) onMarkNotificationsRead();
                }}
                className="p-2.5 bg-slate-50 hover:bg-purple-50 rounded-xl border border-slate-200/60 text-slate-600 hover:text-[#9c27b0] transition-colors relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-4 ring-rose-500/20 animate-pulse"></span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute left-0 mt-2.5 w-72 bg-white border border-purple-100 rounded-2xl shadow-xl p-3.5 z-50 text-right text-xs space-y-2 animate-fade-in">
                  <div className="flex justify-between items-center pb-2 border-b border-purple-50">
                    <span className="font-bold text-slate-800">صندوق اعلان‌ها</span>
                    <span className="text-[10px] text-slate-400 font-bold">{notifications.length} پیام</span>
                  </div>
                  
                  <div className="max-h-60 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-center text-slate-400 py-6 font-bold">پیام جدیدی وجود ندارد.</p>
                    ) : (
                      notifications.map((notif) => (
                        <div key={notif.id} className="p-2.5 hover:bg-purple-50/50 rounded-xl border border-slate-100 text-[11px] space-y-0.5">
                          <p className="font-bold text-slate-800">{notif.title}</p>
                          <p className="text-slate-500 leading-normal font-semibold">{notif.description}</p>
                          <p className="text-[9px] text-slate-400 text-left font-mono">{notif.timestamp}</p>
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
            <div className="flex items-center gap-3">
              {/* Go to Panel / Dashboard */}
              <button
                onClick={onNavigateDashboard}
                className="px-4 py-2.5 bg-gradient-to-r from-purple-700 via-[#9c27b0] to-purple-800 hover:from-purple-800 hover:to-purple-900 text-white rounded-xl text-xs font-black shadow-md shadow-purple-900/20 hover:shadow-purple-900/30 transition-all flex items-center gap-2 cursor-pointer border border-purple-400/20"
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>
                  {currentUser.role === 'admin' 
                    ? 'پنل مدیریت' 
                    : currentUser.role === 'operator' 
                    ? 'پنل کارشناسی' 
                    : 'ورود به پنل کاربری'
                  }
                </span>
              </button>

              {/* Profile Avatar Name info */}
              <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 bg-purple-50/50 border border-purple-100 rounded-2xl select-none">
                <div className="text-right flex flex-col">
                  <span className="text-xs font-black text-slate-800">{currentUser.firstName} {currentUser.lastName}</span>
                  <span className="text-[9px] text-[#9c27b0] mt-0.5 font-bold">{getRoleText(currentUser.role)}</span>
                </div>
                <div className="w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center bg-purple-100 text-[#9c27b0] border border-purple-200">
                  {currentUser.firstName[0]}
                </div>
              </div>

              {/* Logout */}
              <button
                onClick={onLogout}
                className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl border border-rose-100 transition-colors cursor-pointer"
                title="خروج از کاربری"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="px-4 py-2.5 bg-gradient-to-r from-purple-700 via-[#9c27b0] to-purple-800 hover:from-purple-800 hover:to-purple-900 text-white rounded-xl text-xs font-black shadow-md shadow-purple-900/20 hover:shadow-purple-900/30 transition-all flex items-center gap-2 cursor-pointer border border-purple-400/20"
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
