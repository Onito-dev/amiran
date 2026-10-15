import React, { useState, useEffect, Suspense, lazy } from 'react';
import Navbar from './components/Navbar.js';
import Hero from './components/Hero.js';
import ServiceCatalog from './components/ServiceCatalog.js';
import ServiceCatalogPage from './components/ServiceCatalogPage.js';
import ServiceDetail from './components/ServiceDetail.js';
import AuthModal from './components/AuthModal.js';
import StaffPortal from './components/StaffPortal.js';

// Heavy, role-gated views are code-split so the landing page stays light.
// The staff panels are NOT imported here any more: they belong to the separate
// /admin bundle and are lazily loaded by StaffPortal.
const RequestWizard = lazy(() => import('./components/RequestWizard.js'));
const DashboardUser = lazy(() => import('./components/DashboardUser.js'));
import { User, Service, ServiceRequest, Notification, PublicTracking } from './types.js';
import { getJalaliDate, formatNumber, formatPrice } from './utils/jalali.js';
import { apiFetch, getToken, setToken } from './utils/api.js';
import {
  ShieldCheck, HelpCircle, ChevronDown, Award, Users, Star, Info, MessageSquare,
  Clock, CheckCircle2, FileText, UploadCloud, CreditCard, ArrowLeft, ArrowRight,
  Lock, Sparkles, Building2, PhoneCall, Check, ExternalLink, Shield, FileCheck,
  Search, CheckCircle, AlertCircle
} from 'lucide-react';

// Human-readable labels for the public tracking status pill
const TRACKING_STATUS_LABELS: Record<string, string> = {
  pending: 'ثبت‌شده — در انتظار بررسی',
  waiting_for_documents: 'نیازمند اصلاح یا تکمیل مدارک',
  under_review: 'در حال بررسی کارشناسی',
  in_progress: 'در حال انجام امور اداری',
  completed: 'تکمیل‌شده و تحویل اسناد',
  rejected: 'رد‌شده',
  cancelled: 'لغو‌شده',
};

function trackingStatusClasses(status: string): string {
  if (status === 'completed') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'rejected' || status === 'cancelled') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (status === 'waiting_for_documents') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-purple-100 text-purple-900 border-purple-200';
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);

  // Navigation & selection
  const [activeView, setActiveView] = useState<'home' | 'catalog' | 'service-detail' | 'request-wizard' | 'dashboard'>('home');
  const [previousView, setPreviousView] = useState<'home' | 'catalog'>('home');
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals & UI States
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [faqOpen, setFaqOpen] = useState<Record<number, boolean>>({ 0: true });

  // Portal split: /admin is a separate application surface with its own sign-in.
  const [isStaffPortal, setIsStaffPortal] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );
  // false until the stored session has been validated (prevents a login flash)
  const [sessionChecked, setSessionChecked] = useState(false);

  // Home Quick Tracking State
  const [homeTrackingCode, setHomeTrackingCode] = useState('');
  const [homeTrackingResult, setHomeTrackingResult] = useState<PublicTracking | null>(null);
  const [homeTrackingSearched, setHomeTrackingSearched] = useState(false);
  const [homeTrackingLoading, setHomeTrackingLoading] = useState(false);
  const [homeTrackingError, setHomeTrackingError] = useState<string | null>(null);

  // Public case tracking — works for guests too, via the public /api/v1/track
  // endpoint (the advertised «استعلام بدون نیاز به ورود» flow).
  const handleHomeTrackingSearch = async (codeToSearch?: string) => {
    const code = (codeToSearch || homeTrackingCode).trim();
    if (!code) return;

    setHomeTrackingSearched(true);
    setHomeTrackingError(null);
    setHomeTrackingLoading(true);

    try {
      const res = await apiFetch(`/api/v1/track/${encodeURIComponent(code)}`, { auth: false });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setHomeTrackingResult(null);
        setHomeTrackingError(res.status === 404 ? null : (data.error || 'خطا در استعلام وضعیت پرونده'));
        return;
      }
      setHomeTrackingResult(data.tracking || null);
    } catch {
      setHomeTrackingResult(null);
      setHomeTrackingError('عدم برقراری ارتباط با سرور. لطفاً مجدداً تلاش کنید.');
    } finally {
      setHomeTrackingLoading(false);
    }
  };

  // Browser and Mobile back button support via popstate
  useEffect(() => {
    if (!window.history.state) {
      window.history.replaceState({ view: 'home', serviceId: null }, '', window.location.pathname);
    }

    const handlePopState = (event: PopStateEvent) => {
      // Keep the /admin vs public split in sync with the browser history
      setIsStaffPortal(window.location.pathname.startsWith('/admin'));
      if (event.state && event.state.view) {
        setActiveView(event.state.view);
        if (event.state.serviceId) {
          const s = services.find((serv) => serv.id === event.state.serviceId);
          setSelectedService(s || null);
        } else {
          setSelectedService(null);
        }
      } else {
        setActiveView('home');
        setSelectedService(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [services]);

  const navigateTo = (view: 'home' | 'catalog' | 'service-detail' | 'request-wizard' | 'dashboard', service: Service | null = null) => {
    if (view === 'service-detail') {
      if (activeView === 'catalog' || activeView === 'home') {
        setPreviousView(activeView);
      }
    }
    setActiveView(view);
    setSelectedService(service);
    window.history.pushState({ view, serviceId: service?.id || null }, '', window.location.pathname);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Staff always land in the dedicated portal; customers use the SPA dashboard.
  const isStaffUser = (user: User | null): boolean =>
    !!user && (user.role === 'admin' || user.role === 'operator');

  const goToDashboard = (user: User | null = currentUser) => {
    if (isStaffUser(user)) {
      window.location.href = '/admin';
      return;
    }
    navigateTo('dashboard');
  };

  const openStaffPortal = () => {
    window.location.href = '/admin';
  };

  const openPublicSite = () => {
    window.history.pushState({ view: 'home', serviceId: null }, '', '/');
    setIsStaffPortal(false);
    setActiveView('home');
    window.scrollTo({ top: 0 });
  };

  // Fetch initial services & requests on load
  const fetchData = async () => {
    try {
      const servResponse = await apiFetch('/api/v1/services', { auth: false });
      const servData = await servResponse.json();
      if (servResponse.ok) {
        setServices(servData.services);
        setCategories(servData.categories);
      }

      // Requests are user-scoped now; only fetched with a valid session
      if (getToken()) {
        const reqResponse = await apiFetch('/api/v1/requests');
        const reqData = await reqResponse.json();
        if (reqResponse.ok) {
          setRequests(reqData.requests);
        }
      }
    } catch (err) {
      console.error("Error fetching data from API", err);
    }
  };

  // Load public catalog data once on mount — guests must see services too
  useEffect(() => {
    fetchData();
  }, []);

  // Restore session on page load (persists login across refreshes)
  useEffect(() => {
    const restoreSession = async () => {
      if (!getToken()) return;
      try {
        const res = await apiFetch('/api/v1/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setCurrentUser(data.user);
          }
        } else {
          setToken(null);
        }
      } catch {
        setToken(null);
      } finally {
        setSessionChecked(true);
      }
    };
    restoreSession().finally(() => setSessionChecked(true));
  }, []);

  // Load real notifications from the server for the logged-in user
  const fetchNotifications = async () => {
    if (!currentUser?.id) return;
    try {
      const res = await apiFetch(`/api/v1/notifications/${currentUser.id}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.notifications)) {
          // Server rows use `timestamp`/`read`; normalize to the UI shape
          setNotifications(data.notifications.map((n: any) => ({
            id: n.id,
            title: n.title,
            description: n.description,
            timestamp: n.timestamp,
            read: n.read,
          })));
        }
      }
    } catch {
      // notification fetch failures are non-fatal
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [currentUser?.id]);

  // Sync / refresh requests periodically or on specific actions
  const refreshRequests = async () => {
    try {
      const res = await apiFetch('/api/v1/requests');
      const data = await res.json();
      if (res.ok) {
        setRequests(data.requests);
      }
      fetchNotifications();
      // Also refresh current user profile to keep wallet updated
      if (currentUser?.id) {
        try {
          const uRes = await apiFetch(`/api/v1/users/${currentUser.id}`);
          if (uRes.ok) {
            const uData = await uRes.json();
            if (uData.user) {
              setCurrentUser((prev) => prev ? { ...prev, ...uData.user } : uData.user);
            }
          }
        } catch (e) {
          // ignore user refresh error
        }
      }
    } catch (err) {
      console.error("Error refreshing requests", err);
    }
  };

  // NOTE: The demo role simulator (login as preset customer/operator/admin
  // accounts) was removed for production. Roles are server-side data now;
  // the UI renders the panel matching the authenticated user's role.

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    if (isStaffUser(user)) {
      // Staff keep their own surface: never render a staff dashboard inside the public shell.
      if (!isStaffPortal) {
        window.location.href = '/admin';
        return;
      }
      setSessionChecked(true);
      navigateTo('home');
    } else if (isStaffPortal) {
      // A customer somehow authenticated in the portal — send them back to the site.
      openPublicSite();
    } else {
      navigateTo('home');
    }

    setNotifications([
      {
        id: 'n-welcome',
        title: "ورود موفقیت‌آمیز",
        description: `خوش آمدید جناب ${user.firstName} ${user.lastName}. کارتابل شما آماده به کار است.`,
        timestamp: new Date().toLocaleTimeString("fa-IR"),
        read: false
      }
    ]);
  };

  const handleLogout = () => {
    // Revoke the server-side session, then clear local state
    apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => { });
    setToken(null);
    setCurrentUser(null);
    setRequests([]);
    if (!isStaffPortal) navigateTo('home');
    setNotifications([]);
  };

  const handleSelectService = (service: Service) => {
    navigateTo('service-detail', service);
  };

  const handleStartRequestWizard = () => {
    if (!currentUser) {
      setShowAuthModal(true);
    } else {
      navigateTo('request-wizard', selectedService);
    }
  };

  const handleSendMessage = async (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => {
    if (!currentUser) return;
    try {
      const response = await apiFetch(`/api/v1/requests/${requestId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          senderName: `${currentUser.firstName} ${currentUser.lastName}`,
          senderRole: currentUser.role,
          content,
          attachmentName,
          attachmentUrl
        })
      });

      if (response.ok) {
        await refreshRequests();
      }
    } catch (err) {
      console.error("Error sending message", err);
    }
  };

  const handleUpdateStatus = async (requestId: string, payload: any) => {
    try {
      const response = await apiFetch(`/api/v1/requests/${requestId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (response.ok) {
        await refreshRequests();
        setNotifications((prev) => [
          {
            id: `n-status-${Date.now()}`,
            title: "تغییر وضعیت پرونده",
            description: "اقدامات کارشناسی با موفقیت بر روی پرونده اعمال شد.",
            timestamp: new Date().toLocaleTimeString("fa-IR"),
            read: false
          },
          ...prev
        ]);
      }
    } catch (err) {
      console.error("Error updating status", err);
    }
  };

  // Admin actions
  const handleAddService = async (servicePayload: any) => {
    try {
      const response = await apiFetch('/api/v1/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(servicePayload)
      });
      if (response.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error("Error adding service", err);
    }
  };

  const handleEditService = async (id: string, servicePayload: any) => {
    try {
      const response = await apiFetch(`/api/v1/services/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(servicePayload)
      });
      if (response.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error("Error editing service", err);
    }
  };

  const handleDeleteService = async (id: string) => {
    try {
      const response = await apiFetch(`/api/v1/services/${id}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        await fetchData();
      }
    } catch (err) {
      console.error("Error deleting service", err);
    }
  };

  // Toggle FAQ accordion
  const toggleFaq = (idx: number) => {
    setFaqOpen(prev => ({ ...prev, [idx]: !prev[idx] }));
  };

  // ----------------------------------------------------------------
  // /admin — the staff surface. It never renders public chrome, public
  // marketing content, or a customer dashboard.
  // ----------------------------------------------------------------
  if (isStaffPortal) {
    return (
      <Suspense fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center">
          <div className="w-10 h-10 border-4 border-slate-700 border-t-amber-400 rounded-full animate-spin"></div>
        </div>
      }>
        <StaffPortal
          sessionChecked={sessionChecked}
          currentUser={currentUser}
          services={services}
          requests={requests}
          categories={categories}
          onLoginSuccess={handleLoginSuccess}
          onLogout={handleLogout}
          onOpenSite={openPublicSite}
          onAddService={handleAddService}
          onEditService={handleEditService}
          onDeleteService={handleDeleteService}
          onUpdateStatus={handleUpdateStatus}
          onSendMessage={handleSendMessage}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#fafafa] text-gray-900 font-sans flex flex-col justify-between w-full max-w-full overflow-x-hidden">

      {/* 1. Header Navigation */}
      <Navbar
        currentUser={currentUser}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
        onNavigateHome={() => navigateTo('home')}
        onNavigateDashboard={() => goToDashboard()}
        onNavigateCatalog={() => navigateTo('catalog')}
        activeView={activeView}
        notifications={notifications}
        onMarkNotificationsRead={() => setNotifications(prev => prev.map(n => ({ ...n, read: true })))}
      />

      {/* Staff notice: management tooling lives behind /admin, not here */}
      {isStaffUser(currentUser) && (
        <div className="bg-slate-900 border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 rtl-dir text-right">
            <p className="text-[11px] font-bold text-slate-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                شما با حساب {currentUser?.role === 'admin' ? 'مدیر کل سامانه' : 'کارشناس پرونده'} وارد شده‌اید —
                این صفحه سایت عمومی است.
              </span>
            </p>
            <button
              type="button"
              onClick={openStaffPortal}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition-colors cursor-pointer shrink-0"
            >
              ورود به پنل مدیریت
            </button>
          </div>
        </div>
      )}

      {/* 2. Main Body Content Switcher */}
      <main className="flex-grow">
        <Suspense fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-purple-200 border-t-[#9c27b0] rounded-full animate-spin"></div>
          </div>
        }>

          {activeView === 'home' && (
            <div className="space-y-4">
              <Hero
                services={services}
                onSearch={(term) => {
                  setSearchTerm(term);
                  navigateTo('catalog');
                }}
                onExplore={() => {
                  navigateTo('catalog');
                }}
                onSelectService={handleSelectService}
              />

              <ServiceCatalog
                services={services}
                categories={categories}
                onSelectService={handleSelectService}
                searchTerm={searchTerm}
              />

              {/* Quick Tracking Section */}
              <section className="bg-gradient-to-b from-slate-50 via-purple-50/20 to-white py-14 md:py-20 border-t border-b border-purple-100/70 rtl-dir text-right" id="quick-tracking">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                  <div className="text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100 text-purple-900 text-xs font-black border border-purple-200">
                      <Clock className="w-3.5 h-3.5 text-[#9c27b0]" />
                      <span>استعلام برخط بدون نیاز به ورود به سیستم</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      سامانه استعلام و پیگیری مستقیم پرونده
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto font-medium leading-relaxed">
                      کد پیگیری پرونده خود را وارد کنید تا آخرین وضعیت اقدام، تاییدیه ارگان مربوطه و یادداشت کارشناس ارشد را بدون نیاز به ورود مشاهده نمایید.
                    </p>
                  </div>

                  {/* Tracker Search Form */}
                  <div className="bg-white p-5 sm:p-7 rounded-3xl border border-purple-100/90 shadow-xl shadow-purple-900/5 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-purple-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={homeTrackingCode}
                          onChange={(e) => setHomeTrackingCode(e.target.value)}
                          placeholder={"کد پیگیری پرونده را وارد کنید (مثال: \u2066AM-10290538\u2069)"}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white rounded-2xl pr-10 pl-4 py-3 text-xs sm:text-sm font-bold text-slate-800 outline-none transition-all font-mono"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleHomeTrackingSearch()}
                        disabled={homeTrackingLoading}
                        className="bg-[#9c27b0] hover:bg-purple-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-black text-xs sm:text-sm px-6 py-3 rounded-2xl transition-all shadow-md shadow-purple-900/15 flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                      >
                        <Search className="w-4 h-4" />
                        <span>{homeTrackingLoading ? 'در حال استعلام…' : 'استعلام وضعیت پرونده'}</span>
                      </button>
                    </div>

                    <p className="text-[11px] font-bold text-slate-500 pt-0.5">
                      کد رهگیری اختصاصی پس از ثبت پرونده از طریق پیامک برای شماره همراه متقاضی ارسال می‌شود.
                    </p>

                    {/* Tracking Result View */}
                    {homeTrackingSearched && (
                      <div className="pt-5 border-t border-slate-100">
                        {homeTrackingLoading ? (
                          <div className="text-center py-8 space-y-3">
                            <div className="w-8 h-8 border-4 border-purple-100 border-t-[#9c27b0] rounded-full animate-spin mx-auto"></div>
                            <p className="text-xs font-bold text-slate-600">در حال استعلام وضعیت پرونده از سامانه…</p>
                          </div>
                        ) : homeTrackingError ? (
                          <div className="text-center py-8 text-slate-500 space-y-2 bg-rose-50/60 rounded-2xl border border-rose-200/80">
                            <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
                            <p className="text-xs font-black text-slate-800">{homeTrackingError}</p>
                            <button
                              type="button"
                              onClick={() => handleHomeTrackingSearch()}
                              className="text-[11px] font-black text-[#9c27b0] hover:text-purple-800 underline cursor-pointer"
                            >
                              تلاش مجدد
                            </button>
                          </div>
                        ) : homeTrackingResult ? (
                          <div className="bg-gradient-to-br from-purple-50/40 via-white to-slate-50 rounded-2xl p-5 sm:p-6 border border-purple-200/80 space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-purple-100">
                              <div>
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <span className="text-xs font-mono font-black text-purple-700 bg-purple-100 px-3 py-1 rounded-lg border border-purple-200">
                                    {homeTrackingResult.trackingCode}
                                  </span>
                                  <span className="text-sm font-black text-slate-900">{homeTrackingResult.serviceTitle}</span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium mt-1.5">
                                  متقاضی: <strong className="text-slate-700">{homeTrackingResult.customerName}</strong> | تاریخ ثبت: {homeTrackingResult.submittedAt}
                                </p>
                              </div>
                              <span className={`self-start sm:self-auto px-3.5 py-1.5 rounded-full text-xs font-black border ${trackingStatusClasses(homeTrackingResult.status)}`}>
                                {TRACKING_STATUS_LABELS[homeTrackingResult.status] || 'در حال بررسی'}
                              </span>
                            </div>

                            {/* Timeline Progress */}
                            <div className="space-y-3">
                              <span className="text-xs font-black text-slate-800">مراحل و وضعیت پیشرفت پرونده:</span>
                              <div className="space-y-3 border-r-2 border-purple-200 pr-4 mr-2">
                                {homeTrackingResult.timeline?.map((t, idx) => (
                                  <div key={idx} className="relative text-xs">
                                    <span className={`absolute -right-[23px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white ring-2 ${t.done ? 'bg-emerald-500 ring-emerald-100' : 'bg-purple-600 ring-purple-100 animate-pulse'
                                      }`}></span>
                                    <div className="flex justify-between font-bold">
                                      <span className={t.done ? 'text-slate-800' : 'text-[#9c27b0] font-black'}>{t.phase}</span>
                                      <span className="text-[10px] text-slate-400 font-mono">{t.timestamp}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Notes if any */}
                            {homeTrackingResult.notes && (
                              <div className="bg-white p-4 rounded-xl border border-purple-100/90 text-xs space-y-1.5 shadow-2xs">
                                <span className="text-[11px] font-black text-purple-900 block">گزارش آخرین وضعیت از سوی کارشناس:</span>
                                <p className="text-slate-700 leading-relaxed font-medium">{homeTrackingResult.notes}</p>
                              </div>
                            )}

                            <div className="flex justify-end pt-2 border-t border-purple-100/60">
                              <button
                                type="button"
                                onClick={() => {
                                  if (currentUser) {
                                    goToDashboard();
                                  } else {
                                    setShowAuthModal(true);
                                  }
                                }}
                                className="text-xs font-black text-[#9c27b0] hover:text-purple-800 flex items-center gap-1.5 cursor-pointer"
                              >
                                <span>مشاهده پرونده کامل و چت با کارشناس در پنل کاربری</span>
                                <ArrowLeft className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-center py-8 text-slate-500 space-y-2 bg-slate-50 rounded-2xl border border-slate-200/80">
                            <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
                            <p className="text-xs font-black text-slate-800">پرونده‌ای با کد وارد شده یافت نشد</p>
                            <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                              لطفاً از صحت کد رهگیری اطمینان حاصل نمایید یا با کارشناسان پشتیبانی تماس حاصل فرمایید.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                  </div>
                </div>
              </section>

              {/* How It Works Section (Connected 4-Step Process) */}
              <section className="bg-white py-16 md:py-20 border-b border-slate-200/80 rtl-dir text-right" id="how-it-works">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
                  <div className="text-center space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-[#9c27b0] text-xs font-black border border-purple-100">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>ساده، شفاف و قانونی</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      فرآیند ۴ مرحله‌ای دریافت خدمات در امیرانت
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto font-medium">
                      تنها با طی ۴ گام کوتاه، درخواست شما ثبت شده و مراحل آن توسط کارشناس معین پرونده پیگیری می‌شود.
                    </p>
                  </div>

                  <div className="relative">
                    {/* Desktop connecting track line */}
                    <div className="hidden lg:block absolute top-1/2 right-12 left-12 h-0.5 bg-gradient-to-l from-purple-200 via-purple-300 to-purple-200 -translate-y-6 z-0"></div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative z-10">
                      {[
                        {
                          step: "۱",
                          icon: FileText,
                          title: "انتخاب خدمت و تکمیل فرم",
                          desc: "خدمت اداری یا ثبتی مورد نظر را انتخاب کرده و اطلاعات فرم هوشمند را تکمیل کنید."
                        },
                        {
                          step: "۲",
                          icon: UploadCloud,
                          title: "بارگذاری امن مدارک هویتی",
                          desc: "تصویر مدارک مشخص‌شده (کارت ملی، شناسنامه یا اسناد ثبتی) را با تلفن همراه یا اسکن بارگذاری فرمایید."
                        },
                        {
                          step: "۳",
                          icon: CreditCard,
                          title: "پرداخت قانونی تعرفه مصوب",
                          desc: "هزینه قانونی و کارمزد را با درگاه رسمی بانکی شاپرک پرداخت نمایید (بدون هیچ هزینه پنهان)."
                        },
                        {
                          step: "۴",
                          icon: CheckCircle2,
                          title: "پیگیری لحظه‌ای و تحویل اسناد",
                          desc: "مراحل اداری را با کد رهگیری رصد کرده و خروجی رسمی کار را از کارتابل تحویل بگیرید."
                        }
                      ].map((item, idx) => (
                        <div
                          key={idx}
                          className="bg-white p-6 rounded-3xl border border-slate-200/90 hover:border-purple-300 hover:shadow-xl hover:shadow-purple-900/5 space-y-4 transition-all duration-300 flex flex-col justify-between"
                        >
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <div className="w-12 h-12 rounded-2xl bg-purple-50 text-[#9c27b0] border border-purple-100 flex items-center justify-center shadow-2xs">
                                <item.icon className="w-6 h-6" />
                              </div>
                              <span className="w-8 h-8 rounded-full bg-gradient-to-r from-purple-800 to-[#9c27b0] text-white text-xs font-black flex items-center justify-center font-mono shadow-sm">
                                {item.step}
                              </span>
                            </div>
                            <h3 className="text-sm font-black text-slate-900">{item.title}</h3>
                            <p className="text-xs text-slate-600 leading-relaxed font-medium">{item.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Consolidated Value & Security Pillars Section (Merged, Rich & Non-Repetitive) */}
              <section className="py-16 md:py-20 bg-slate-50/70 border-b border-slate-200/80 rtl-dir text-right" id="trust-pillars">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                  <div className="text-center space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-[#9c27b0] text-xs font-black border border-purple-100">
                      <Award className="w-3.5 h-3.5" />
                      <span>استانداردهای اعتماد و کیفیت</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      چرا امور اداری و ثبتی خود را به پیشخوان امیرانت می‌سپارید؟
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto font-medium">
                      تعهد ما بر پایه قانونمندی، شفافیت کامل تعرفه‌ها و پاسخگویی بی‌واسطه کارشناسان متخصص بنا شده است.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {[
                      {
                        icon: Award,
                        title: "کارشناس معین و پیگیری حقوقی اختصاصی",
                        desc: "برای هر پرونده یک کارشناس متخصص همان حوزه تعیین می‌شود که تا مرحله صدور خروجی نهایی، امور را مستقیماً پیگیری می‌کند.",
                        badge: "پاسخگویی مستقیم",
                        color: "text-purple-600 bg-purple-50 border-purple-100"
                      },
                      {
                        icon: Sparkles,
                        title: "شفافیت قطعی تعرفه مصوب و زمان",
                        desc: "تمامی هزینه‌ها پیش از ثبت دقیقاً اعلام شده و هیچ وجه پنهان یا کارمزد غیرقانونی به مبالغ اضافه نخواهد شد.",
                        badge: "بدون هزینه پنهان",
                        color: "text-amber-600 bg-amber-50 border-amber-100"
                      },
                      {
                        icon: Building2,
                        title: "فرآیند تمام‌الکترونیک بدون مراجعه حضوری",
                        desc: "ثبت اطلاعات، تایید مدارک و پیگیری بدون نیاز به مرخصی، ترافیک و ایستادن در صف‌های سازمان‌های اداری صورت می‌پذیرد.",
                        badge: "صرفه‌جویی در وقت",
                        color: "text-blue-600 bg-blue-50 border-blue-100"
                      },
                      {
                        icon: Lock,
                        title: "حریم خصوصی و کنترل دسترسی به اسناد",
                        desc: "انتقال مدارک روی بستر امن HTTPS انجام می‌شود و مشاهدهٔ هر سند فقط برای شما و کارشناس همان پرونده مجاز است.",
                        badge: "امنیت داده‌ها",
                        color: "text-emerald-600 bg-emerald-50 border-emerald-100"
                      },
                      {
                        icon: MessageSquare,
                        title: "اطلاع‌رسانی لحظه‌ای پیامکی و چت کارتابل",
                        desc: "در هر مرحله از پیشرفت پرونده، پیامک اطلاع‌رسانی دریافت می‌کنید و امکان گفتگو و تبادل نظر با کارشناس در کارتابل فراهم است.",
                        badge: "پیامک گام‌به‌گام",
                        color: "text-rose-600 bg-rose-50 border-rose-100"
                      },
                      {
                        icon: ShieldCheck,
                        title: "درگاه رسمی شاپرک و تضمین بازگشت وجه",
                        desc: "کلیه تراکنش‌ها از بستر بانکی شاپرک انجام شده و در صورت عدم پذیرش قانونی در مراحل اولیه، وجه طبق قوانین مسترد می‌گردد.",
                        badge: "تضمین مالی",
                        color: "text-indigo-600 bg-indigo-50 border-indigo-100"
                      }
                    ].map((feat, idx) => (
                      <div
                        key={idx}
                        className="bg-white p-6 rounded-3xl border border-slate-200/90 hover:border-purple-300 hover:shadow-lg space-y-3.5 transition-all duration-300 flex flex-col justify-between"
                      >
                        <div className="space-y-3.5">
                          <div className="flex justify-between items-center">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${feat.color}`}>
                              <feat.icon className="w-6 h-6" />
                            </div>
                            <span className="text-[11px] font-black text-slate-500 bg-slate-50 px-2.5 py-1 rounded-full border border-slate-100">
                              {feat.badge}
                            </span>
                          </div>
                          <h3 className="text-sm font-black text-slate-900 leading-snug">{feat.title}</h3>
                          <p className="text-xs text-slate-600 leading-relaxed font-medium">{feat.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* General FAQ accordion section */}
              <section className="py-16 md:py-20 bg-white rtl-dir text-right" id="faq">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                  <div className="text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-[#9c27b0] text-xs font-black border border-purple-100">
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>راهنمای جامع</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                      پاسخ به سوالات متداول متقاضیان
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 font-medium">
                      پاسخ شفاف به پرتکرارترین پرسش‌ها درباره مدارک، زمان تحویل و رهگیری پرونده در پیشخوان امیرانت.
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    {[
                      {
                        q: "پیشخوان امیرانت چه وظایفی را بر عهده دارد؟",
                        a: "امیرانت به عنوان کارگزار رسمی خدمات الکترونیکی، وظیفه بررسی انطباق مدارک، ثبت اولیه در سامانه‌های مربوطه، پرداخت حقوق دولتی و پیگیری اداری تا حصول نتیجه نهایی را بر عهده دارد. تصمیم نهایی قانونی با ارگان‌های دولتی و ثبتی است و کارشناس امیرانت فرآیند را تسهیل و تسریع می‌نماید."
                      },
                      {
                        q: "ثبت درخواست در سامانه چقدر زمان می‌برد؟",
                        a: "تکمیل فرم آنلاین و آپلود تصاویر مدارک هویتی برای اکثر خدمات کمتر از ۵ تا ۱۰ دقیقه طول می‌کشد. پس از ثبت، کد پیگیری بلافاصله برای شما صادر و پیامک می‌شود."
                      },
                      {
                        q: "در صورت نقص یا ناخوانا بودن مدارک چه اقدامی صورت می‌گیرد؟",
                        a: "کارشناس پرونده مورد نقص را مستقیماً در کارتابل مشخص می‌کند و از طریق پیامک به شما اطلاع می‌دهد. می‌توانید بدون پرداخت هرگونه وجه اضافی، تصویر اصلاح‌شده را بارگذاری فرمایید تا پرونده فوراً به جریان بیفتد."
                      },
                      {
                        q: "در چه مواردی وجه پرداختی مسترد می‌گردد؟",
                        a: "چنانچه پیش از آغاز اقدامات رسمی اداری درخواست لغو گردد یا به دلایل سیستمی امکان ارائه خدمت وجود نداشته باشد، وجه پرداختی طبق قوانین کارگزاری به کیف پول کاربر در سامانه بازگردانده می‌شود."
                      }
                    ].map((faq, idx) => (
                      <div key={idx} className="bg-slate-50/70 border border-slate-200/90 rounded-2xl overflow-hidden transition-all hover:border-purple-200">
                        <button
                          type="button"
                          onClick={() => toggleFaq(idx)}
                          className="w-full flex justify-between items-center px-6 py-4.5 font-black text-slate-800 text-xs sm:text-sm hover:bg-purple-50/50 transition-colors text-right cursor-pointer"
                        >
                          <span>{faq.q}</span>
                          <ChevronDown className={`w-4 h-4 text-purple-600 transition-transform shrink-0 mr-2 ${faqOpen[idx] ? 'rotate-180' : ''}`} />
                        </button>
                        {faqOpen[idx] && (
                          <div className="px-6 pb-5 pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-200/60 font-medium">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Direct Support Card */}
                  <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-[#7b1fa2] text-white p-6 sm:p-8 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-5 shadow-xl shadow-purple-900/15">
                    <div className="space-y-1.5 text-center sm:text-right">
                      <h3 className="text-base font-black">نیاز به راهنمایی بیشتر یا مشاوره پرونده خاص دارید؟</h3>
                      <p className="text-xs text-purple-100 font-medium">کارشناسان پیشخوان امیرانت در تمامی ساعات اداری آماده پاسخگویی و راهنمایی شما هستند.</p>
                    </div>
                    <a
                      href="tel:02188990011"
                      className="px-6 py-3 bg-white text-[#9c27b0] hover:bg-purple-50 rounded-2xl text-xs sm:text-sm font-black transition-all shrink-0 flex items-center gap-2 shadow-md"
                    >
                      <PhoneCall className="w-4 h-4 shrink-0" />
                      <span>تماس مستقیم: <span dir="ltr" className="inline-block font-mono" style={{ unicodeBidi: 'isolate' }}>۰۲۱-۸۸۹۹۰۰۱۱</span></span>
                    </a>
                  </div>

                </div>
              </section>

            </div>
          )}

          {activeView === 'catalog' && (
            <ServiceCatalogPage
              services={services}
              categories={categories}
              onSelectService={(s) => navigateTo('service-detail', s)}
              onStartRequest={handleStartRequestWizard}
              onBackToHome={() => navigateTo('home')}
              isLoggedIn={currentUser !== null}
              onOpenAuth={() => setShowAuthModal(true)}
            />
          )}

          {activeView === 'service-detail' && selectedService && (
            <ServiceDetail
              service={selectedService}
              onBack={() => navigateTo(previousView)}
              onStartRequest={handleStartRequestWizard}
              isLoggedIn={currentUser !== null}
              onOpenAuth={() => setShowAuthModal(true)}
            />
          )}

          {activeView === 'request-wizard' && selectedService && currentUser && (
            <RequestWizard
              service={selectedService}
              currentUser={currentUser}
              onBack={() => navigateTo('service-detail', selectedService)}
              onFinish={() => {
                navigateTo('dashboard');
                refreshRequests();
              }}
            />
          )}

          {/* The public shell only ever renders the customer dashboard. Staff
              panels live exclusively behind /admin. */}
          {activeView === 'dashboard' && currentUser && (
            currentUser.role === 'customer' ? (
              <DashboardUser
                currentUser={currentUser}
                requests={requests}
                services={services}
                onSendMessage={handleSendMessage}
                onRefreshRequests={refreshRequests}
                onUserUpdate={(u) => setCurrentUser(u)}
              />
            ) : (
              <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4 rtl-dir text-right">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                  <ShieldCheck className="w-7 h-7 text-amber-600" />
                </div>
                <h2 className="text-base font-black text-slate-900 text-center">پنل مدیریت از سایت عمومی جدا است</h2>
                <p className="text-xs text-slate-600 leading-relaxed font-medium text-center">
                  حساب شما دارای دسترسی مدیریتی است. برای مشاهده آمار، مدیریت خدمات و پرونده‌ها به
                  درگاه اختصاصی مدیریت وارد شوید.
                </p>
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={openStaffPortal}
                    className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black transition-colors cursor-pointer"
                  >
                    ورود به پنل مدیریت
                  </button>
                </div>
              </div>
            )
          )}
        </Suspense>

      </main>

      {/* 3. Global Auth Modal */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* 4. Footer */}
      <footer className="bg-slate-900 text-slate-300 py-12 border-t border-slate-800 rtl-dir text-right">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">

          <div className="space-y-4">
            <h3 className="text-white text-base font-black">پیشخوان خدمات الکترونیک امیرانت</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              ارائه آنلاین خدمات اداری، ثبتی و استعلامات دولتی بدون نیاز به مراجعه حضوری و با پیگیری مستقیم کارشناسان مجرب.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-white text-xs font-bold">لینک‌های دسترسی سریع</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><button onClick={() => navigateTo('catalog')} className="hover:text-white transition-colors cursor-pointer">کاتالوگ خدمات</button></li>
              <li><a href="#how-it-works" onClick={() => { if (activeView !== 'home') navigateTo('home'); }} className="hover:text-white transition-colors">راهنمای مراحل کار</a></li>
              <li><button onClick={() => navigateTo('catalog')} className="hover:text-white transition-colors cursor-pointer">تعرفه و زمان انجام</button></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="text-white text-xs font-bold">دسته‌بندی‌های فعال کاتالوگ</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              {categories.length === 0 ? (
                <li className="text-slate-500">در حال بارگذاری دسته‌بندی‌ها…</li>
              ) : (
                categories.slice(0, 5).map((cat) => (
                  <li key={cat}>
                    <button
                      type="button"
                      onClick={() => navigateTo('catalog')}
                      className="hover:text-white transition-colors cursor-pointer text-right"
                    >
                      {cat}
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="space-y-4">
            <h4 className="text-white text-xs font-bold">تماس با پشتیبانی امیرانت</h4>
            <p className="text-xs text-slate-400 leading-relaxed">تهران، میدان ونک، خیابان ملاصدرا، ساختمان اداری نگین، طبقه ۴</p>
            <p className="text-xs text-slate-400">تلفن پشتیبانی: <strong className="font-mono text-slate-200 inline-block" dir="ltr" style={{ unicodeBidi: 'isolate' }}>۰۲۱-۸۸۹۹۰۰۱۱</strong></p>
          </div>

        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-800 mt-10 pt-6 text-center text-xs text-slate-500 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>© {new Intl.DateTimeFormat('fa-IR', { year: 'numeric' }).format(new Date())} کلیه حقوق مادی و معنوی این پلتفرم متعلق به پیشخوان خدمات «امیرانت» می‌باشد.</p>
          <div className="flex gap-4">
            <a href="/terms.html" className="hover:text-slate-300 transition-colors">قوانین و مقررات پلتفرم</a>
            <a href="/privacy.html" className="hover:text-slate-300 transition-colors">حریم خصوصی کاربران</a>
          </div>
        </div>
      </footer>

    </div>
  );
}
