import React, { useState, useRef, useEffect } from 'react';
import { Send, FileText, Sparkles, Paperclip, User, Shield, CheckCircle } from 'lucide-react';
import { Message, UserRole } from '../types.js';
import { getToken } from '../utils/api';

interface ChatBoxProps {
  messages: Message[];
  currentUserId: string;
  currentUserRole: UserRole;
  currentUserName: string;
  onSendMessage: (content: string, attachmentName?: string, attachmentUrl?: string) => void;
}

export default function ChatBox({ messages, currentUserId, currentUserRole, currentUserName, onSendMessage }: ChatBoxProps) {
  const [inputText, setInputText] = useState('');
  const [attachedFile, setAttachedFile] = useState<{ name: string; url: string } | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !attachedFile) return;

    onSendMessage(
      inputText,
      attachedFile?.name,
      attachedFile?.url
    );

    setInputText('');
    setAttachedFile(null);
  };

  // Real upload: the file is stored server-side and the message carries its
  // ACL-checked /api/v1/files/<id> link (the server rejects any other URL).
  const uploadAttachment = async (file: File) => {
    setUploadError('');
    if (file.size > 15 * 1024 * 1024) { setUploadError('حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.'); return; }
    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const token = getToken();
      const response = await fetch('/api/v1/uploads', { method: 'POST', body, headers: token ? { Authorization: 'Bearer ' + token } : {} });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'بارگذاری پیوست ممکن نشد.');
      setAttachedFile({ name: data.fileName || file.name, url: data.url });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'بارگذاری پیوست ممکن نشد.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col h-[500px] bg-slate-50 border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
      
      {/* Header */}
      <div className="bg-white px-5 py-4 border-b border-slate-100 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></div>
          <span className="text-sm font-bold text-gray-800">صندوق گفتگوی درخواست</span>
        </div>
        <div className="text-[11px] text-gray-400 bg-gray-50 px-2.5 py-1 rounded-full border border-gray-100">
          ارتباط مستقیم با اپراتور و کارشناس پرونده
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
            <div className="w-12 h-12 bg-purple-50 text-[#9c27b0] rounded-full flex items-center justify-center border border-purple-100">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-gray-800">هنوز گفتگویی صورت نگرفته است</h3>
            <p className="text-xs text-gray-400 max-w-xs">
              پیام خود یا مدارک درخواستی کارشناس را از کادر زیر ارسال کنید تا بررسی درخواست شروع شود.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === currentUserId || (currentUserRole === 'customer' && msg.senderRole === 'customer') || (currentUserRole === 'operator' && msg.senderRole === 'operator');

            return (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-[80%] ${isMe ? 'mr-auto flex-row-reverse' : 'ml-auto'}`}
              >
                {/* Avatar / Icon */}
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-sm
                  ${isMe ? 'bg-[#9c27b0]' : 'bg-slate-700'}
                `}>
                  {isMe ? (
                    <User className="w-4 h-4" />
                  ) : (
                    <Shield className="w-4 h-4" />
                  )}
                </div>

                {/* Message Body */}
                <div className="space-y-1">
                  <div className={`text-[10px] text-gray-400 font-medium ${isMe ? 'text-left' : 'text-right'}`}>
                    {msg.senderName} • {msg.created_at}
                  </div>
                  
                  <div className={`rounded-2xl p-3.5 shadow-sm border text-sm leading-relaxed
                    ${isMe 
                      ? 'bg-[#9c27b0] text-white border-purple-600 rounded-tl-none' 
                      : 'bg-white text-gray-800 border-slate-100 rounded-tr-none'
                    }
                  `}>
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {/* Show Attachment */}
                    {msg.attachmentName && (
                      <div className={`mt-2.5 flex items-center justify-between gap-3 text-xs p-2 rounded-xl border
                        ${isMe ? 'bg-purple-800/60 text-white border-purple-600' : 'bg-slate-50 text-slate-700 border-slate-200/60'}
                      `}>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-4 h-4 shrink-0" />
                          <span className="truncate max-w-[140px]" dir="ltr">{msg.attachmentName}</span>
                        </div>
                        <a
                          href="#"
                          onClick={(e) => { e.preventDefault(); alert("دانلود فایل با آدرس موقت امضا شده صورت می‌گیرد"); }}
                          className={`hover:underline font-bold shrink-0 ${isMe ? 'text-purple-100' : 'text-[#9c27b0]'}`}
                        >
                          دانلود مدرک
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input Form Footer */}
      <form onSubmit={handleSend} className="bg-white border-t border-slate-100 p-3 space-y-2">
        {attachedFile && (
          <div className="bg-purple-50 border border-purple-100 rounded-xl p-2.5 text-xs text-purple-900 flex justify-between items-center animate-fade-in">
            <div className="flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#9c27b0]" />
              <span>پیوست آماده ارسال: <strong dir="ltr">{attachedFile.name}</strong></span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              className="text-[10px] text-red-500 hover:underline font-bold"
            >
              حذف
            </button>
          </div>
        )}

        {uploadError && <p role="alert" className="text-xs text-red-600">{uploadError}</p>}
        <input ref={fileInputRef} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.zip" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAttachment(f); }} />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            aria-label="پیوست فایل"
            className="p-2.5 bg-slate-50 hover:bg-slate-100 text-slate-500 rounded-xl border border-slate-200/50 transition-colors cursor-pointer"
            title="پیوست سند"
          >
            <Paperclip className="w-4.5 h-4.5" />
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="پیام خود را بنویسید..."
            className="flex-1 bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200 focus:border-[#9c27b0] outline-none rounded-xl px-4 text-sm transition-all font-medium"
          />

          <button
            type="submit"
            className="p-2.5 bg-[#9c27b0] hover:bg-purple-800 text-white rounded-xl shadow-md shadow-purple-900/15 transition-colors cursor-pointer"
          >
            <Send className="w-4.5 h-4.5" />
          </button>
        </div>
      </form>
    </div>
  );
}
