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
    <div className="staff-app min-h-screen flex flex-col rtl-dir" dir="rtl">
      <header className="staff-header"><div className="staff-header-inner">
        <a href="/" className="brand" aria-label="امیرانت، پیشخوان عمومی"><img src="/logo.svg" alt="" width="36" height="36" /><span><b>امیرانت<span className="brand-dot">.</span></b><small>فضای کاری کارکنان</small></span></a>
        <span className="staff-workspace-label"><ShieldCheck size={17} aria-hidden="true" />مدیریت خدمات و پرونده‌ها</span>
        <div className="staff-header-actions">{isStaff && currentUser && <span className="staff-user"><span className="account-avatar">{currentUser.firstName?.[0] || <UserIcon size={17} />}</span><span><b>{currentUser.firstName} {currentUser.lastName}</b><small>{ROLE_LABELS[currentUser.role]}</small></span></span>}<button onClick={onOpenSite} className="secondary-button"><ExternalLink size={16} aria-hidden="true" /><span>پیشخوان عمومی</span></button>{isStaff && <button className="icon-button" aria-label="خروج از حساب کارکنان" onClick={onLogout}><LogOut size={18} /></button>}</div>
      </div></header>

      <main id="main-content" tabIndex={-1} className="staff-main flex-grow">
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

      <footer className="staff-footer"><span>امیرانت · فضای کاری مدیریت و کارشناسان</span><span>دسترسی بر اساس نقش کاربری</span></footer>

    </div>
  );
}
