import React, { useState } from 'react';
import { ServiceRequest, Service, Message, UploadedFile, User } from '../types.js';
import ChatBox from './ChatBox.js';
import { Eye, ArrowRight, ClipboardList, CheckCircle2, ShieldAlert, FolderOpen, Send, Upload, FileText, Check, X, CheckSquare, MessageSquare } from 'lucide-react';
import { formatPrice } from '../utils/jalali.js';

interface DashboardOperatorProps {
  requests: ServiceRequest[];
  services: Service[];
  currentUser: User;
  onUpdateStatus: (
    requestId: string,
    payload: { status?: string; messageText?: string; documentApprovals?: Record<string, { status: 'approved' | 'rejected'; feedback?: string }>; resultFile?: { name: string; url: string; fileType: string; size: string } }
  ) => void;
  onSendMessage: (requestId: string, content: string, attachmentName?: string, attachmentUrl?: string) => void;
}

export default function DashboardOperator({ requests, services, currentUser, onUpdateStatus, onSendMessage }: DashboardOperatorProps) {
  const [selectedReq, setSelectedReq] = useState<ServiceRequest | null>(null);
  const [activeTab, setActiveTab] = useState<'pending' | 'processing' | 'completed'>('pending');
  
  // Status changes options
  const [nextStatus, setNextStatus] = useState('');
  const [operatorMsg, setOperatorMsg] = useState('');
  const [feedbackList, setFeedbackList] = useState<Record<string, { status: 'approved' | 'rejected'; feedback?: string }>>({});
  
  // File results attachment
  const [resultFileName, setResultFileName] = useState('');
  const [isUploadingResult, setIsUploadingResult] = useState(false);

  const getServiceTitle = (id: string) => {
    return services.find((s) => s.id === id)?.title || "خدمت عمومی";
  };

  // Filter requests assigned to this operator
  const assignedRequests = requests.filter((r) => r.operatorId === currentUser.id);

  const filteredRequests = assignedRequests.filter((r) => {
    if (activeTab === 'pending') return r.status === 'under_review' || r.status === 'waiting_for_documents';
    if (activeTab === 'processing') return r.status === 'in_progress';
    if (activeTab === 'completed') return r.status === 'completed';
    return true;
  });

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

  const handleApplyChanges = () => {
    if (!selectedReq) return;
    
    let resultPayload: any = {};
    if (nextStatus) resultPayload.status = nextStatus;
    if (operatorMsg) resultPayload.messageText = operatorMsg;
    if (Object.keys(feedbackList).length > 0) resultPayload.documentApprovals = feedbackList;
    
    if (resultFileName) {
      resultPayload.resultFile = {
        name: resultFileName,
        url: `/uploads/${resultFileName}`,
        fileType: "application/pdf",
        size: "1.5 MB"
      };
    }

    onUpdateStatus(selectedReq.id, resultPayload);
    alert("تغییرات با موفقیت اعمال و کارنامه ثبت گردید.");
    
    // Refresh local selectedReq state
    const updated = requests.find(r => r.id === selectedReq.id);
    if (updated) {
      setSelectedReq(updated);
    } else {
      setSelectedReq(null);
    }

    // Reset fields
    setNextStatus('');
    setOperatorMsg('');
    setResultFileName('');
    setFeedbackList({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 rtl-dir text-right animate-fade-in">
      
      {selectedReq ? (
        <div className="space-y-6">
          <button
            onClick={() => setSelectedReq(null)}
            className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-[#9c27b0] font-bold transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به کارتابل کارهای ارجاعی</span>
          </button>

          {/* Operator Detail Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Left Column: Review forms & documents */}
            <div className="lg:col-span-7 space-y-6">
              
              {/* Header card info */}
              <div className="sleek-card p-6 space-y-4">
                <span className="text-[10px] text-slate-400 font-mono">درخواست شماره: {selectedReq.trackingCode}</span>
                <h2 className="text-base font-bold text-slate-900 leading-tight">{getServiceTitle(selectedReq.serviceId)}</h2>
                
                <div className="grid grid-cols-2 gap-4 text-xs text-slate-500 bg-slate-50/60 p-4 rounded-xl border border-slate-100">
                  <div>متقاضی: <strong className="text-slate-700">{selectedReq.customerName}</strong></div>
                  <div>شماره همراه: <strong className="text-slate-700 font-mono">{selectedReq.customerPhone}</strong></div>
                </div>
              </div>

              {/* Submitted Information Table */}
              <div className="sleek-card p-6 space-y-4">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <ClipboardList className="w-4.5 h-4.5 text-[#9c27b0]" />
                  <span>اطلاعات تکمیلی فرم</span>
                </h3>
                <div className="border border-slate-100 rounded-xl overflow-hidden text-xs">
                  {Object.entries(selectedReq.formData).map(([key, value]) => (
                    <div key={key} className="grid grid-cols-12 border-b border-slate-100 last:border-b-0">
                      <div className="col-span-4 bg-slate-50/50 p-3 font-semibold text-slate-500 border-l border-slate-100">{key}</div>
                      <div className="col-span-8 p-3 text-slate-800 font-medium" dir="ltr">{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Review & Approve documents list */}
              <div className="sleek-card p-6 space-y-4">
                <h3 className="text-xs font-bold text-slate-800">بررسی و اصالت‌سنجی مدارک متقاضی</h3>
                <p className="text-xs text-slate-400">تک تک مدارک را تایید کنید یا در صورت نقص رد کرده و توضیحات (مانند «تار بودن تصویر») ثبت نمایید:</p>

                <div className="space-y-4">
                  {selectedReq.documents.map((doc) => (
                    <div key={doc.id} className="p-4 bg-slate-50/50 border border-slate-100 rounded-xl space-y-3">
                      <div className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-slate-400" />
                          <span className="font-bold text-slate-700 max-w-[200px] truncate" dir="ltr">{doc.name}</span>
                          <span className="text-[10px] text-slate-400">({doc.size})</span>
                        </div>
                        <a
                          href="#"
                          onClick={(e) => { e.preventDefault(); alert("دانلود با پروتکل امن شبیه‌سازی شد"); }}
                          className="text-xs text-[#9c27b0] hover:underline font-bold"
                        >
                          مشاهده سند بزرگ
                        </a>
                      </div>

                      {/* Approval Buttons */}
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100/60">
                        <button
                          type="button"
                          onClick={() => handleDocumentAction(doc.id, 'approved')}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all
                            ${(feedbackList[doc.id]?.status === 'approved' || doc.status === 'approved')
                              ? 'bg-emerald-600 text-white shadow-sm' 
                              : 'bg-white text-gray-500 border border-gray-200/80 hover:bg-emerald-50 hover:text-emerald-600'
                            }
                          `}
                        >
                          <Check className="w-3 h-3" />
                          <span>تایید مدرک</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDocumentAction(doc.id, 'rejected')}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all
                            ${(feedbackList[doc.id]?.status === 'rejected' || doc.status === 'rejected')
                              ? 'bg-rose-600 text-white shadow-sm' 
                              : 'bg-white text-gray-500 border border-gray-200/80 hover:bg-rose-50 hover:text-rose-600'
                            }
                          `}
                        >
                          <X className="w-3 h-3" />
                          <span>نقص مدرک / رد</span>
                        </button>
                      </div>

                      {/* Optional feedback text when rejected */}
                      {(feedbackList[doc.id]?.status === 'rejected' || doc.status === 'rejected') && (
                        <div className="pt-2 animate-fade-in">
                          <input
                            type="text"
                            placeholder="علت رد مدرک را بنویسید (مثال: تصویر ناخواناست)..."
                            value={feedbackList[doc.id]?.feedback || doc.feedback || ''}
                            onChange={(e) => handleDocumentFeedbackChange(doc.id, e.target.value)}
                            className="w-full bg-white border border-gray-200 focus:border-red-500 outline-none px-3 py-2 rounded-xl text-xs"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Right Column: Status Change Actions & Messages */}
            <div className="lg:col-span-5 space-y-6">
              
              {/* Actions & Status Control Panel */}
              <div className="sleek-card p-6 space-y-5">
                <h3 className="text-xs font-bold text-slate-800">جعبه ابزار تغییر وضعیت و صدور سند</h3>

                {/* Status Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">تغییر وضعیت نهایی پرونده:</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                  >
                    <option value="">-- بدون تغییر وضعیت --</option>
                    <option value="in_progress">در حال انجام (In Progress)</option>
                    <option value="waiting_for_documents">نیاز به مدارک کسری (Waiting for Documents)</option>
                    <option value="completed">تکمیل نهایی و صدور فایل (Completed)</option>
                    <option value="rejected">رد کل درخواست (Rejected)</option>
                  </select>
                </div>

                {/* Upload final result if completed selected */}
                {(nextStatus === 'completed' || selectedReq.status === 'completed') && (
                  <div className="space-y-2 p-3 bg-purple-50/50 rounded-xl border border-purple-100 animate-fade-in">
                    <label className="text-xs font-bold text-purple-900 flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" />
                      <span>بارگذاری سند نهایی صادر شده:</span>
                    </label>
                    <input
                      type="text"
                      placeholder="نام فایل خروجی (مثال: گواهی_سجام_متقاضی.pdf)"
                      value={resultFileName}
                      onChange={(e) => setResultFileName(e.target.value)}
                      className="w-full bg-white border border-gray-200 outline-none px-3 py-2 rounded-lg text-xs"
                    />
                    <p className="text-[10px] text-gray-400">اپراتور گرامی، نام فایل پیوست شده را ذکر کنید تا کاربر بتواند دانلود کند.</p>
                  </div>
                )}

                {/* Send Note message along with change */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-600">پیام همراه تغییر وضعیت:</label>
                  <textarea
                    rows={3}
                    placeholder="توضیحات لازم برای متقاضی را در اینجا ذکر کنید..."
                    value={operatorMsg}
                    onChange={(e) => setOperatorMsg(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#9c27b0] outline-none p-3 rounded-xl text-xs"
                  />
                </div>

                {/* Submit button */}
                <button
                  type="button"
                  onClick={handleApplyChanges}
                  className="w-full bg-[#9c27b0] hover:bg-purple-800 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-purple-900/15 text-xs transition-colors"
                >
                  ثبت اقدامات و اعمال در تاریخچه پرونده
                </button>
              </div>

              {/* Request Chat Box */}
              <ChatBox
                messages={selectedReq.messages}
                currentUserId={currentUser.id}
                currentUserRole={currentUser.role}
                currentUserName={`${currentUser.firstName} ${currentUser.lastName} (اپراتور)`}
                onSendMessage={(content, attName, attUrl) => onSendMessage(selectedReq.id, content, attName, attUrl)}
              />

            </div>

          </div>
        </div>
      ) : (
        /* Workspace Overview */
        <div className="space-y-8">
          
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-6 border-b border-gray-100">
            <div>
              <h1 className="text-2xl font-black text-gray-900">کارتابل کارهای ارجاعی اپراتور</h1>
              <p className="text-xs text-gray-400 mt-1">بررسی اسناد، تایید مدارک، چت دوطرفه و تایید خروجی خدمات برای متقاضیان.</p>
            </div>

            {/* Tabs */}
            <div className="flex bg-slate-100 p-1 rounded-xl self-start text-xs font-bold">
              {[
                { id: 'pending', label: "منتظر بازبینی مدارک" },
                { id: 'processing', label: "در حال پردازش" },
                { id: 'completed', label: "پایان یافته" }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-4 py-2 rounded-lg transition-all
                    ${activeTab === tab.id 
                      ? 'bg-white text-gray-800 shadow-sm' 
                      : 'text-gray-500 hover:text-gray-800'
                    }
                  `}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Requests assigned to me */}
          {filteredRequests.length === 0 ? (
            <div className="text-center py-20 bg-white rounded-3xl border border-gray-100 space-y-3">
              <div className="w-12 h-12 bg-gray-50 text-gray-400 rounded-full flex items-center justify-center mx-auto">
                <FolderOpen className="w-6 h-6 animate-pulse" />
              </div>
              <h3 className="text-sm font-bold text-gray-800">کار ارجاعی در این کارپوشه وجود ندارد</h3>
              <p className="text-xs text-gray-400">تمام کارتابل‌های ارجاعی این بخش تسویه شده‌اند.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredRequests.map((req) => (
                <div key={req.id} className="sleek-card p-5 flex flex-col justify-between h-56">
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[9px] text-slate-400 font-mono">کد: {req.trackingCode}</span>
                        <h3 className="text-sm font-bold text-slate-900 mt-0.5 line-clamp-1">{getServiceTitle(req.serviceId)}</h3>
                      </div>
                      <span className="status-pill status-progress">
                        {req.status === 'under_review' ? 'بررسی مدارک' : req.status === 'in_progress' ? 'در حال اجرا' : req.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-400 space-y-1">
                      <div>متقاضی: <strong className="text-slate-700">{req.customerName}</strong></div>
                      <div>شماره تماس: <strong className="text-slate-700 font-mono">{req.customerPhone}</strong></div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex justify-between items-center text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedReq(req)}
                      className="px-4 py-2 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl font-bold transition-all flex items-center gap-1 shadow-md shadow-purple-900/10 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>بررسی پرونده و چت</span>
                    </button>
                    
                    <span className="text-[10px] text-slate-400 font-mono">ثبت: {req.created_at}</span>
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
