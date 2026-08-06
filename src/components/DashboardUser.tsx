import React, { useState, useEffect } from 'react';
import { ServiceRequest, Service, Message, UploadedFile, User } from '../types.js';
import ChatBox from './ChatBox.js';
import { 
  Clock, Eye, MessageSquare, CheckCircle2, FileText, AlertTriangle, ArrowRight, 
  ClipboardList, Sparkles, UserCheck, CreditCard, LayoutDashboard, FolderOpen, 
  Bot, ShieldCheck, User as UserIcon, Send, CheckCircle, Trash, Download, Plus, 
  Sparkle, AlertCircle, RefreshCw
} from 'lucide-react';
import { formatPrice } from '../utils/jalali.js';

interface DashboardUserProps {
  currentUser: User;
  requests: ServiceRequest[];
  services: Service[];
  onSendMessage: (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => void;
  onRefreshRequests: () => void;
}

export default function DashboardUser({ currentUser, requests, services, onSendMessage, onRefreshRequests }: DashboardUserProps) {
  // Navigation State
  const [activeMenu, setActiveMenu] = useState<'overview' | 'cases' | 'vault' | 'profile'>('overview');
  const [selectedReq, setSelectedReq] = useState<ServiceRequest | null>(null);

  // Document Vault State
  const [vaultFiles, setVaultFiles] = useState<Array<{ id: string, name: string, size: string, uploadedAt: string, status: string, serviceTitle: string }>>([]);

  // Profile editable details
  const [profileData, setProfileData] = useState({
    firstName: currentUser.firstName,
    lastName: currentUser.lastName,
    nationalId: '0019283746', // Mock default
    mobile: currentUser.phoneNumber || '09123456789',
    postalCode: '1439208311',
    address: 'تهران، خیابان ولیعصر، نرسیده به میدان ونک، کوچه شقایق، پلاک ۴'
  });
  const [isProfileSaved, setIsProfileSaved] = useState(false);

  // Filter requests belonging to current user
  const userRequests = requests.filter((r) => r.customerId === currentUser.id);

  // Auto-generate Vault Files on load from user requests
  useEffect(() => {
    const list: typeof vaultFiles = [];
    userRequests.forEach(req => {
      const sTitle = services.find(s => s.id === req.serviceId)?.title || "خدمت عمومی";
      req.documents.forEach(doc => {
        list.push({
          id: doc.id,
          name: doc.name,
          size: doc.size,
          uploadedAt: req.created_at,
          status: doc.status,
          serviceTitle: sTitle
        });
      });
    });
    // Add couple of mock default verified documents to make it rich
    if (list.length === 0) {
      list.push(
        { id: 'd-1', name: 'کارت ملی هوشمند - رویه اول.jpg', size: '1.2 MB', uploadedAt: '۱۴۰۲/۱۲/۰۵', status: 'approved', serviceTitle: 'بایگانی عمومی' },
        { id: 'd-2', name: 'برگ سبز خودرو پژو ۲۰۷.pdf', size: '4.5 MB', uploadedAt: '۱۴۰۲/۱۲/۱۰', status: 'approved', serviceTitle: 'بایگانی عمومی' }
      );
    }
    setVaultFiles(list);
  }, [requests]);

  const getServiceTitle = (id: string) => {
    return services.find((s) => s.id === id)?.title || "خدمت عمومی";
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <span className="status-pill status-success">تکمیل شده</span>;
      case 'in_progress':
        return <span className="status-pill status-progress">در حال انجام</span>;
      case 'under_review':
        return <span className="status-pill status-progress">بررسی مدارک</span>;
      case 'waiting_for_documents':
        return <span className="status-pill status-waiting">نیاز به اصلاح مدارک</span>;
      case 'pending':
        return <span className="status-pill status-pending">منتظر پرداخت</span>;
      default:
        return <span className="status-pill status-waiting">{status}</span>;
    }
  };

  const activeRequests = userRequests.filter(r => r.status !== 'completed' && r.status !== 'rejected' && r.status !== 'cancelled');
  const completedRequests = userRequests.filter(r => r.status === 'completed');

  // Vault upload simulator
  const handleVaultUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const newFile = {
        id: 'val-' + Date.now(),
        name: file.name,
        size: (file.size / (1024 * 1024)).toFixed(1) + ' MB',
        uploadedAt: 'امروز',
        status: 'approved',
        serviceTitle: 'بایگانی من'
      };
      setVaultFiles(prev => [newFile, ...prev]);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 rtl-dir text-right animate-fade-in">
      
      {/* Header Profile Title section */}
      <div className="mb-8 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-purple-50 text-[#9c27b0] rounded-2xl flex items-center justify-center font-bold text-lg border border-purple-100">
            {currentUser.firstName[0]}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-slate-800">{currentUser.firstName} {currentUser.lastName}</h1>
              <span className="bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-100 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>هویت احراز شده</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">به پرتال کارگزاری ملی ثبتی و اداری خوش آمدید • شماره عضویت: AM-{currentUser.id}</p>
          </div>
        </div>
        
        {/* Quick Sync */}
        <button
          onClick={onRefreshRequests}
          className="px-4 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-100 rounded-xl text-xs font-bold text-slate-600 transition-all flex items-center gap-1.5 cursor-pointer self-stretch md:self-auto justify-center"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>بروزرسانی وضعیت کارتابل</span>
        </button>
      </div>

      {/* Main Grid: Sidebar Menu + Tab Contents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Sidebar Navigation */}
        <div className="lg:col-span-3 space-y-2 bg-white p-4 rounded-3xl border border-slate-100 shadow-sm">
          <span className="text-[10px] font-bold text-slate-400 px-3 uppercase tracking-wider block mb-3">منوی کاربری</span>
          {[
            { id: 'overview', label: 'داشبورد کاربری (Overview)', icon: LayoutDashboard },
            { id: 'cases', label: 'کارتابل پرونده‌های من', icon: FolderOpen, count: userRequests.length },
            { id: 'vault', label: 'بایگانی مدارک الکترونیک', icon: FileText },
            { id: 'profile', label: 'اطلاعات هویتی و آدرس', icon: UserIcon }
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeMenu === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveMenu(item.id as any);
                  setSelectedReq(null); // Clear selected request drilldown
                }}
                className={`w-full px-4 py-3 text-xs font-bold rounded-xl transition-all flex items-center justify-between cursor-pointer
                  ${isCurrent 
                    ? 'bg-[#9c27b0] text-white shadow-md shadow-purple-900/15' 
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }
                `}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4.5 h-4.5 shrink-0" />
                  <span>{item.label}</span>
                </div>
                
                {/* Count badge */}
                {item.count !== undefined && item.count > 0 && (
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold 
                    ${isCurrent ? 'bg-purple-700 text-white' : 'bg-slate-100 text-slate-600'}
                  `}>
                    {item.count}
                  </span>
                )}


              </button>
            );
          })}
        </div>

        {/* Tab content area */}
        <div className="lg:col-span-9">
          
          {/* Sub-state logic: If they are viewing request details */}
          {selectedReq ? (
            <div className="space-y-6">
              <button
                onClick={() => setSelectedReq(null)}
                className="inline-flex items-center gap-1.5 text-xs text-[#9c27b0] hover:text-purple-800 font-bold transition-colors cursor-pointer bg-purple-50 px-3 py-1.5 rounded-lg border border-purple-100"
              >
                <ArrowRight className="w-4 h-4" />
                <span>بازگشت به لیست پرونده‌ها</span>
              </button>

              {/* Request Detail Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Left Column: Timeline, Docs */}
                <div className="lg:col-span-7 space-y-6">
                  
                  {/* Header Box */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] text-slate-400 font-mono">کد رهگیری پرونده: {selectedReq.trackingCode}</span>
                        <h2 className="text-base font-black text-slate-800 mt-1">{getServiceTitle(selectedReq.serviceId)}</h2>
                      </div>
                      {getStatusBadge(selectedReq.status)}
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs text-slate-500 border-t border-slate-100 pt-4 font-semibold">
                      <div>تاریخ ثبت پرونده: <strong className="text-slate-700">{selectedReq.created_at}</strong></div>
                      <div>آخرین آپدیت کارشناس: <strong className="text-slate-700">{selectedReq.updated_at}</strong></div>
                    </div>
                  </div>

                  {/* Form fields */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                    <h3 className="text-xs font-black text-slate-800 flex items-center gap-2">
                      <ClipboardList className="w-4.5 h-4.5 text-[#9c27b0]" />
                      <span>مشخصات ثبت شده در فرم خدمات</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50/50 p-4 rounded-xl border border-slate-100/60 font-semibold">
                      {Object.entries(selectedReq.formData).map(([key, value]) => (
                        <div key={key} className="flex justify-between p-1.5 border-b border-slate-100 last:border-b-0">
                          <span className="text-slate-400">{key}:</span>
                          <span className="font-bold text-slate-800" dir="ltr">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Documents with correct feedback */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                    <h3 className="text-xs font-black text-slate-800">وضعیت تایید مدارک ارسالی</h3>
                    <div className="space-y-3">
                      {selectedReq.documents.map((doc) => (
                        <div key={doc.id} className="flex justify-between items-center p-3.5 bg-slate-50/50 border border-slate-100 rounded-xl text-xs">
                          <div className="flex items-center gap-3">
                            <FileText className="w-5 h-5 text-slate-400 shrink-0" />
                            <div>
                              <p className="font-bold text-slate-800 max-w-[200px] truncate" dir="ltr">{doc.name}</p>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">{doc.size}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-4">
                            {doc.status === 'approved' ? (
                              <span className="text-[10px] font-black bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded border border-emerald-100">تایید شده</span>
                            ) : doc.status === 'rejected' ? (
                              <div className="text-right space-y-0.5">
                                <span className="text-[10px] font-black bg-red-50 text-red-600 px-2 py-0.5 rounded border border-red-100">نیاز به اصلاح</span>
                                {doc.feedback && <p className="text-[9px] text-red-500 font-bold">{doc.feedback}</p>}
                              </div>
                            ) : (
                              <span className="text-[10px] font-black bg-yellow-50 text-yellow-600 px-2 py-0.5 rounded border border-yellow-100">در انتظار بررسی</span>
                            )}

                            <a
                              href="#"
                              onClick={(e) => { e.preventDefault(); alert("دانلود فایل ایمن با موفقیت شبیه‌سازی شد"); }}
                              className="text-xs text-[#9c27b0] hover:underline font-bold"
                            >
                              مشاهده فایل
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Timeline */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                    <h3 className="text-xs font-black text-slate-800">مراحل زمانبندی و تاییدات فیزیکی</h3>
                    <div className="space-y-6 relative border-r-2 border-slate-100 pr-5 mr-3">
                      {selectedReq.timeline.map((event) => (
                        <div key={event.id} className="relative">
                          {/* Node Dot */}
                          <span className="absolute -right-[27px] top-1 w-3 h-3 rounded-full bg-[#9c27b0] border-2 border-white ring-4 ring-purple-50"></span>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                              <span>{event.title}</span>
                              <span className="text-[10px] text-slate-400 font-medium font-mono">{event.timestamp}</span>
                            </div>
                            <p className="text-[11px] text-slate-400 leading-normal font-medium">{event.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>

                {/* Right Column: Chatbox */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-3">
                    <div className="w-10 h-10 bg-purple-50 text-[#9c27b0] rounded-full flex items-center justify-center border border-purple-100">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">کارشناس پرونده: علیرضا محسنی</h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">اپراتور ارشد و مشاور رسمی کارگزاری</p>
                    </div>
                  </div>

                  <ChatBox
                    messages={selectedReq.messages}
                    currentUserId={currentUser.id}
                    currentUserRole={currentUser.role}
                    currentUserName={`${currentUser.firstName} ${currentUser.lastName}`}
                    onSendMessage={(content, attName, attUrl) => onSendMessage(selectedReq.id, content, attName, attUrl)}
                  />
                </div>

              </div>
            </div>
          ) : (
            /* Standard Tabs content */
            <div className="space-y-6">
              
              {/* MENU 1: OVERVIEW */}
              {activeMenu === 'overview' && (
                <div className="space-y-6">
                  
                  {/* Stats Counter Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4">
                      <div className="w-12 h-12 bg-purple-50 text-[#9c27b0] rounded-2xl flex items-center justify-center border border-purple-100">
                        <FolderOpen className="w-6 h-6" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block">کل پرونده‌های ثبت شده</span>
                        <p className="text-lg font-black text-slate-800 mt-0.5">{userRequests.length} پرونده</p>
                      </div>
                    </div>

                    <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4">
                      <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center border border-amber-100">
                        <Clock className="w-6 h-6" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block">درخواست‌های در جریان</span>
                        <p className="text-lg font-black text-slate-800 mt-0.5">{activeRequests.length} مورد</p>
                      </div>
                    </div>

                    <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4">
                      <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center border border-emerald-100">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block">پرونده‌های تکمیل شده</span>
                        <p className="text-lg font-black text-slate-800 mt-0.5">{completedRequests.length} پرونده</p>
                      </div>
                    </div>
                  </div>

                  {/* Layout split: profile checklist on left, active requests on right */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    
                    {/* Active Requests overview summary */}
                    <div className="md:col-span-7 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                      <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                        <FolderOpen className="w-4.5 h-4.5 text-[#9c27b0]" />
                        <span>آخرین درخواست‌های در جریان</span>
                      </h3>
                      
                      {activeRequests.length === 0 ? (
                        <div className="text-center py-10 bg-slate-50 rounded-2xl text-xs text-slate-400 font-semibold">
                          هیچ پرونده فعالی در جریان نیست. برای ثبت فوری مدارک به کاتالوگ خدمات مراجعه کنید.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {activeRequests.slice(0, 3).map((req) => (
                            <div key={req.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-2xl border border-slate-100">
                              <div>
                                <span className="text-[9px] text-slate-400 font-mono">کد: {req.trackingCode}</span>
                                <h4 className="text-xs font-black text-slate-800">{getServiceTitle(req.serviceId)}</h4>
                              </div>
                              <div className="flex items-center gap-3">
                                {getStatusBadge(req.status)}
                                <button
                                  onClick={() => {
                                    setSelectedReq(req);
                                    setActiveMenu('cases');
                                  }}
                                  className="p-1.5 bg-white hover:bg-purple-50 hover:text-[#9c27b0] rounded-lg border border-slate-100 transition-all cursor-pointer"
                                  title="پیگیری"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Verification Checklist card */}
                    <div className="md:col-span-5 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                      <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                        <UserCheck className="w-4.5 h-4.5 text-[#9c27b0]" />
                        <span>تکمیل حساب کاربری</span>
                      </h3>
                      
                      {/* Circle progress bar */}
                      <div className="flex items-center gap-4 pb-2 border-b border-slate-100">
                        <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
                          <div className="absolute inset-0 rounded-full border-4 border-slate-100"></div>
                          <div className="absolute inset-0 rounded-full border-4 border-[#9c27b0] border-t-transparent border-l-transparent"></div>
                          <span className="text-[10px] font-black text-slate-800">۷۵٪</span>
                        </div>
                        <div>
                          <p className="text-xs font-black text-slate-800">احراز اصالت هویت</p>
                          <p className="text-[10px] text-slate-400">کد ملی و شماره موبایل تایید شد.</p>
                        </div>
                      </div>

                      {/* Checklist items */}
                      <div className="space-y-2.5 text-xs font-semibold">
                        <div className="flex items-center gap-2 text-emerald-600">
                          <CheckCircle className="w-4 h-4 text-emerald-500" />
                          <span>تایید شماره همراه از شاهکار</span>
                        </div>
                        <div className="flex items-center gap-2 text-emerald-600">
                          <CheckCircle className="w-4 h-4 text-emerald-500" />
                          <span>استعلام ثبت احوال از پایگاه داده</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-500">
                          <Clock className="w-4 h-4 text-slate-300" />
                          <span>ثبت کد پستی معتبر محل سکونت</span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-400 line-through">
                          <Clock className="w-4 h-4 text-slate-300" />
                          <span>بارگذاری تصویر کارت ملی</span>
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Consultation / Help Desk Quick Tips */}
                  <div className="bg-purple-50/50 rounded-3xl border border-purple-100/50 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-purple-100 text-[#9c27b0] rounded-xl flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-800">آیا نیاز به راهنمایی در مورد قوانین ثبتی یا مدارک دارید؟</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">کارشناسان حقوقی و اپراتورهای ارشد پلتفرم امیران در تمام مراحل پیگیری پرونده آماده راهنمایی و پاسخگویی به پیام‌های شما هستند.</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveMenu('cases')}
                      className="px-4 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white font-bold rounded-xl text-xs transition-all cursor-pointer shadow-md shadow-purple-900/10 shrink-0"
                    >
                      مشاهده و پیگیری پرونده‌ها
                    </button>
                  </div>

                </div>
              )}

              {/* MENU 2: CASES CARTEBLE */}
              {activeMenu === 'cases' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                    <div>
                      <h2 className="text-base font-black text-slate-800">صندوق کارتابل پرونده‌های ثبتی</h2>
                      <p className="text-xs text-slate-400 mt-0.5">لیست کل پرونده‌های واگذاری شده شما به کارگزاران پلتفرم امیران.</p>
                    </div>
                  </div>

                  {userRequests.length === 0 ? (
                    <div className="text-center py-16 bg-white rounded-3xl border border-slate-100 space-y-4">
                      <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto border border-slate-100">
                        <FolderOpen className="w-6 h-6" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-800">پرونده‌ای ثبت نشده است</h3>
                      <p className="text-xs text-slate-400">برای برون‌سپاری فرآیند‌های اداری خود، یکی از سرویس‌ها را از کاتالوگ صفحه اصلی آغاز کنید.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {userRequests.map((req) => (
                        <div
                          key={req.id}
                          className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between h-56 hover:shadow-md transition-all"
                        >
                          <div className="space-y-4">
                            <div className="flex justify-between items-start">
                              <div>
                                <span className="text-[9px] text-slate-400 font-mono">کد رهگیری: {req.trackingCode}</span>
                                <h3 className="text-xs font-black text-slate-800 mt-0.5">{getServiceTitle(req.serviceId)}</h3>
                              </div>
                              {getStatusBadge(req.status)}
                            </div>

                            <div className="flex justify-between text-[11px] text-slate-400 font-semibold">
                              <span>کل مبلغ پرداختی: <strong>{formatPrice(req.invoice?.amount || 0)}</strong></span>
                              <span>بروزرسانی: <strong>{req.updated_at}</strong></span>
                            </div>
                          </div>

                          <div className="pt-4 border-t border-slate-100 flex justify-between items-center">
                            <button
                              onClick={() => setSelectedReq(req)}
                              className="px-4 py-2 bg-slate-50 hover:bg-purple-50 hover:text-[#9c27b0] text-slate-600 rounded-xl text-xs font-bold border border-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                              <span>بررسی و پیگیری زنده</span>
                            </button>

                            {req.messages.length > 0 && (
                              <span className="px-2 py-0.5 rounded bg-purple-50 text-[#9c27b0] text-[10px] font-bold border border-purple-100">
                                {req.messages.length} پیام فعال
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* MENU 4: VAULT FILE ARCHIVE */}
              {activeMenu === 'vault' && (
                <div className="space-y-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h2 className="text-base font-black text-slate-800">صندوق بایگانی مدارک من</h2>
                      <p className="text-xs text-slate-400 mt-0.5">کل مدارک هویتی و ثبتی که برای بررسی ارسال کرده‌اید یا خروجی‌های دولتی نهایی.</p>
                    </div>

                    {/* Upload File trigger */}
                    <label className="px-4 py-2.5 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-purple-900/15">
                      <Plus className="w-4 h-4" />
                      <span>بارگذاری سند جدید</span>
                      <input
                        type="file"
                        onChange={handleVaultUpload}
                        className="hidden"
                        accept=".pdf,.jpg,.jpeg,.png"
                      />
                    </label>
                  </div>

                  {/* Documents table representation */}
                  <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-slate-50 text-slate-400 font-bold border-b border-slate-100">
                          <tr>
                            <th className="p-4">عنوان فایل</th>
                            <th className="p-4">حجم فایل</th>
                            <th className="p-4">مربوط به خدمت پرونده</th>
                            <th className="p-4">تاریخ بارگذاری</th>
                            <th className="p-4">وضعیت اصالت سند</th>
                            <th className="p-4">عملیات دانلود</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                          {vaultFiles.map((f, idx) => (
                            <tr key={f.id || idx} className="hover:bg-slate-50/50">
                              <td className="p-4 flex items-center gap-2.5">
                                <FileText className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                                <span className="max-w-[150px] truncate" dir="ltr">{f.name}</span>
                              </td>
                              <td className="p-4 font-mono text-slate-500">{f.size}</td>
                              <td className="p-4">{f.serviceTitle}</td>
                              <td className="p-4 text-slate-500">{f.uploadedAt}</td>
                              <td className="p-4">
                                {f.status === 'approved' ? (
                                  <span className="text-[10px] font-bold bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded border border-emerald-100">اصالت تایید شده</span>
                                ) : (
                                  <span className="text-[10px] font-bold bg-yellow-50 text-yellow-600 px-2 py-0.5 rounded border border-yellow-100">در حال ارزیابی</span>
                                )}
                              </td>
                              <td className="p-4">
                                <button
                                  onClick={() => alert("دانلود فایل با موفقیت شبیه‌سازی شد")}
                                  className="text-[#9c27b0] hover:text-purple-800 hover:underline flex items-center gap-1 cursor-pointer font-bold"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>دانلود</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* MENU 5: USER PROFILE */}
              {activeMenu === 'profile' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-base font-black text-slate-800">اطلاعات کاربری و آدرس محل سکونت</h2>
                    <p className="text-xs text-slate-400 mt-0.5">این مشخصات هویتی به صورت آنلاین برای صحت‌سنجی تمامی درخواست‌های اداری ثبت شده استفاده می‌شود.</p>
                  </div>

                  <form onSubmit={(e) => { e.preventDefault(); setIsProfileSaved(true); setTimeout(() => setIsProfileSaved(false), 3000); }} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-6">
                    {isProfileSaved && (
                      <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 p-4 rounded-xl text-xs font-bold flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-emerald-500" />
                        <span>مشخصات کاربری شما با موفقیت ذخیره و در هسته ثبت احوال سنک شد.</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      <div className="space-y-1.5 text-right">
                        <label className="text-[10px] font-bold text-slate-400">نام کوچک (فارسی):</label>
                        <input
                          type="text"
                          value={profileData.firstName}
                          onChange={(e) => setProfileData(prev => ({ ...prev, firstName: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-800"
                        />
                      </div>

                      <div className="space-y-1.5 text-right">
                        <label className="text-[10px] font-bold text-slate-400">نام خانوادگی (فارسی):</label>
                        <input
                          type="text"
                          value={profileData.lastName}
                          onChange={(e) => setProfileData(prev => ({ ...prev, lastName: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-800"
                        />
                      </div>

                      <div className="space-y-1.5 text-right">
                        <label className="text-[10px] font-bold text-slate-400">شماره ملی ده رقمی:</label>
                        <input
                          type="text"
                          value={profileData.nationalId}
                          onChange={(e) => setProfileData(prev => ({ ...prev, nationalId: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-800 font-mono"
                        />
                      </div>

                      <div className="space-y-1.5 text-right">
                        <label className="text-[10px] font-bold text-slate-400">تلفن همراه فعال (با تطابق کد ملی):</label>
                        <input
                          type="text"
                          value={profileData.mobile}
                          onChange={(e) => setProfileData(prev => ({ ...prev, mobile: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-800 font-mono"
                        />
                      </div>

                      <div className="space-y-1.5 text-right sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-400">کد پستی ده رقمی محل سکونت:</label>
                        <input
                          type="text"
                          value={profileData.postalCode}
                          onChange={(e) => setProfileData(prev => ({ ...prev, postalCode: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-800 font-mono"
                        />
                      </div>

                      <div className="space-y-1.5 text-right sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-400">نشانی پستی دقیق محل دریافت مدارک فیزیکی:</label>
                        <textarea
                          rows={3}
                          value={profileData.address}
                          onChange={(e) => setProfileData(prev => ({ ...prev, address: e.target.value }))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-800 leading-relaxed"
                        />
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex justify-end">
                      <button
                        type="submit"
                        className="px-6 py-3 bg-[#9c27b0] hover:bg-purple-800 text-white font-bold rounded-xl text-xs transition-all cursor-pointer shadow-md shadow-purple-900/15"
                      >
                        ذخیره و ثبت در سامانه کارگزاری
                      </button>
                    </div>
                  </form>
                </div>
              )}

            </div>
          )}

        </div>

      </div>

    </div>
  );
}
