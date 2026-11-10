import React, { Suspense, lazy } from 'react';
import { ShieldCheck, LogOut, ExternalLink, User as UserIcon, Loader2, ShieldAlert } from 'lucide-react';
import { User, Service, ServiceRequest, UserRole } from '../types.js';
import StaffLogin from './StaffLogin.js';

// Staff panels stay in the /admin bundle — they are never shipped to the
// public landing page.
const DashboardAdmin = lazy(() => import('./DashboardAdmin.js'));
const DashboardOperator = lazy(() => import('./DashboardOperator.js'));

interface StaffPortalProps {
  /** false while the stored session is still being validated on first paint */
  sessionChecked: boolean;
  currentUser: User | null;
  services: Service[];
  requests: ServiceRequest[];
  categories: string[];
  requestsLoading: boolean;
  requestsError: string | null;
  onRefreshRequests: () => Promise<void>;
  onLoginSuccess: (user: User) => void;
  onLogout: () => void;
  onOpenSite: () => void;
  onAddService: (payload: any) => Promise<void> | void;
  onEditService: (id: string, payload: any) => Promise<void> | void;
  onDeleteService: (id: string) => Promise<void> | void;
  onUpdateStatus: (requestId: string, payload: any) => Promise<void> | void;
  onSendMessage: (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => Promise<void> | void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'مدیر کل سامانه',
  operator: 'کارشناس پرونده',
  customer: 'متقاضی خدمت',
};

/**
 * The /admin shell: a separate application surface from the public site.
 * It has its own chrome (no public navbar, no marketing footer) and its own
 * sign-in door (StaffLogin). Customers can never render a dashboard here.
 */
export default function StaffPortal({
  sessionChecked,
  currentUser,
  services,
  requests,
  categories,
  requestsLoading,
  requestsError,
  onRefreshRequests,
  onLoginSuccess,
  onLogout,
  onOpenSite,
  onAddService,
  onEditService,
  onDeleteService,
  onUpdateStatus,
  onSendMessage,
}: StaffPortalProps) {
  const isStaff = !!currentUser && (currentUser.role === 'admin' || currentUser.role === 'operator');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col rtl-dir" dir="rtl">
      {/* Portal header — never rendered on the public site */}
      <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 border border-slate-700 flex items-center justify-center text-amber-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-white leading-none truncate">
                پنل مدیریت پیشخوان امیرانت
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium mt-1 truncate">
                دسترسی محدود به مدیر کل و کارشناسان مجاز
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenSite}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-slate-300 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:text-white transition-all cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>مشاهده سایت عمومی</span>
            </button>

            {isStaff && currentUser && (
              <>
                <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/25 flex items-center justify-center text-xs font-black">
                    {currentUser.firstName?.[0] || <UserIcon className="w-3.5 h-3.5" />}
                  </div>
                  <div className="text-right flex flex-col">
                    <span className="text-[11px] font-black text-white leading-tight">
                      {currentUser.firstName} {currentUser.lastName}
                    </span>
                    <span className="text-[10px] text-amber-400 font-bold">{ROLE_LABELS[currentUser.role]}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  title="خروج از پنل مدیریت"
                  className="p-2 rounded-xl bg-rose-950/50 border border-rose-900/60 text-rose-300 hover:bg-rose-900/50 hover:text-rose-100 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-grow bg-slate-100 text-slate-900">
        {!sessionChecked ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-[#9c27b0]" />
            <span className="text-xs font-bold">در حال بررسی نشست مدیریتی...</span>
          </div>
        ) : !currentUser ? (
          <StaffLogin
            onLoginSuccess={onLoginSuccess}
            onBackToSite={onOpenSite}
          />
        ) : !isStaff ? (
          /* A customer session reached /admin — this door is not for them. */
          <div className="min-h-[70vh] flex items-center justify-center px-4">
            <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-xl p-7 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center">
                <ShieldAlert className="w-7 h-7 text-rose-600" />
              </div>
              <h2 className="text-base font-black text-slate-900">دسترسی به پنل مدیریت مجاز نیست</h2>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                شما با حساب کاربری متقاضی خدمات وارد شده‌اید. این بخش فقط برای مدیر کل و کارشناسان
                پرونده فعال است. برای پیگیری درخواست‌های خود از کارتابل کاربری استفاده کنید.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black transition-colors cursor-pointer"
                >
                  خروج و ورود با حساب مدیریتی
                </button>
                <button
                  type="button"
                  onClick={onOpenSite}
                  className="px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black border border-slate-200 transition-colors cursor-pointer"
                >
                  بازگشت به سایت عمومی
                </button>
              </div>
            </div>
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="min-h-[50vh] flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-[#9c27b0]" />
              </div>
            }
          >
            {currentUser.role === 'operator' ? (
              <DashboardOperator
                requests={requests}
                services={services}
                currentUser={currentUser}
                onUpdateStatus={onUpdateStatus}
                onSendMessage={onSendMessage}
              />
            ) : (
              <DashboardAdmin
                services={services}
                requests={requests}
                categories={categories}
                currentUser={currentUser}
                requestsLoading={requestsLoading}
                requestsError={requestsError}
                onRefreshRequests={onRefreshRequests}
                onUpdateStatus={onUpdateStatus}
                onSendMessage={onSendMessage}
                onAddService={onAddService}
                onEditService={onEditService}
                onDeleteService={onDeleteService}
              />
            )}
          </Suspense>
        )}
      </main>

      <footer className="bg-slate-950 border-t border-slate-800 py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] text-slate-500">
          <span>© {new Intl.DateTimeFormat('fa-IR', { year: 'numeric' }).format(new Date())} پنل مدیریت پیشخوان امیرانت — دسترسی ثبت و پایش می‌شود.</span>
          <span className="font-mono">/admin · staff area</span>
        </div>
      </footer>
    </div>
  );
}
