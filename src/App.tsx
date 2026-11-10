'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import Navbar from './components/Navbar.js';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { findServiceBySlug, getServicePath } from './utils/serviceRoutes';
import LandingPage from './components/LandingPage';
import ServiceCatalogPage from './components/ServiceCatalogPage.js';
import ServiceDetail from './components/ServiceDetail.js';
import AuthModal from './components/AuthModal.js';
const StaffPortal = lazy(() => import('./components/StaffPortal.js'));

// Heavy, role-gated views are code-split so the landing page stays light.
// The staff panels are NOT imported here any more: they belong to the separate
// /admin bundle and are lazily loaded by StaffPortal.
const RequestWizard = lazy(() => import('./components/RequestWizard.js'));
const DashboardUser = lazy(() => import('./components/DashboardUser.js'));
import { User, Service, ServiceRequest, Notification } from './types.js';
import { apiFetch, getToken, setToken, captureReferral } from './utils/api.js';
import { ShieldCheck } from 'lucide-react';

export default function App({ staffPortal = false, initialService }: { staffPortal?: boolean; initialService?: Service }) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const searchParams = useSearchParams();
  useEffect(() => { void captureReferral(); }, [searchParams]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [services, setServices] = useState<Service[]>(initialService ? [initialService] : []);
  const [categories, setCategories] = useState<string[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);

  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState<string | null>(null);
  const requestGeneration = useRef(0);
  const requestsInFlight = useRef(0);

  // The address is the source of truth: links survive refresh and browser history.
  const activeView = pathname === '/services' ? 'catalog'
    : pathname.startsWith('/services/') ? (pathname.endsWith('/request') ? 'request-wizard' : 'service-detail')
    : pathname === '/dashboard' ? 'dashboard' : pathname === '/tracking' ? 'tracking' : 'home';
  const slug = decodeURIComponent(pathname.split('/')[2] || '');
  const selectedService = findServiceBySlug(services, slug) || initialService || null;
  const searchTerm = searchParams?.get('q') || '';

  // Modals & UI States
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);

  // Portal split: /admin is a separate application surface with its own sign-in.
  const isStaffPortal = staffPortal || pathname.startsWith('/admin');
  // false until the stored session has been validated (prevents a login flash)
  const [sessionChecked, setSessionChecked] = useState(false);

  // Keep the chosen service in the URL while authentication is completed.
  useEffect(() => {
    if (activeView === 'request-wizard' && sessionChecked && !currentUser) {
      setShowAuthModal(true);
    }
  }, [pathname, activeView, sessionChecked, currentUser]);

  const navigateTo = (view: 'home' | 'catalog' | 'service-detail' | 'request-wizard' | 'dashboard', service: Service | null = null, query = '') => {
    const destination = view === 'home' ? '/' : view === 'catalog' ? `/services${query ? `?q=${encodeURIComponent(query)}` : ''}`
      : view === 'dashboard' ? '/dashboard'
      : service ? `${getServicePath(service)}${view === 'request-wizard' ? '/request' : ''}` : '/services';
    router.push(destination);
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

  const openPublicSite = () => router.push('/');

  // Fetch initial services & requests on load
  const fetchData = async () => {
    setCatalogLoading(true);
    setCatalogError(false);
    try {
      const servResponse = await apiFetch('/api/v1/services', { auth: false });
      const servData = await servResponse.json();
      if (servResponse.ok) {
        setServices(servData.services);
        setCategories(servData.categories);
      } else {
        setCatalogError(true);
      }

    } catch (err) {
      setCatalogError(true);
      console.error("Error fetching data from API", err);
    } finally {
      setCatalogLoading(false);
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

  // Fetch on authentication and keep staff cases current across browser sessions.
  const loadRequests = useCallback(async (signal?: AbortSignal, background = false) => {
    if (!currentUser?.id || (background && requestsInFlight.current > 0)) return;
    const generation = ++requestGeneration.current;
    ++requestsInFlight.current;
    if (!background) setRequestsLoading(true);
    try {
      const res = await apiFetch('/api/v1/requests', { signal, cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا در دریافت درخواست‌ها');
      if (generation === requestGeneration.current && !signal?.aborted) {
        setRequests(data.requests);
        setRequestsError(null);
      }
    } catch (err) {
      if (generation === requestGeneration.current && !signal?.aborted) {
        setRequestsError(err instanceof Error ? err.message : 'ارتباط با سرور برقرار نشد');
      }
    } finally {
      --requestsInFlight.current;
      if (generation === requestGeneration.current && !signal?.aborted) setRequestsLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    setRequests([]);
    setRequestsError(null);
    if (!currentUser?.id) return;
    const controller = new AbortController();
    void loadRequests(controller.signal);
    const refresh = () => { if (!document.hidden) void loadRequests(controller.signal, true); };
    const interval = isStaffPortal || activeView === 'dashboard' ? window.setInterval(refresh, 3000) : undefined;
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      ++requestGeneration.current;
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [currentUser?.id, isStaffPortal, activeView, loadRequests]);

  const refreshRequests = async () => {
    await loadRequests();
    void fetchNotifications();
    if (currentUser?.id) {
      try {
        const res = await apiFetch(`/api/v1/users/${currentUser.id}`);
        if (res.ok) {
          const data = await res.json();
          if (data.user) setCurrentUser(prev => prev ? { ...prev, ...data.user } : prev);
        }
      } catch { /* Profile refresh must not hide case updates. */ }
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
    } else if (isStaffPortal) {
      // A customer somehow authenticated in the portal — send them back to the site.
      openPublicSite();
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
    navigateTo('request-wizard', selectedService);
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

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'ثبت تغییرات انجام نشد');
      }
      if (response.ok) {
        await refreshRequests();
      }
    } catch (err) {
      console.error("Error sending message", err);
      if (currentUser.role === 'admin') throw err;
    }
  };

  const handleUpdateStatus = async (requestId: string, payload: any) => {
    try {
      const response = await apiFetch(`/api/v1/requests/${requestId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'ثبت تغییرات انجام نشد');
      }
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
      throw err;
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
          requestsLoading={requestsLoading}
          requestsError={requestsError}
          onRefreshRequests={loadRequests}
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
      <main id="main-content" tabIndex={-1} className="flex-grow">
        <Suspense fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-10 h-10 border-4 border-purple-200 border-t-[#9c27b0] rounded-full animate-spin"></div>
          </div>
        }>

          {(activeView === 'home' || activeView === 'tracking') && (
            <LandingPage trackingOnly={activeView === 'tracking'} services={services} categories={categories}
              loading={catalogLoading} error={catalogError} onRetry={fetchData}
              onSearch={(term) => navigateTo('catalog', null, term)}
              onExplore={() => navigateTo('catalog')}
              onSelectService={handleSelectService} />
          )}

          {activeView === 'catalog' && (
            <ServiceCatalogPage
              loading={catalogLoading} error={catalogError} onRetry={fetchData}
              initialSearch={searchTerm}
              services={services}
              categories={categories}
              onSelectService={(s) => navigateTo('service-detail', s)}
              onStartRequest={(service) => {
                navigateTo('request-wizard', service);
              }}
              onBackToHome={() => navigateTo('home')}
            />
          )}

          {activeView === 'service-detail' && selectedService && (
            <ServiceDetail
              service={selectedService}
              onBack={() => navigateTo('catalog')}
              onStartRequest={handleStartRequestWizard}
              isLoggedIn={currentUser !== null}
            />
          )}

          {(activeView === 'request-wizard' || activeView === 'dashboard') && !currentUser && (
            <div className="max-w-xl mx-auto px-5 py-20 text-center space-y-5" role="status">
              <h1 className="text-2xl font-black text-slate-900">{sessionChecked ? 'برای ادامه وارد حساب خود شوید' : 'در حال بررسی حساب کاربری…'}</h1>
              {sessionChecked && <><p className="text-slate-600">پس از ورود، به همین صفحه برمی‌گردید و می‌توانید کار را ادامه دهید.</p><button className="primary-button" onClick={() => setShowAuthModal(true)}>ورود / ثبت‌نام</button></>}
            </div>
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
      <footer className="site-footer bg-slate-900 text-slate-300 py-12 border-t border-slate-800 rtl-dir text-right">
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
              <li><Link href="/services" className="hover:text-white transition-colors">کاتالوگ خدمات</Link></li>
              <li><a href="/#how-it-works" className="hover:text-white transition-colors">راهنمای مراحل کار</a></li>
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
                      onClick={() => router.push(`/services?category=${encodeURIComponent(cat)}`)}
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
