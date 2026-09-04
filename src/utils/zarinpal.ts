// ZarinPal API v4 Gateway Helper & Verification Service

export interface ZarinpalRequestOptions {
  amount: number; // in Tomans (IRT)
  description: string;
  callbackUrl: string;
  mobile?: string;
  email?: string;
}

export interface ZarinpalRequestResponse {
  success: boolean;
  authority: string;
  paymentUrl: string;
  code: number;
  message: string;
  isSandbox: boolean;
  fee?: number;
}

export interface ZarinpalVerifyOptions {
  amount: number; // in Tomans (IRT)
  authority: string;
}

export interface ZarinpalVerifyResponse {
  success: boolean;
  code: number;
  message: string;
  refId?: number | string;
  cardPan?: string;
  cardHash?: string;
  fee?: number;
}

// ZarinPal Standard Response Code Messages
export const ZARINPAL_MESSAGES: Record<number, string> = {
  100: "عملیات با موفقیت انجام گردید و پرداخت تایید شد.",
  101: "عملیات پرداخت موفق بوده و قبلا اعتبارسنجی آن انجام شده است.",
  [-9]: "خطای اعتبارسنجی! داده‌های ارسالی کامل یا معتبر نمی‌باشند.",
  [-10]: "آی‌پی یا مرچنت‌کد ارسالی توسط پذیرنده معتبر نمی‌باشد.",
  [-11]: "مرچنت‌کد ارسالی فعال نیست، لطفا با پشتیبانی زرین‌پال تماس بگیرید.",
  [-12]: "تلاش بیش از حد در بازه زمانی کوتاه! لطفا چند دقیقه دیگر مجددا تلاش فرمایید.",
  [-15]: "ترمینال پرداخت شما به حالت تعلیق درآمده است.",
  [-16]: "سطح دسترسی پذیرنده پایین‌تر از سطح نقره‌ای یا طلایی است.",
  [-30]: "پذیرنده اجازه دسترسی به درگاه شناور را ندارد.",
  [-31]: "پذیرنده ناموفق در ثبت درگاه، اطلاعات حساب بانکی اشتباه است.",
  [-32]: "اطلاعات مالیات و شبای بانکی پذیرنده تایید نشده است.",
  [-40]: "پارامترهای ارسالی جهت اتصال به درگاه نامعتبر است.",
  [-50]: "مبلغ پرداختی با مبلغ تایید شده در درخواست همخوانی ندارد.",
  [-51]: "پرداخت توسط کاربر لغو شد یا تراکنش در درگاه بانکی ناموفق بود.",
  [-52]: "خطای غیرمنتظره در ارتباط با درگاه شتاب بانکی.",
  [-53]: "اتوریتی (Authority) وارد شده متعلق به این درگاه نیست یا منقضی شده است.",
  [-54]: "درخواست پرداخت منقضی شده است (بیش از ۳۰ دقیقه از ایجاد درخواست گذشته است).",
};

export function getZarinpalMessage(code: number): string {
  return ZARINPAL_MESSAGES[code] || `کد وضعیت نامشخص از درگاه زرین‌پال (${code})`;
}

// Detect Iranian Issuing Bank from first 6 digits of card
export function detectCardBank(cardPan: string): { name: string; color: string; logoText: string } {
  const clean = cardPan.replace(/\D/g, '').slice(0, 6);
  
  const banks: Record<string, { name: string; color: string; logoText: string }> = {
    '603799': { name: 'بانک ملی ایران', color: 'bg-yellow-600', logoText: 'ملی' },
    '589210': { name: 'بانک سپه', color: 'bg-amber-700', logoText: 'سپه' },
    '627648': { name: 'توسعه صادرات', color: 'bg-blue-700', logoText: 'توسعه' },
    '627961': { name: 'صنعت و معدن', color: 'bg-emerald-700', logoText: 'صنعت' },
    '603770': { name: 'بانک کشاورزی', color: 'bg-green-600', logoText: 'کشاورزی' },
    '628023': { name: 'بانک مسکن', color: 'bg-orange-600', logoText: 'مسکن' },
    '627760': { name: 'پست بانک ایران', color: 'bg-lime-700', logoText: 'پست‌بانک' },
    '502908': { name: 'بانک توسعه تعاون', color: 'bg-blue-600', logoText: 'توسعه‌تعاون' },
    '627412': { name: 'بانک اقتصاد نوین', color: 'bg-purple-700', logoText: 'اقتصاد نوین' },
    '622106': { name: 'بانک پارسیان', color: 'bg-red-700', logoText: 'پارسیان' },
    '502229': { name: 'بانک پاسارگاد', color: 'bg-yellow-700', logoText: 'پاسارگاد' },
    '627488': { name: 'بانک کارآفرین', color: 'bg-green-700', logoText: 'کارآفرین' },
    '621986': { name: 'بانک سامان', color: 'bg-sky-600', logoText: 'سامان' },
    '639346': { name: 'بانک سینا', color: 'bg-blue-800', logoText: 'سینا' },
    '639607': { name: 'بانک سرمایه', color: 'bg-teal-700', logoText: 'سرمایه' },
    '636214': { name: 'بانک آینده', color: 'bg-amber-600', logoText: 'آینده' },
    '502806': { name: 'بانک شهر', color: 'bg-rose-600', logoText: 'شهر' },
    '502938': { name: 'بانک دی', color: 'bg-indigo-700', logoText: 'دی' },
    '603769': { name: 'بانک صادرات ایران', color: 'bg-blue-900', logoText: 'صادرات' },
    '610433': { name: 'بانک ملت', color: 'bg-red-600', logoText: 'ملت' },
    '627353': { name: 'بانک تجارت', color: 'bg-cyan-800', logoText: 'تجارت' },
    '589463': { name: 'بانک رفاه کارگران', color: 'bg-purple-800', logoText: 'رفاه' },
    '505785': { name: 'بانک ایران زمین', color: 'bg-fuchsia-700', logoText: 'ایران‌زمین' },
    '505416': { name: 'بانک گردشگری', color: 'bg-rose-700', logoText: 'گردشگری' },
    '504172': { name: 'بانک قرض الحسنه رسالت', color: 'bg-blue-600', logoText: 'رسالت' },
    '606373': { name: 'بانک مهر ایران', color: 'bg-emerald-600', logoText: 'مهر ایران' },
  };

  return banks[clean] || { name: 'شبکه شتاب بانکی', color: 'bg-slate-700', logoText: 'شتاب' };
}
