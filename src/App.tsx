import React, { useState, useEffect, Suspense, lazy } from 'react';
import Navbar from './components/Navbar.js';
import Hero from './components/Hero.js';
import ServiceCatalog from './components/ServiceCatalog.js';
import ServiceCatalogPage from './components/ServiceCatalogPage.js';
import ServiceDetail from './components/ServiceDetail.js';
import AuthModal from './components/AuthModal.js';

// Heavy, role-gated views are code-split so the landing page stays light
const RequestWizard = lazy(() => import('./components/RequestWizard.js'));
const DashboardUser = lazy(() => import('./components/DashboardUser.js'));
const DashboardOperator = lazy(() => import('./components/DashboardOperator.js'));
const DashboardAdmin = lazy(() => import('./components/DashboardAdmin.js'));
import { User, Service, ServiceRequest, Notification } from './types.js';
import { getJalaliDate, formatNumber, formatPrice } from './utils/jalali.js';
import { apiFetch, getToken, setToken } from './utils/api.js';
import { 
  ShieldCheck, HelpCircle, ChevronDown, Award, Users, Star, Info, MessageSquare,
  Clock, CheckCircle2, FileText, UploadCloud, CreditCard, ArrowLeft, ArrowRight,
  Lock, Sparkles, Building2, PhoneCall, Check, ExternalLink, Shield, FileCheck,
  Search, CheckCircle, AlertCircle
} from 'lucide-react';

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

  // Home Quick Tracking State
  const [homeTrackingCode, setHomeTrackingCode] = useState('');
  const [homeTrackingResult, setHomeTrackingResult] = useState<ServiceRequest | null>(null);
  const [homeTrackingSearched, setHomeTrackingSearched] = useState(false);

  // Public case tracking: only real cases from the database — no demo data.
  const handleHomeTrackingSearch = (codeToSearch?: string) => {
    const code = (codeToSearch || homeTrackingCode).trim();
    if (!code) return;
    setHomeTrackingSearched(true);
    const found = requests.find(r => r.trackingCode?.toLowerCase() === code.toLowerCase() || r.id === code);
    setHomeTrackingResult(found || null);
  };

  // Browser and Mobile back button support via popstate
  useEffect(() => {
    if (!window.history.state) {
      window.history.replaceState({ view: 'home', serviceId: null }, '', window.location.pathname);
    }

    const handlePopState = (event: PopStateEvent) => {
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
      }
    };
    restoreSession();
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
    if (user.role === 'customer') {
      navigateTo('home');
    } else {
      navigateTo('dashboard');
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
    apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setCurrentUser(null);
    setRequests([]);
    navigateTo('home');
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

  return (
    <div className="min-h-screen bg-[#fafafa] text-gray-900 font-sans flex flex-col justify-between">
      
      {/* 1. Header Navigation */}
      <Navbar
        currentUser={currentUser}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
        onNavigateHome={() => navigateTo('home')}
        onNavigateDashboard={() => navigateTo('dashboard')}
        onNavigateCatalog={() => navigateTo('catalog')}
        activeView={activeView}
        notifications={notifications}
        onMarkNotificationsRead={() => setNotifications(prev => prev.map(n => ({ ...n, read: true })))}
      />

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
            <section className="bg-gradient-to-b from-slate-50 to-white py-14 border-t border-b border-slate-200/80 rtl-dir text-right" id="quick-tracking">
              <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
                <div className="text-center space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100/70 text-purple-900 text-xs font-bold">
                    <Clock className="w-3.5 h-3.5 text-[#9c27b0]" />
                    <span>استعلام برخط بدون نیاز به ورود به سیستم</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900">سامانه استعلام و رهگیری مستقیم پرونده</h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto font-medium">
                    کد پیگیری پرونده خود را وارد کنید تا آخرین وضعیت اقدام، تاییدیه ارگان مربوطه و گزارش کارشناس را مشاهده نمایید.
                  </p>
                </div>

                {/* Tracker Search Form */}
                <div className="bg-white p-4 sm:p-6 rounded-3xl border border-purple-100 shadow-xl shadow-purple-900/5 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-purple-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={homeTrackingCode}
                        onChange={(e) => setHomeTrackingCode(e.target.value)}
                        placeholder="کد رهگیری پرونده را وارد کنید..."
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] focus:bg-white rounded-2xl pr-10 pl-4 py-3 text-xs sm:text-sm font-bold text-slate-800 outline-none transition-all font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleHomeTrackingSearch()}
                      className="bg-[#9c27b0] hover:bg-purple-800 text-white font-black text-xs sm:text-sm px-6 py-3 rounded-2xl transition-all shadow-md shadow-purple-900/15 flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>استعلام فوری پرونده</span>
                    </button>
                  </div>

                  {/* Hint: tracking codes are issued via SMS after submission */}
                  <p className="text-[11px] font-bold text-slate-500 pt-1">
                    کد رهگیری پس از ثبت پرونده از طریق پیامک برای شما ارسال می‌شود.
                  </p>

                  {/* Tracking Result View */}
                  {homeTrackingSearched && (
                    <div className="pt-4 border-t border-slate-100 animate-fade-in">
                      {homeTrackingResult ? (
                        <div className="bg-slate-50 rounded-2xl p-5 border border-purple-100 space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-mono font-bold text-purple-700 bg-purple-100 px-2.5 py-0.5 rounded-lg">
                                  {homeTrackingResult.trackingCode}
                                </span>
                                <span className="text-xs font-black text-slate-900">{homeTrackingResult.serviceTitle}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1">متقاضی: {homeTrackingResult.customerName} | تاریخ ثبت: {homeTrackingResult.submittedAt}</p>
                            </div>
                            <span className="self-start sm:self-auto bg-purple-100 text-purple-900 border border-purple-200 px-3 py-1 rounded-full text-xs font-black">
                              {homeTrackingResult.status === 'completed' ? 'تکمیل شده' : 'در حال بررسی کارشناسی'}
                            </span>
                          </div>

                          {/* Timeline Progress */}
                          <div className="space-y-3">
                            <span className="text-xs font-bold text-slate-700">مراحل پیشرفت پرونده:</span>
                            <div className="space-y-2 border-r-2 border-purple-200 pr-4 mr-2">
                              {homeTrackingResult.timeline?.map((t, idx) => (
                                <div key={idx} className="relative text-xs">
                                  <span className={`absolute -right-[23px] top-0.5 w-3 h-3 rounded-full border-2 border-white ring-2 ${t.done ? 'bg-emerald-500 ring-emerald-100' : 'bg-purple-600 ring-purple-100 animate-pulse'}`}></span>
                                  <div className="flex justify-between font-bold">
                                    <span className={t.done ? 'text-slate-800' : 'text-[#9c27b0]'}>{t.phase}</span>
                                    <span className="text-[10px] text-slate-400 font-mono">{t.timestamp}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Notes if any */}
                          {homeTrackingResult.notes && (
                            <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                              <span className="text-[11px] font-bold text-purple-800">گزارش آخرین وضعیت از سوی کارشناس:</span>
                              <p className="text-slate-700 leading-relaxed font-medium">{homeTrackingResult.notes}</p>
                            </div>
                          )}

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (currentUser) {
                                  navigateTo('dashboard');
                                } else {
                                  setShowAuthModal(true);
                                }
                              }}
                              className="text-xs font-bold text-[#9c27b0] hover:text-purple-800 flex items-center gap-1 cursor-pointer"
                            >
                              <span>مشاهده پرونده کامل در پنل کاربری</span>
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-6 text-slate-500 space-y-2">
                          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                          <p className="text-xs font-bold text-slate-800">پرونده‌ای با کد وارد شده یافت نشد</p>
                          <p className="text-[11px] text-slate-500">لطفاً از صحت کد رهگیری اطمینان حاصل کنید یا با پشتیبانی تماس بگیرید.</p>
                        </div>
                      )}
                    </div>
                  )}

                </div>
              </div>
            </section>

            {/* Why Choose Amiran Section (4 Value Pillars) */}
            <section className="py-16 bg-white rtl-dir text-right">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center space-y-3">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold">
                    <Award className="w-3.5 h-3.5" />
                    <span>مزایای پیشخوان امیران</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">چرا امور اداری خود را به امیران بسپارید؟</h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto font-medium">
                    ثبت پرونده آنلاین، پیگیری شفاف و پاسخگویی مشخص؛ بدون ادعاهای اغراق‌آمیز.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[
                    {
                      icon: ShieldCheck,
                      title: "پیگیری تخصصی پرونده",
                      desc: "هر پرونده به یک کارشناس اختصاص می‌یابد که مراحل اداری آن را تا انتها پیگیری می‌کند.",
                      color: "text-purple-600 bg-purple-50 border-purple-100"
                    },
                    {
                      icon: Clock,
                      title: "بدون صف و تردد",
                      desc: "ثبت پرونده از خانه یا محل کار، بدون رفت‌وآمد به سازمان‌ها و دفاتر.",
                      color: "text-blue-600 bg-blue-50 border-blue-100"
                    },
                    {
                      icon: Lock,
                      title: "حریم خصوصی مدارک",
                      desc: "مدارک شما در پرونده ذخیره می‌شود و فقط شما و کارشناس پرونده به آن دسترسی دارید.",
                      color: "text-emerald-600 bg-emerald-50 border-emerald-100"
                    },
                    {
                      icon: PhoneCall,
                      title: "اطلاع‌رسانی و چت",
                      desc: "با هر تغییر وضعیت پرونده پیامک می‌گیرید و در کارتابل می‌توانید مستقیماً با کارشناس گفتگو کنید.",
                      color: "text-amber-600 bg-amber-50 border-amber-100"
                    }
                  ].map((feat, idx) => (
                    <div key={idx} className="bg-slate-50/70 p-6 rounded-3xl border border-slate-200/80 space-y-3.5 hover:border-purple-300 hover:bg-white transition-all shadow-xs">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${feat.color}`}>
                        <feat.icon className="w-6 h-6" />
                      </div>
                      <h3 className="text-sm font-black text-slate-900">{feat.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed font-medium">{feat.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* How It Works Section */}
            <section className="bg-slate-50/60 py-16 border-t border-b border-slate-200/80 rtl-dir text-right" id="how-it-works">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center space-y-3">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-100/70 text-purple-900 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5 text-[#9c27b0]" />
                    <span>ساده، شفاف و بدون ابهام</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">فرآیند ۴ مرحله‌ای دریافت خدمات در امیران</h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto font-medium">
                    تنها با طی ۴ گام مشخص، درخواست شما در مراجع قانونی ثبت شده و پرونده به دست کارشناس ارشد سپرده می‌شود.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {[
                    { 
                      step: "۱", 
                      icon: FileText,
                      title: "انتخاب خدمت و تکمیل فرم", 
                      desc: "خدمت مورد نظر را از کاتالوگ انتخاب کرده و اطلاعات لازم را در فرم هوشمند ثبت کنید." 
                    },
                    { 
                      step: "۲", 
                      icon: UploadCloud,
                      title: "بارگذاری امن مدارک هویتی", 
                      desc: "تصویر مدارک مشخص شده (کارت ملی، شناسنامه یا اسناد ملکی) را به سادگی آپلود فرمایید." 
                    },
                    { 
                      step: "۳", 
                      icon: CreditCard,
                      title: "پرداخت قانونی تعرفه", 
                      desc: "هزینه دولتی و حق‌العمل کارگزاری را از طریق درگاه پرداخت بانکی شاپرک پرداخت نمایید." 
                    },
                    { 
                      step: "۴", 
                      icon: CheckCircle2,
                      title: "پیگیری لحظه‌ای و تحویل اسناد", 
                      desc: "مراحل کار را با کد رهگیری اختصاصی رصد کرده و خروجی رسمی پرونده را از کارتابل دریافت کنید." 
                    }
                  ].map((item, idx) => (
                    <div key={idx} className="bg-white p-6 rounded-3xl border border-slate-200/80 space-y-4 hover:border-purple-300 hover:shadow-md transition-all">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-2xl bg-purple-50 text-[#9c27b0] border border-purple-100 flex items-center justify-center">
                          <item.icon className="w-5 h-5" />
                        </div>
                        <span className="w-7 h-7 rounded-full bg-gradient-to-r from-purple-800 to-[#9c27b0] text-white text-xs font-black flex items-center justify-center font-mono">
                          {item.step}
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed font-medium">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Security & payment facts — honest, no claimed certifications */}
            <section className="bg-white py-12 border-b border-slate-200/80 rtl-dir text-right">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                    <Lock className="w-7 h-7 text-[#9c27b0] mx-auto" />
                    <h4 className="text-xs font-black text-slate-900">ارتباط امن</h4>
                    <p className="text-[11px] text-slate-500 font-medium">کل ترافیک سایت روی HTTPS رمزنگاری می‌شود</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                    <ShieldCheck className="w-7 h-7 text-emerald-600 mx-auto" />
                    <h4 className="text-xs font-black text-slate-900">احراز هویت پیامکی</h4>
                    <p className="text-[11px] text-slate-500 font-medium">ورود تنها با کد یکبارمصرف به شماره خودتان</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                    <CreditCard className="w-7 h-7 text-blue-600 mx-auto" />
                    <h4 className="text-xs font-black text-slate-900">پرداخت بانکی</h4>
                    <p className="text-[11px] text-slate-500 font-medium">پرداخت تعرفه از طریق درگاه بانکی زرین‌پال</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                    <FileCheck className="w-7 h-7 text-amber-600 mx-auto" />
                    <h4 className="text-xs font-black text-slate-900">مدارک محرمانه</h4>
                    <p className="text-[11px] text-slate-500 font-medium">دسترسی به مدارک فقط برای شما و کارشناس پرونده</p>
                  </div>
                </div>
              </div>
            </section>

            {/* General FAQ accordion section */}
            <section className="py-16 bg-slate-50/50 rtl-dir text-right" id="faq">
              <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="text-center space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold">
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>راهنمای کامل</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">پاسخ به سوالات پرتکرار کاربران</h2>
                  <p className="text-xs sm:text-sm text-slate-600 font-medium">هر آنچه باید درباره پشتیبانی قانونی، مدارک و نحوه رهگیری در امیران بدانید.</p>
                </div>

                <div className="space-y-3.5">
                  {[
                    { 
                      q: "امیران چه کارهایی را انجام می‌دهد و چه کارهایی را انجام نمی‌دهد؟", 
                      a: "امیران یک دفتر خدمات الکترونیکی است که فرآیند ثبت و پیگیری پرونده‌های اداری، ثبتی و مالیاتی را آنلاین انجام می‌دهد. تصمیم نهایی هر پرونده همیشه با مرجع رسمی (مالیات، ثبت شرکت‌ها، راهور و...) است و هیچ واسطه‌ای نمی‌تواند آن را تضمین کند؛ کاری که ما انجام می‌دهیم، صحت و سرعت انجام مراحل پیش از آن است." 
                    },
                    { 
                      q: "ثبت درخواست چند دقیقه طول می‌کشد؟", 
                      a: "تکمیل فرم و بارگذاری مدارک برای اکثر خدمات کمتر از ۱۰ دقیقه طول می‌کشد. پس از ثبت، وضعیت پرونده در هر مرحله با پیامک به شما اطلاع داده می‌شود و می‌توانید با کد رهگیری، جزئیات کامل را ببینید." 
                    },
                    { 
                      q: "در صورت نقص در مدارک، چه اتفاقی می‌افتد؟", 
                      a: "کارشناس پرونده پس از بررسی، مورد نقص را در کارتابل ثبت می‌کند و از طریق اعلان به شما اطلاع می‌دهد. می‌توانید بدون پرداخت هزینه اضافی، مدرک اصلاح‌شده را مجدداً بارگذاری کنید تا روند پرونده ادامه پیدا کند." 
                    },
                    { 
                      q: "اگر پرونده انجام نشود، وجه پرداختی چه می‌شود؟", 
                      a: "اگر پرونده پیش از شروع اقدامات اداری لغو شود یا توسط مرجع مربوطه رد شود، مبلغ پرداختی مطابق قوانین خدمات به کیف پول حساب شما بازگردانده می‌شود و در کارتابل قابل مشاهده است. جزئیات دقیق استرداد در قوانین و مقررات آمده است." 
                    }
                  ].map((faq, idx) => (
                    <div key={idx} className="bg-white border border-slate-200 rounded-2xl overflow-hidden transition-all shadow-xs">
                      <button
                        type="button"
                        onClick={() => toggleFaq(idx)}
                        className="w-full flex justify-between items-center px-6 py-4.5 font-black text-slate-800 text-xs sm:text-sm hover:bg-purple-50/50 transition-colors text-right cursor-pointer"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown className={`w-4 h-4 text-purple-600 transition-transform shrink-0 mr-2 ${faqOpen[idx] ? 'rotate-180' : ''}`} />
                      </button>
                      {faqOpen[idx] && (
                        <div className="px-6 pb-5 pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 font-medium">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Direct Support Card */}
                <div className="bg-gradient-to-r from-purple-900 to-[#9c27b0] text-white p-6 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg shadow-purple-900/10">
                  <div className="space-y-1 text-center sm:text-right">
                    <h3 className="text-sm font-black">نیاز به راهنمایی بیشتر یا مشاوره پرونده خاص دارید؟</h3>
                    <p className="text-xs text-purple-100 font-medium">کارشناسان پیشخوان امیران در تمامی ساعات کاری آماده پاسخگویی به سوالات شما هستند.</p>
                  </div>
                  <a
                    href="tel:02188990011"
                    className="px-5 py-2.5 bg-white text-[#9c27b0] hover:bg-purple-50 rounded-xl text-xs font-black transition-all shrink-0 flex items-center gap-2 shadow-xs"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>تماس مستقیم: ۰۲۱-۸۸۹۹۰۰۱۱</span>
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
          ) : currentUser.role === 'operator' ? (
            <DashboardOperator
              requests={requests}
              services={services}
              currentUser={currentUser}
              onUpdateStatus={handleUpdateStatus}
              onSendMessage={handleSendMessage}
            />
          ) : (
            <DashboardAdmin
              services={services}
              requests={requests}
              categories={categories}
              onAddService={handleAddService}
              onEditService={handleEditService}
              onDeleteService={handleDeleteService}
            />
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
            <h3 className="text-white text-base font-black">پیشخوان خدمات الکترونیک امیران</h3>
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
            <h4 className="text-white text-xs font-bold">دسته‌بندی خدمات محبوب</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>ثبت نام سجام و بورس</li>
              <li>تنظیم اظهارنامه مالیاتی اصناف</li>
              <li>صدور کارت سوخت المثنی خودرو</li>
              <li>تأسیس شرکت با مسئولیت محدود</li>
            </ul>
          </div>

          <div className="space-y-4">
            <h4 className="text-white text-xs font-bold">تماس با پشتیبانی امیران</h4>
            <p className="text-xs text-slate-400 leading-relaxed">تهران، میدان ونک، خیابان ملاصدرا، ساختمان اداری نگین، طبقه ۴</p>
            <p className="text-xs text-slate-400">تلفن پشتیبانی: <strong className="font-mono text-slate-200">۰۲۱-۸۸۹۹۰۰۱۱</strong></p>
          </div>

        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-800 mt-10 pt-6 text-center text-xs text-slate-500 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>© {new Intl.DateTimeFormat('fa-IR', { year: 'numeric' }).format(new Date())} کلیه حقوق مادی و معنوی این پلتفرم متعلق به پیشخوان خدمات «امیران» می‌باشد.</p>
          <div className="flex gap-4">
            <a href="/terms.html" className="hover:text-slate-300 transition-colors">قوانین و مقررات پلتفرم</a>
            <a href="/privacy.html" className="hover:text-slate-300 transition-colors">حریم خصوصی کاربران</a>
          </div>
        </div>
      </footer>

    </div>
  );
}
