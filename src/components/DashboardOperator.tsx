import { getRequestStatusLabel } from '../utils/requestStatus';
import { documentTitle, readableFileName, visibleRequestFields } from '../lib/document-display';
import React, { useState, useEffect, useMemo } from 'react';
import { ServiceRequest, Service, Message, UploadedFile, User } from '../types.js';
import ChatBox from './ChatBox.js';
import FileUploader from './FileUploader';
import { DueControl, CustomerCases } from './DueControl';
import { 
  Eye, ArrowRight, ClipboardList, CheckCircle2, ShieldAlert, FolderOpen, 
  Send, Upload, FileText, Check, X, CheckSquare, MessageSquare, Search, 
  Star, Award, ThumbsUp, AlertTriangle, Clock, Filter, UserCheck, 
  Download, RefreshCw, Sparkles, Building, ChevronRight, MessageCircle
} from 'lucide-react';
import { formatPrice, formatNumber, formatPhoneNumber } from '../utils/jalali.js';

interface DashboardOperatorProps {
  requests: ServiceRequest[];
  services: Service[];
  currentUser: User;
  onUpdateStatus: (
    requestId: string,
    payload: { 
      status: string;
      operatorId?: string;
      dueAt?: string | null;
      messageText?: string; 
      documentApprovals?: Record<string, { status: 'approved' | 'rejected'; feedback?: string }>; 
      resultFile?: { 
        name: string; 
        url: string; 
        fileType: string; 
        size: string;
        certNumber?: string;
        documentType?: string;
      } 
    }
  ) => void;
  onSendMessage: (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => void;
}

const COMMON_REJECTION_REASONS = [
  "تصویر ارسالی تار یا ناخوانا است",
  "تاریخ اعتبار مدرک هویتی منقضی شده است",
  "صفحات تکمیلی سند بارگذاری نشده است",
  "امضا یا مهر مدرک با اطلاعات متقاضی مغایرت دارد",
  "فایل اسکن شده دارای برش‌خوردگی حاشیه است"
];

const FINAL_DOC_TYPES = [
  "گواهی رسمی با مهر دیجیتال پیشخوان",
  "برگه استعلام رسمی ثبتی و هویتی",
  "اساسنامه و آگهی روزنامه رسمی",
  "پروانه و کارت بازرگانی / سجام",
  "سند تاییدیه کد پستی و اماکن"
];

export default function DashboardOperator({ requests, services, currentUser, onUpdateStatus, onSendMessage }: DashboardOperatorProps) {
  const [selectedReq, setSelectedReq] = useState<ServiceRequest | null>(null);
  const [activeMainTab, setActiveMainTab] = useState<'cases' | 'reviews'>('cases');
  const [activeStatusTab, setActiveStatusTab] = useState<'all' | 'pending' | 'processing' | 'completed'>('all');
  const [viewScope, setViewScope] = useState<'assigned' | 'unassigned' | 'my_orders' | 'all'>('assigned');
  
  // Search and Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('all');

  // Status changes options
  const [nextStatus, setNextStatus] = useState('');
  const [statusError, setStatusError] = useState(false);
  const [operatorMsg, setOperatorMsg] = useState('');
  const [feedbackList, setFeedbackList] = useState<Record<string, { status: 'approved' | 'rejected'; feedback?: string }>>({});
  
  // File results attachment & Final Document Generation
  const [resultFile, setResultFile] = useState<{ name: string; url: string; fileType: string; size: string } | null>(null);
  const [uploadingResult, setUploadingResult] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resultCertNumber, setResultCertNumber] = useState('');
  const [resultDocType, setResultDocType] = useState(FINAL_DOC_TYPES[0]);
  const [isApplying, setIsApplying] = useState(false);
  const [dueAt, setDueAt] = useState<string | null | undefined>(undefined);
  // The status list offers these; the current one is preselected so a save that
  // only adds a message or reviews documents works on the first click.
  const STATUS_CHOICES = ['pending', 'under_review', 'in_progress', 'waiting_for_documents', 'completed', 'rejected'];
  const presetStatus = (s?: string) => (s && STATUS_CHOICES.includes(s) ? s : '');

  useEffect(() => {
    setResultFile(null);
    setNextStatus(presetStatus(selectedReq?.status));
    setDueAt(undefined);
    setStatusError(false);
    setOperatorMsg('');
    setResultCertNumber('');
    setFeedbackList({});
    setActionError(null);
  }, [selectedReq?.id]);

  // Sync selectedReq when requests list is updated (e.g. chat message sent or received)
  useEffect(() => {
    if (selectedReq) {
      const updated = requests.find((r) => r.id === selectedReq.id);
      if (updated) {
        setSelectedReq(updated);
      }
    }
  }, [requests]);

  const getServiceTitle = (id: string) => {
    return services.find((s) => s.id === id)?.title || "خدمت عمومی";
  };

  // Calculate Operator Performance & Reviews Statistics
  const { avgRating, totalReviews, reviewedRequests } = useMemo(() => {
    const withReviews = requests.filter(r => r.review && r.review.rating > 0);
    const count = withReviews.length;
    // No reviews yet => no rating. Never show a placeholder score as if it were real.
    if (count === 0) return { avgRating: null as number | null, totalReviews: 0, reviewedRequests: [] };
    const sum = withReviews.reduce((acc, curr) => acc + (curr.review?.rating || 5), 0);
    const avg = Number((sum / count).toFixed(1));
    return { avgRating: avg, totalReviews: count, reviewedRequests: withReviews };
  }, [requests]);

  // Filter requests based on scope, search, and service
  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      // Scope Filter
      if (viewScope === 'my_orders') {
        const isMyOrder = r.customerId === currentUser.id || r.customerPhone === currentUser.phoneNumber;
        if (!isMyOrder) return false;
      } else if (viewScope === 'assigned') {
        const isAssignedToMe = r.operatorId === currentUser.id;
        if (!isAssignedToMe) return false;
      } else if (viewScope === 'unassigned') {
        if (r.operatorId || !['pending', 'under_review', 'waiting_for_documents', 'in_progress'].includes(r.status)) return false;
      }

      // Status Tab Filter
      if (activeStatusTab === 'pending') {
        if (!['under_review', 'waiting_for_documents', 'pending'].includes(r.status)) return false;
      } else if (activeStatusTab === 'processing') {
        if (r.status !== 'in_progress') return false;
      } else if (activeStatusTab === 'completed') {
        if (r.status !== 'completed') return false;
      }

      // Service Category Filter
      if (selectedServiceId !== 'all' && r.serviceId !== selectedServiceId) {
        return false;
      }

      // Text Search Filter
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesCode = r.trackingCode.toLowerCase().includes(term);
        const matchesName = r.customerName.toLowerCase().includes(term);
        const matchesPhone = r.customerPhone.includes(term);
        const matchesService = getServiceTitle(r.serviceId).toLowerCase().includes(term);
        if (!matchesCode && !matchesName && !matchesPhone && !matchesService) return false;
      }

      return true;
    });
  }, [requests, viewScope, activeStatusTab, selectedServiceId, searchTerm, currentUser]);

  const handleDocumentAction = (docId: string, status: 'approved' | 'rejected', feedback?: string) => {
    setFeedbackList((prev) => ({
      ...prev,
      [docId]: { status, feedback: feedback || prev[docId]?.feedback }
    }));
  };

  const handleDocumentFeedbackChange = (docId: string, text: string) => {
    setFeedbackList((prev) => ({
      ...prev,
      [docId]: { ...prev[docId], feedback: text }
    }));
  };

  const handleApplyChanges = async () => {
    if (!selectedReq || isApplying || uploadingResult) return;
    if (!nextStatus) {
      setStatusError(true);
      document.getElementById('operator-request-status')?.focus();
      return;
    }
    setIsApplying(true);
    
    const resultPayload: Parameters<DashboardOperatorProps['onUpdateStatus']>[1] = { status: nextStatus };
    if (operatorMsg) resultPayload.messageText = operatorMsg;
    if (Object.keys(feedbackList).length > 0) resultPayload.documentApprovals = feedbackList;
    if (dueAt !== undefined) resultPayload.dueAt = dueAt;
    
    // Responsibility is accepted explicitly using the ownership action.

    if (resultFile) {
      resultPayload.resultFile = {
        ...resultFile,
        ...(resultCertNumber ? { certNumber: resultCertNumber } : {}),
        documentType: resultDocType
      };
    }
    setActionError(null);
    try {
      await onUpdateStatus(selectedReq.id, resultPayload);
      
      // Reset local fields (the status stays on what was just saved)
      setDueAt(undefined);
      setOperatorMsg('');
      setResultFile(null);
      setResultCertNumber('');
      setFeedbackList({});
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'ثبت تغییرات انجام نشد.');
    } finally {
      setIsApplying(false);
    }
  };

  // Quick Take Ownership
  const handleAssignToMe = async () => {
    if (!selectedReq || isApplying || selectedReq.operatorId || ['completed', 'rejected', 'cancelled'].includes(selectedReq.status)) return;
    setIsApplying(true);
    setActionError(null);
    try { await onUpdateStatus(selectedReq.id, {
      operatorId: currentUser.id,
      status: 'in_progress',
      messageText: `پرونده توسط کارشناس ${currentUser.firstName} ${currentUser.lastName} در دست اقدام و پیگیری تخصصی قرار گرفت.`
    });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'پذیرش پرونده انجام نشد.');
    } finally { setIsApplying(false); }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 rtl-dir text-right animate-fade-in font-sans">
      
      {/* TOP HEADER: OPERATOR PROFILE & CSAT STATS */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl mb-8 border border-purple-900/30">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-purple-600/30 border border-purple-400/40 flex items-center justify-center text-purple-300 shadow-inner">
              <Award className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black">{currentUser.firstName} {currentUser.lastName}</h1>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[11px] font-bold border border-purple-400/20">
                  کارشناس رسمی سامانه
                </span>
              </div>
              <p className="text-xs text-purple-200/80 mt-1">
                میز کار پیگیری امور اداری، راستی‌آزمایی مدارک هویتی، و صدور اسناد نهایی پیشخوان امیرانت
              </p>
            </div>
          </div>

          {/* Quick CSAT & KPI Badges */}
          <div className="grid grid-cols-3 gap-3 sm:gap-4 text-center">
            <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15">
              <div className="flex items-center justify-center gap-1 text-amber-300 mb-0.5">
                <Star className={`w-4 h-4 ${avgRating === null ? 'text-purple-300/60' : 'fill-amber-300 text-amber-300'}`} />
                <span className="text-base font-black" title={avgRating === null ? 'هنوز امتیازی ثبت نشده است' : undefined}>
                  {avgRating === null ? '—' : avgRating}
                </span>
              </div>
              <span className="text-[11px] text-purple-200 block">
                رضایت مراجعین{totalReviews > 0 ? ` (${totalReviews} نظر)` : ''}
              </span>
            </div>

            <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15">
              <span className="text-base font-black text-emerald-300 block mb-0.5">
                {requests.filter(r => r.status === 'completed').length}
              </span>
              <span className="text-[11px] text-purple-200 block">پرونده‌های مختومه</span>
            </div>

            <div className="bg-white/10 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/15">
              <span className="text-base font-black text-cyan-300 block mb-0.5">
                {requests.filter(r => ['under_review', 'waiting_for_documents', 'in_progress'].includes(r.status)).length}
              </span>
              <span className="text-[11px] text-purple-200 block">پرونده فعال</span>
            </div>
          </div>
        </div>
      </div>

      {/* NAVIGATION TABS: CASES vs REVIEWS */}
      <div className="flex border-b border-slate-200 mb-6 gap-6">
        <button
          onClick={() => { setActiveMainTab('cases'); setSelectedReq(null); }}
          className={`pb-3 text-sm font-black transition-all flex items-center gap-2 cursor-pointer border-b-2 ${
            activeMainTab === 'cases'
              ? 'border-[#9c27b0] text-[#9c27b0]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FolderOpen className="w-4 h-4" />
          <span>رسیدگی به درخواست‌ها</span>
          <span className="bg-purple-100 text-purple-900 text-xs px-2 py-0.5 rounded-full font-mono font-bold">
            {formatNumber(filteredRequests.length)}
          </span>
        </button>

        <button
          onClick={() => { setActiveMainTab('reviews'); setSelectedReq(null); }}
          className={`pb-3 text-sm font-black transition-all flex items-center gap-2 cursor-pointer border-b-2 ${
            activeMainTab === 'reviews'
              ? 'border-[#9c27b0] text-[#9c27b0]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
          <span>نظرات و امتیازهای متقاضیان</span>
          {totalReviews > 0 && (
            <span className="bg-amber-100 text-amber-900 text-xs px-2 py-0.5 rounded-full font-mono font-bold">
              {totalReviews} نظر
            </span>
          )}
        </button>
      </div>

      {/* DETAIL VIEW FOR A SELECTED CASE */}
      {selectedReq ? (
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <button
              onClick={() => setSelectedReq(null)}
              className="inline-flex items-center gap-2 text-xs text-slate-600 hover:text-[#9c27b0] font-bold transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>بازگشت به فهرست پرونده‌ها</span>
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-slate-400 font-mono">کد رهگیری: {selectedReq.trackingCode}</span>
              {!selectedReq.operatorId && !['completed', 'rejected', 'cancelled'].includes(selectedReq.status) && (
                <button
                  type="button"
                  onClick={handleAssignToMe}
                  disabled={isApplying}
                  className="min-h-11 px-3 py-2 bg-purple-100 hover:bg-[#9c27b0] hover:text-white text-[#9c27b0] rounded-xl text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-purple-700"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{isApplying ? 'در حال ثبت…' : 'قبول مسئولیت و شروع رسیدگی'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-purple-200 bg-purple-50 p-4 text-sm text-purple-950 leading-7">
            <p className="font-bold">مسئول رسیدگی: {selectedReq.operatorId === currentUser.id ? 'شما' : selectedReq.operatorId ? 'کارشناس دیگر' : 'هنوز مشخص نشده'}</p>
            {!selectedReq.operatorId && !['completed', 'rejected', 'cancelled'].includes(selectedReq.status) && <p>با «قبول مسئولیت و شروع رسیدگی»، این پرونده به شما سپرده می‌شود و وضعیت آن به «در حال انجام» تغییر می‌کند. باز کردن پرونده به‌تنهایی مسئولیت آن را تغییر نمی‌دهد.</p>}
          </div>

          {/* Customer Rating Box if reviewed */}
          {selectedReq.review && (
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-5 rounded-3xl border border-amber-200 text-amber-950 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 ${star <= (selectedReq.review?.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-black text-amber-900">
                    امتیاز متقاضی ({selectedReq.review.rating} از ۵)
                  </span>
                  <span className="text-[11px] text-amber-700 font-mono">ثبت در {selectedReq.review.created_at}</span>
                </div>
                {selectedReq.review.reviewText && (
                  <p className="text-xs text-amber-900 font-bold leading-relaxed">
                    «{selectedReq.review.reviewText}»
                  </p>
                )}
              </div>
              <div className="flex gap-2 text-xs font-bold text-amber-800 bg-white/80 px-3 py-1.5 rounded-xl border border-amber-200">
                <span>سرعت: {selectedReq.review.speedRating || 5}/۵</span>
                <span>•</span>
                <span>دقت: {selectedReq.review.accuracyRating || 5}/۵</span>
              </div>
            </div>
          )}

          {/* Operator Detail Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Column: Review forms, documents & final certificate */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* Header card info */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-xs text-slate-400 font-mono font-bold block mb-1">
                      شناسه سامانه: {selectedReq.id}
                    </span>
                    <h2 className="text-lg font-black text-slate-900">{getServiceTitle(selectedReq.serviceId)}</h2>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-black bg-purple-100 text-purple-900 border border-purple-200">
                    {selectedReq.status === 'under_review' ? 'در انتظار بررسی مدارک' :
                     selectedReq.status === 'waiting_for_documents' ? 'نیازمند اصلاح مدرک' :
                     selectedReq.status === 'in_progress' ? 'در حال انجام اداری' :
                     selectedReq.status === 'completed' ? 'تکمیل و صادر شده' : getRequestStatusLabel(selectedReq.status)}
                  </span>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-100 font-semibold">
                  <div>
                    <span className="text-slate-400 block mb-1">نام متقاضی:</span>
                    <strong className="text-slate-800 font-black">{selectedReq.customerName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">شماره تماس مستقیم:</span>
                    <strong className="text-slate-800 font-mono inline-block" dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                      {formatPhoneNumber(selectedReq.customerPhone)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-1">هزینه تسویه شده:</span>
                    <strong className="text-emerald-700 font-black">{formatPrice(selectedReq.invoice?.amount || 0)}</strong>
                  </div>
                </div>
              </div>

              <CustomerCases request={selectedReq} requests={requests} serviceTitle={getServiceTitle} onOpen={setSelectedReq} statusLabel={getRequestStatusLabel} />

              {/* Final Result Issued Document Card (If already completed or generated) */}
              {selectedReq.finalDocument && (
                <div className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white p-6 rounded-3xl shadow-md space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                        <Award className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black">سند نهایی صادر شده برای متقاضی</h3>
                        <p className="text-xs text-emerald-100 mt-0.5">شماره ثبت رسمی: {selectedReq.finalDocument.certNumber}</p>
                      </div>
                    </div>
                    <span className="text-[11px] bg-white/20 px-2.5 py-1 rounded-lg font-bold">
                      {selectedReq.finalDocument.documentType}
                    </span>
                  </div>

                  <div className="flex justify-between items-center pt-3 border-t border-white/20 text-xs">
                    <span className="min-w-0 [overflow-wrap:anywhere] font-mono text-emerald-100">فایل: <bdi>{selectedReq.finalDocument.name}</bdi> ({selectedReq.finalDocument.size})</span>
                    <a
                      href="#"
                      onClick={(e) => { e.preventDefault(); alert("دانلود نسخه دیجیتال سند نهایی با مهر امنیتی شبیه‌سازی شد."); }}
                      className="px-3.5 py-1.5 bg-white text-emerald-900 rounded-xl font-black text-xs hover:bg-emerald-50 transition-all flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>دانلود پیش‌نمایش سند</span>
                    </a>
                  </div>
                </div>
              )}

              {/* Submitted Information Table */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-4.5 h-4.5 text-[#9c27b0]" />
                  <span>اطلاعات تکمیلی ثبت شده توسط متقاضی</span>
                </h3>
                <div className="border border-slate-100 rounded-2xl overflow-hidden text-xs">
                  {visibleRequestFields(selectedReq.formData, services.find(service => service.id === selectedReq.serviceId))
                    .map(({ key, label, value }) => (
                      <div key={key} className="grid grid-cols-12 border-b border-slate-100 last:border-b-0">
                        <div className="col-span-4 bg-slate-50/70 p-3 font-bold text-slate-500 border-l border-slate-100">{label}</div>
                        <div className="col-span-8 p-3 text-slate-800 font-semibold" dir="auto">{value}</div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Review & Approve documents list */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                    <FileText className="w-4.5 h-4.5 text-[#9c27b0]" />
                    <span>بررسی اصالت و تایید مدارک بارگذاری شده ({formatNumber(selectedReq.documents.length)} مدرک)</span>
                  </h3>
                </div>

                <div className="space-y-4">
                  {selectedReq.documents.map((doc, index) => {
                    const currentStatus = feedbackList[doc.id]?.status || doc.status;
                    return (
                      <div key={doc.id} className="p-4 bg-slate-50/70 border border-slate-200 rounded-2xl space-y-3">
                        <div className="min-w-0 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 text-xs">
                          <div className="min-w-0 flex-1 flex items-center gap-2.5">
                            <div className="shrink-0 w-8 h-8 rounded-lg bg-purple-50 text-[#9c27b0] flex items-center justify-center border border-purple-100">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-slate-800 block break-words" dir="auto">{documentTitle(doc, index)}</span>
                              <span className="block truncate text-slate-500" dir="auto" title={readableFileName(doc.name)}>{readableFileName(doc.name)}</span>
                              <span className="text-[10px] text-slate-400 font-mono">حجم: {doc.size}</span>
                            </div>
                          </div>
                          
                          <a
                            href="#"
                            onClick={(e) => { e.preventDefault(); alert(`نمایش سند ${doc.name} با فرمت امن باز شد.`); }}
                            className="text-xs text-[#9c27b0] hover:underline font-black bg-purple-50 px-3 py-1.5 rounded-xl border border-purple-200"
                          >
                            مشاهده کیفیت کامل
                          </a>
                        </div>

                        {/* Approval Buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60">
                          <button
                            type="button"
                            onClick={() => handleDocumentAction(doc.id, 'approved')}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                              currentStatus === 'approved'
                                ? 'bg-emerald-600 text-white shadow-xs' 
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-emerald-50 hover:text-emerald-700'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>تایید اصالت مدرک</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDocumentAction(doc.id, 'rejected')}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                              currentStatus === 'rejected'
                                ? 'bg-rose-600 text-white shadow-xs' 
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-700'
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>رد / اعلام نقص مدرک</span>
                          </button>
                        </div>

                        {/* Rejection Feedback with Quick Common Reason Selector */}
                        {currentStatus === 'rejected' && (
                          <div className="pt-2 space-y-2 animate-fade-in bg-rose-50/50 p-3 rounded-xl border border-rose-200">
                            <label className="text-[11px] font-bold text-rose-800 block">علت نقص برای نمایش به متقاضی:</label>
                            
                            {/* Quick reason pills */}
                            <div className="flex flex-wrap gap-1.5">
                              {COMMON_REJECTION_REASONS.map((reason) => (
                                <button
                                  key={reason}
                                  type="button"
                                  onClick={() => handleDocumentFeedbackChange(doc.id, reason)}
                                  className="text-[10px] bg-white text-rose-800 border border-rose-200 px-2.5 py-1 rounded-lg hover:bg-rose-100 transition-colors cursor-pointer"
                                >
                                  + {reason}
                                </button>
                              ))}
                            </div>

                            <input
                              type="text"
                              placeholder="علت نقص را شرح دهید..."
                              value={feedbackList[doc.id]?.feedback || doc.feedback || ''}
                              onChange={(e) => handleDocumentFeedbackChange(doc.id, e.target.value)}
                              className="w-full bg-white border border-rose-300 focus:border-rose-500 outline-none px-3 py-2 rounded-xl text-xs text-slate-800 font-bold"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* Right Column: Status Change Actions, Document Issuance & Live Chat */}
            <div className="lg:col-span-5 space-y-6">
              
              {/* Actions & Status Control Panel */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                    <Sparkles className="w-4.5 h-4.5 text-[#9c27b0]" />
                    <span>جعبه ابزار کارشناسی و صدور سند</span>
                  </h3>
                </div>

                {/* Status Selector */}
                <div className="space-y-1.5">
                  <label htmlFor="operator-request-status" className="text-xs font-bold text-slate-700">وضعیت پرونده (الزامی):</label>
                  <select
                    id="operator-request-status"
                    required
                    aria-invalid={statusError}
                    aria-describedby="operator-request-status-help"
                    value={nextStatus}
                    onChange={(e) => {
                      setNextStatus(e.target.value);
                      setStatusError(!e.target.value);
                    }}
                    onBlur={() => setStatusError(!nextStatus)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-2xl text-xs font-bold text-slate-800"
                  >
                    <option value="" disabled>-- وضعیت پرونده را انتخاب کنید --</option>
                    <option value="pending">در انتظار بررسی (Pending)</option>
                    <option value="under_review">در حال بررسی مدارک (Under Review)</option>
                    <option value="in_progress">در حال انجام (In Progress)</option>
                    <option value="waiting_for_documents">نیاز به اصلاح یا کسری مدرک (Waiting for Documents)</option>
                    <option value="completed">تکمیل پرونده و صدور سند نهایی (Completed)</option>
                    <option value="rejected">رد کل درخواست (Rejected)</option>
                  </select>
                  <p id="operator-request-status-help" role={statusError ? 'alert' : undefined} className={`text-xs ${statusError ? 'text-rose-700' : 'text-slate-500'}`}>
                    {statusError ? 'برای ثبت اقدامات، وضعیت پرونده را انتخاب کنید.' : 'وضعیت فعلی از پیش انتخاب شده است؛ برای ثبت پیام یا بررسی مدارک کافی است یک بار «ثبت اقدامات» را بزنید.'}
                  </p>
                </div>

                <DueControl request={selectedReq} value={dueAt} onChange={setDueAt} />

                {/* Issuance of Final Document Form */}
                {(nextStatus === 'completed' || selectedReq.status === 'completed') && (
                  <div className="space-y-3 p-4 bg-purple-50/70 rounded-2xl border border-purple-200 animate-fade-in text-xs">
                    <div className="flex items-center gap-1.5 text-purple-900 font-black">
                      <Upload className="w-4 h-4 text-[#9c27b0]" />
                      <span>مشخصات سند رسمی نهایی:</span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-600 font-bold">نوع سند صادره:</label>
                      <select
                        value={resultDocType}
                        onChange={(e) => setResultDocType(e.target.value)}
                        className="w-full bg-white border border-purple-200 p-2.5 rounded-xl text-xs font-bold text-slate-800"
                      >
                        {FINAL_DOC_TYPES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>

                    <FileUploader key={selectedReq.id} label="بارگذاری سند نهایی" requiredDocName="نتیجه نهایی"
                      onFileUploaded={setResultFile} onUploadStart={() => setUploadingResult(true)}
                      onUploadEnd={() => setUploadingResult(false)} />

                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-600 font-bold">شماره ثبت / بارکد استعلام دولتی:</label>
                      <input
                        type="text"
                        placeholder="مثال: AMR-948271"
                        value={resultCertNumber}
                        onChange={(e) => setResultCertNumber(e.target.value)}
                        className="w-full bg-white border border-purple-200 outline-none px-3 py-2 rounded-xl text-xs font-mono font-bold"
                      />
                    </div>
                  </div>
                )}

                {/* Send Note message along with change */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700">پیام و توضیحات کارشناسی برای متقاضی:</label>
                  <textarea
                    rows={3}
                    placeholder="اقدامات انجام شده یا راهنمایی برای متقاضی را در اینجا یادداشت کنید..."
                    value={operatorMsg}
                    onChange={(e) => setOperatorMsg(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-2xl text-xs font-bold text-slate-800 leading-relaxed"
                  />
                </div>

                {actionError && <p role="alert" className="text-sm text-rose-700">{actionError}</p>}
                {/* Submit button */}
                <button
                  type="button"
                  disabled={isApplying || uploadingResult}
                  onClick={handleApplyChanges}
                  className="w-full bg-[#9c27b0] hover:bg-purple-800 text-white font-black py-3.5 rounded-2xl shadow-md shadow-purple-900/15 text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isApplying ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>در حال ثبت تغییرات...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>ثبت اقدامات و بروزرسانی پرونده</span>
                    </>
                  )}
                </button>
              </div>

              {/* Request Chat Box */}
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6">
                <ChatBox
                  messages={selectedReq.messages}
                  currentUserId={currentUser.id}
                  currentUserRole={currentUser.role}
                  currentUserName={`${currentUser.firstName} ${currentUser.lastName} (کارشناس)`}
                  onSendMessage={(content, attName, attUrl) => onSendMessage(selectedReq.id, content, attName, attUrl)}
                />
              </div>

            </div>

          </div>
        </div>
      ) : activeMainTab === 'reviews' ? (
        /* REVIEWS TAB: LIST OF USER FEEDBACK & CSAT METRICS */
        <div className="space-y-6">
          <div className="flex justify-between items-center pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-black text-slate-900">سوابق نظرات و امتیازهای متقاضیان</h2>
              <p className="text-xs text-slate-500 mt-0.5">بازخوردهای ثبت شده توسط کاربران پس از اتمام و تحویل اسناد پرونده‌ها.</p>
            </div>
          </div>

          {reviewedRequests.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 space-y-4">
              <div className="w-14 h-14 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto border border-amber-200">
                <Star className="w-7 h-7 fill-amber-400" />
              </div>
              <h3 className="text-sm font-black text-slate-900">هنوز نظری برای پرونده‌های تکمیل شده ثبت نشده است</h3>
              <p className="text-xs text-slate-500">پس از تکمیل هر خدمت، متقاضی می‌تواند به سرعت و دقت کارشناس امتیاز دهد.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {reviewedRequests.map((req) => (
                <div key={req.id} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-4 hover:border-amber-300 transition-all">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[11px] font-mono font-bold text-slate-400 block">کد پرونده: {req.trackingCode}</span>
                      <h3 className="text-sm font-black text-slate-900 mt-0.5">{getServiceTitle(req.serviceId)}</h3>
                      <span className="text-xs text-slate-600 font-bold mt-1 block">متقاضی: {req.customerName}</span>
                    </div>

                    <div className="flex items-center gap-1 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      <span className="text-xs font-black text-amber-900">{req.review?.rating} از ۵</span>
                    </div>
                  </div>

                  {req.review?.reviewText ? (
                    <p className="text-xs text-slate-700 bg-slate-50 p-3.5 rounded-2xl border border-slate-100 font-medium leading-relaxed">
                      «{req.review.reviewText}»
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 italic">متقاضی فقط امتیاز عددی ثبت نموده است.</p>
                  )}

                  <div className="flex justify-between items-center pt-3 border-t border-slate-100 text-[11px] text-slate-500 font-semibold">
                    <span className="font-mono">{req.review?.created_at}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedReq(req)}
                      className="text-xs text-[#9c27b0] hover:underline font-black cursor-pointer"
                    >
                      مشاهده پرونده کامل ←
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* MAIN CASES WORKSPACE */
        <div className="space-y-6">
          
          {/* SEARCH & FILTERS BAR */}
          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col md:flex-row gap-3 justify-between items-center">
              
              {/* Search Box */}
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5" />
                <input
                  type="text"
                  placeholder="جستجوی کد پرونده، نام یا شماره..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl pr-10 pl-8 py-2.5 text-xs font-bold outline-none focus:border-[#9c27b0] text-slate-900"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute left-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Service Filter Dropdown */}
              <div className="flex items-center gap-2 w-full md:w-auto">
                <Filter className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-[#9c27b0] w-full md:w-56"
                >
                  <option value="all">تمام خدمات</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>{s.title}</option>
                  ))}
                </select>
              </div>

              {/* Scope Switcher */}
              <div className="flex flex-wrap gap-2 bg-purple-50/80 p-1 rounded-2xl text-sm font-bold border border-purple-100 w-full justify-start" role="group" aria-label="مسئول رسیدگی">
                <button
                  onClick={() => { setViewScope('assigned'); setActiveStatusTab('all'); }}
                  aria-pressed={viewScope === 'assigned'}
                  className={`min-h-11 px-3 py-2 rounded-xl transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-purple-700 ${
                    viewScope === 'assigned' ? 'bg-[#9c27b0] text-white shadow-xs' : 'text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  مسئولیت من
                </button>
                <button onClick={() => { setViewScope('unassigned'); setActiveStatusTab('all'); }} aria-pressed={viewScope === 'unassigned'} className={`min-h-11 px-3 py-2 rounded-xl focus-visible:outline-2 focus-visible:outline-purple-700 ${viewScope === 'unassigned' ? 'bg-[#9c27b0] text-white' : 'text-purple-900 hover:bg-purple-100'}`}>در انتظار مسئول</button>
                <button
                  onClick={() => { setViewScope('all'); setActiveStatusTab('all'); }}
                  aria-pressed={viewScope === 'all'}
                  className={`min-h-11 px-3 py-2 rounded-xl transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-purple-700 ${
                    viewScope === 'all' ? 'bg-[#9c27b0] text-white shadow-xs' : 'text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  تمام پرونده‌ها
                </button>
                <button
                  onClick={() => { setViewScope('my_orders'); setActiveStatusTab('all'); }}
                  aria-pressed={viewScope === 'my_orders'}
                  className={`min-h-11 px-3 py-2 rounded-xl transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-purple-700 ${
                    viewScope === 'my_orders' ? 'bg-[#9c27b0] text-white shadow-xs' : 'text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  درخواست‌های شخصی من
                </button>
              </div>

            </div>

            <p className="text-sm text-slate-600 leading-7">{viewScope === 'assigned' ? 'فقط پرونده‌هایی که مسئول رسیدگی آن‌ها شما هستید.' : viewScope === 'unassigned' ? 'پرونده‌های باز که هنوز مسئول ندارند؛ برای شروع، پرونده را باز کنید و مسئولیت آن را بپذیرید.' : viewScope === 'my_orders' ? 'درخواست‌هایی که خودتان به‌عنوان متقاضی ثبت کرده‌اید.' : 'همه پرونده‌های قابل مشاهده، با هر مسئول و وضعیت.'}</p>

            {/* Status Pills */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {[
                { id: 'all', label: 'همه وضعیت‌ها' },
                { id: 'pending', label: 'در انتظار بررسی / مدارک' },
                { id: 'processing', label: 'در حال اقدام' },
                { id: 'completed', label: 'تکمیل و صادر شده' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveStatusTab(tab.id as any)}
                  aria-pressed={activeStatusTab === tab.id}
                  className={`min-h-11 px-3.5 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-purple-700 ${
                    activeStatusTab === tab.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Requests Grid */}
          {filteredRequests.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 space-y-4">
              <div className="w-14 h-14 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto border border-slate-200">
                <FolderOpen className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-black text-slate-800">پرونده‌ای با این مشخصات یافت نشد</h3>
              <p className="text-xs text-slate-400">عبارت جستجو یا فیلترهای بالا را تغییر دهید.</p>
              <button type="button" onClick={() => { setViewScope('unassigned'); setActiveStatusTab('all'); setSearchTerm(''); setSelectedServiceId('all'); }} className="min-h-11 rounded-xl border border-purple-300 px-4 py-2 text-sm font-bold text-purple-800 focus-visible:outline-2 focus-visible:outline-purple-700">نمایش پرونده‌های در انتظار مسئول</button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRequests.map((req) => (
                <div key={req.id} className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col justify-between hover:border-purple-300 hover:shadow-md transition-all space-y-4">
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] text-slate-400 font-mono font-bold">کد: {req.trackingCode}</span>
                        <h3 className="text-sm font-black text-slate-900 mt-0.5 line-clamp-1">{getServiceTitle(req.serviceId)}</h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-purple-50 text-purple-900 border border-purple-200">
                        {req.status === 'under_review' ? 'بررسی مدارک' :
                         req.status === 'waiting_for_documents' ? 'نقص مدرک' :
                         req.status === 'in_progress' ? 'در حال اقدام' :
                         req.status === 'completed' ? 'تکمیل شده' : getRequestStatusLabel(req.status)}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-2xl border border-slate-100 space-y-1 font-semibold">
                      <p className="text-sm text-slate-700">مسئول رسیدگی: {req.operatorId === currentUser.id ? 'شما' : req.operatorId ? 'کارشناس دیگر' : 'هنوز مشخص نشده'}</p>
                      <div className="flex justify-between">
                        <span>متقاضی:</span>
                        <strong className="text-slate-800">{req.customerName}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>شماره تماس:</span>
                        <strong className="text-slate-800 font-mono inline-block" dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                          {formatPhoneNumber(req.customerPhone)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span>مبلغ تسویه:</span>
                        <strong className="text-emerald-700 font-bold">{formatPrice(req.invoice?.amount || 0)}</strong>
                      </div>
                    </div>

                    {req.review && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 font-black">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>امتیاز متقاضی: {req.review.rating} از ۵</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex justify-between items-center text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedReq(req)}
                      className="px-4 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl font-black transition-all flex items-center gap-1.5 shadow-md shadow-purple-900/10 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                       <span>مشاهده پرونده</span>
                    </button>
                    
                    <span className="text-[10px] text-slate-400 font-mono font-bold">ثبت: {req.created_at}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

        </div>
      )}

    </div>
  );
}
