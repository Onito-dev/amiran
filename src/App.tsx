import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar.js';
import Hero from './components/Hero.js';
import ServiceCatalog from './components/ServiceCatalog.js';
import ServiceDetail from './components/ServiceDetail.js';
import RequestWizard from './components/RequestWizard.js';
import DashboardUser from './components/DashboardUser.js';
import DashboardOperator from './components/DashboardOperator.js';
import DashboardAdmin from './components/DashboardAdmin.js';
import AuthModal from './components/AuthModal.js';
import { User, Service, ServiceRequest, UserRole, Notification } from './types.js';
import { getJalaliDate, formatNumber } from './utils/jalali.js';
import { ShieldCheck, HelpCircle, ChevronDown, Award, Users, Star, Info, MessageSquare } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  
  // Navigation & selection
  const [activeView, setActiveView] = useState<'home' | 'service-detail' | 'request-wizard' | 'dashboard'>('home');
  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals & UI States
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [faqOpen, setFaqOpen] = useState<Record<number, boolean>>({});

  // Fetch initial services & requests on load
  const fetchData = async () => {
    try {
      const servResponse = await fetch('/api/v1/services');
      const servData = await servResponse.json();
      if (servResponse.ok) {
        setServices(servData.services);
        setCategories(servData.categories);
      }

      const reqResponse = await fetch('/api/v1/requests');
      const reqData = await reqResponse.json();
      if (reqResponse.ok) {
        setRequests(reqData.requests);
      }
    } catch (err) {
      console.error("Error fetching data from API", err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Sync / refresh requests periodically or on specific actions
  const refreshRequests = async () => {
    try {
      const res = await fetch('/api/v1/requests');
      const data = await res.json();
      if (res.ok) {
        setRequests(data.requests);
      }
    } catch (err) {
      console.error("Error refreshing requests", err);
    }
  };

  // Switch role simulator (Updates user role and adjusts viewport instantly!)
  const handleSwitchRole = (role: UserRole) => {
    if (!currentUser) {
      // Simulate login with corresponding default seed user
      let simulatedPhone = "09121111111"; // customer
      if (role === 'operator') simulatedPhone = "09122222222";
      if (role === 'admin') simulatedPhone = "09123333333";

      fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: simulatedPhone })
      })
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          setCurrentUser(data.user);
          setActiveView(role === 'customer' ? 'home' : 'dashboard');
          
          // Seed initial welcome notification
          setNotifications([{
            id: 'n-init',
            title: `ورود موفق به عنوان ${role === 'admin' ? 'مدیر کل' : role === 'operator' ? 'کارشناس' : 'کاربر'}`,
            description: "به سامانه ملی خدمات اداری و ثبتی امیران خوش آمدید.",
            timestamp: new Date().toLocaleTimeString("fa-IR"),
            read: false
          }]);
        }
      });
    } else {
      // User is logged in, update role locally & in simulated DB
      const updatedUser = { ...currentUser, role };
      setCurrentUser(updatedUser);
      setActiveView(role === 'customer' ? 'home' : 'dashboard');
      
      // Trigger notification
      setNotifications((prev) => [
        {
          id: `n-switch-${Date.now()}`,
          title: `تغییر نقش شبیه‌ساز به ${role}`,
          description: "کارپوشه و دسترسی‌های متناسب با این نقش برای آزمایش فعال گردید.",
          timestamp: new Date().toLocaleTimeString("fa-IR"),
          read: false
        },
        ...prev
      ]);
    }
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    if (user.role === 'customer') {
      setActiveView('home');
    } else {
      setActiveView('dashboard');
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
    setCurrentUser(null);
    setActiveView('home');
    setNotifications([]);
  };

  const handleSelectService = (service: Service) => {
    setSelectedService(service);
    setActiveView('service-detail');
  };

  const handleStartRequestWizard = () => {
    if (!currentUser) {
      setShowAuthModal(true);
    } else {
      setActiveView('request-wizard');
    }
  };

  const handleSendMessage = async (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => {
    if (!currentUser) return;
    try {
      const response = await fetch(`/api/v1/requests/${requestId}/messages`, {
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
        // Refresh request list to capture messages
        setTimeout(async () => {
          await refreshRequests();
          
          // Seed notification about operator replying
          setNotifications((prev) => [
            {
              id: `n-reply-${Date.now()}`,
              title: "دریافت پیام جدید",
              description: "پشتیبان و اپراتور امیران پاسخ پیام شما را ثبت کرد.",
              timestamp: new Date().toLocaleTimeString("fa-IR"),
              read: false
            },
            ...prev
          ]);
        }, 500);
      }
    } catch (err) {
      console.error("Error sending message", err);
    }
  };

  const handleUpdateStatus = async (requestId: string, payload: any) => {
    try {
      const response = await fetch(`/api/v1/requests/${requestId}/status`, {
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
      const response = await fetch('/api/v1/services', {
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
      const response = await fetch(`/api/v1/services/${id}`, {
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
      const response = await fetch(`/api/v1/services/${id}`, {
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
        onSwitchRole={handleSwitchRole}
        onNavigateHome={() => { setActiveView('home'); setSelectedService(null); }}
        onNavigateDashboard={() => setActiveView('dashboard')}
        notifications={notifications}
        onMarkNotificationsRead={() => setNotifications(prev => prev.map(n => ({ ...n, read: true })))}
      />

      {/* 2. Main Body Content Switcher */}
      <main className="flex-grow">
        
        {activeView === 'home' && (
          <div className="space-y-4">
            <Hero
              services={services}
              onSearch={(term) => {
                setSearchTerm(term);
                const el = document.getElementById('services-catalog');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              onExplore={() => {
                const el = document.getElementById('services-catalog');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              onSelectService={handleSelectService}
            />

            <ServiceCatalog
              services={services}
              categories={categories}
              onSelectService={handleSelectService}
              searchTerm={searchTerm}
            />

            {/* How It Works Section */}
            <section className="bg-white py-16 border-t border-b border-gray-100 rtl-dir text-right" id="how-it-works">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center space-y-3">
                  <h2 className="text-xl sm:text-2xl font-black text-gray-900">فرآیند ۴ مرحله‌ای امیران چگونه کار می‌کند؟</h2>
                  <p className="text-xs text-gray-400 max-w-xl mx-auto">ساده‌ترین روش برای به سرانجام رساندن کارهای ثبتی، اداری و حقوقی در کمال آرامش.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                  {[
                    { step: "۱", title: "انتخاب خدمت و فرم اولیه", desc: "از منوی خدمات امیران، خدمت مورد نظر را پیدا کرده و فرم سفارشی اولیه را پر کنید." },
                    { step: "۲", title: "بارگذاری الکترونیکی مدارک", desc: "اسکن مدارک هویتی خود (کارت ملی، شناسنامه یا اسناد ثبتی) را با کیفیت بالا پیوست کنید." },
                    { step: "۳", title: "پرداخت آنلاین تعرفه", desc: "هزینه کامل و قانونی انجام کار را از طریق درگاه پرداخت امن شبیه‌سازی شده واریز نمایید." },
                    { step: "۴", title: "رهگیری فاز به فاز و تحویل", desc: "با اپراتور پرونده به صورت متنی گفتگو کنید و اسناد نهایی مهر خورده را از کارتابل دانلود نمایید." }
                  ].map((item, idx) => (
                    <div key={idx} className="bg-[#fafafa] p-6 rounded-2xl border border-gray-100/80 space-y-3 text-center">
                      <span className="w-10 h-10 rounded-full bg-purple-50 text-[#9c27b0] border border-purple-100 text-sm font-black flex items-center justify-center mx-auto">
                        {item.step}
                      </span>
                      <h3 className="text-sm font-bold text-gray-800">{item.title}</h3>
                      <p className="text-xs text-gray-400 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* General FAQ accordion section */}
            <section className="py-16 bg-[#fafafa] rtl-dir text-right">
              <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="text-center space-y-2">
                  <h2 className="text-xl font-black text-gray-900">پاسخ به سوالات پرتکرار کاربران</h2>
                  <p className="text-xs text-gray-400">هر آنچه که باید درباره پشتیبانی قانونی و امنیت امیران بدانید.</p>
                </div>

                <div className="space-y-4">
                  {[
                    { q: "آیا پلتفرم امیران مورد تایید نهادهای دولتی و ثبتی است؟", a: "بله، امیران با بهره‌گیری از کارشناسان ثبتی مجرب و وکلای پایه یک دادگستری، به عنوان وکیل قانونی و کارگزار شما فرآیندهای اداری را تماماً بر پایه آخرین بخشنامه‌ها به صورت رسمی انجام می‌دهد." },
                    { q: "چگونه می‌توانم از صحت فایل‌های خروجی مطمئن شوم؟", a: "کلیه اسناد و مدارک نهایی صادر شده دارای بارکد و شناسه استعلام رسمی از سامانه مرجع صادر کننده (سازمان ثبت، سازمان مالیاتی یا ثبت احوال) بوده و کاملاً معتبر است." },
                    { q: "در صورت رد اسناد توسط اپراتور چه اتفاقی می‌افتد؟", a: "نگران نباشید! در صورت وجود نقص مدرک، اپراتور علت رد را در کارتابل ثبت می‌کند. شما می‌توانید مدارک تصحیح شده را به صورت رایگان مجدداً بارگذاری کرده تا فرآیند ادامه یابد." }
                  ].map((faq, idx) => (
                    <div key={idx} className="bg-white border border-gray-100 rounded-2xl overflow-hidden transition-all shadow-sm">
                      <button
                        onClick={() => toggleFaq(idx)}
                        className="w-full flex justify-between items-center px-6 py-4 font-bold text-gray-800 text-xs sm:text-sm hover:bg-slate-50 transition-colors"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${faqOpen[idx] ? 'rotate-180' : ''}`} />
                      </button>
                      {faqOpen[idx] && (
                        <div className="px-6 pb-4 pt-1 text-xs text-gray-400 leading-relaxed border-t border-gray-50/50">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Testimonials */}
            <section className="bg-white py-16 border-t border-gray-100 rtl-dir text-right">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
                <div className="text-center space-y-2">
                  <h2 className="text-xl font-black text-gray-900">نظرات برخی از کاربران امیران</h2>
                  <p className="text-xs text-gray-400">تجربه شیرین سرعت عمل و راحتی ثبت کارهای اداری.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {[
                    { name: "مهندس حسینی", role: "صاحب صنف پوشاک", text: "ثبت اظهارنامه مالیاتی من همیشه با استرس همراه بود. امسال با امیران در کمتر از ۳ روز فایلم تحویل شد و کاملاً آنلاین با کارشناس چت کردم. فوق‌العاده است!", rating: 5 },
                    { name: "سارا کریمی", role: "سهامدار بورس", text: "برای احراز هویت سجام مادربزرگم مشکل داشتیم چون توانایی مراجعه حضوری نداشت. جادوگر امیران بسیار روان کار را پیش برد و خیلی راحت اسکن‌ها را آپلود کردیم.", rating: 5 },
                    { name: "علی راد", role: "کارآفرین نوپا", text: "ثبت شرکت با مسئولیت محدود معمولاً دوندگی‌های اداری طاقت‌فرسایی دارد. کارشناسان ثبتی امیران صفر تا صد کار و روزنامه رسمی ما را تمام آنلاین ردیف کردند.", rating: 5 }
                  ].map((t, idx) => (
                    <div key={idx} className="bg-[#fafafa] p-6 rounded-2xl border border-gray-100/80 space-y-4">
                      <div className="flex gap-1 text-amber-500">
                        {Array.from({ length: t.rating }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-current" />)}
                      </div>
                      <p className="text-xs text-gray-500 leading-relaxed italic">" {t.text} "</p>
                      <div className="border-t border-gray-100/60 pt-3">
                        <p className="text-xs font-bold text-gray-800">{t.name}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">{t.role}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

          </div>
        )}

        {activeView === 'service-detail' && selectedService && (
          <ServiceDetail
            service={selectedService}
            onBack={() => { setActiveView('home'); setSelectedService(null); }}
            onStartRequest={handleStartRequestWizard}
            isLoggedIn={currentUser !== null}
            onOpenAuth={() => setShowAuthModal(true)}
          />
        )}

        {activeView === 'request-wizard' && selectedService && currentUser && (
          <RequestWizard
            service={selectedService}
            currentUser={currentUser}
            onBack={() => { setActiveView('service-detail'); }}
            onFinish={() => { setActiveView('dashboard'); setSelectedService(null); refreshRequests(); }}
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
            <h3 className="text-white text-base font-black">سامانه ملی اداری امیران</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              اولین پلتفرم بومی و تمام‌الکترونیکی برون‌سپاری خدمات اداری، ثبتی و دولتی در ایران مجهز به سیستم احراز هویت الکترونیکی و مشاوره تخصصی کارشناسان حقوقی.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-white text-xs font-bold">لینک‌های دسترسی سریع</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><button onClick={() => { setActiveView('home'); setSelectedService(null); }} className="hover:text-white transition-colors">کاتالوگ خدمات</button></li>
              <li><a href="#how-it-works" className="hover:text-white transition-colors">راهنمای مراحل کار</a></li>
              <li><a href="#services-catalog" className="hover:text-white transition-colors">تعرفه و زمان انجام</a></li>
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
          <p>© {formatNumber("1405")} کلیه حقوق مادی و معنوی این پلتفرم متعلق به سامانه ملی «امیران» می‌باشد.</p>
          <div className="flex gap-4">
            <span>قوانین و مقررات پلتفرم</span>
            <span>حریم خصوصی کاربران</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
