import { pgTable, serial, text, integer, boolean, timestamp, jsonb, customType } from 'drizzle-orm/pg-core';

export const referralSettings = pgTable('referral_settings', {
  id: integer('id').primaryKey(), enabled: boolean('enabled').notNull().default(false),
  reward: integer('reward').notNull().default(0),
});
export const referralLinks = pgTable('referral_links', {
  userId: text('user_id').primaryKey(), code: text('code').notNull().unique(),
  enabled: boolean('enabled').notNull().default(true),
});
export const referralVisits = pgTable('referral_visits', {
  token: text('token').primaryKey(), referrerId: text('referrer_id').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
});
export const referralRewards = pgTable('referral_rewards', {
  customerId: text('customer_id').primaryKey(), referrerId: text('referrer_id').notNull(),
  amount: integer('amount').notNull(), createdAt: timestamp('created_at').notNull().defaultNow(),
});
export const discountCodes = pgTable('discount_codes', {
  code: text('code').primaryKey(), kind: text('kind').notNull(), value: integer('value').notNull(),
  cap: integer('cap'), minAmount: integer('min_amount').notNull().default(0),
  maxUses: integer('max_uses'), perUserLimit: integer('per_user_limit').notNull().default(1),
  serviceId: text('service_id'), startsAt: timestamp('starts_at'), expiresAt: timestamp('expires_at'),
  enabled: boolean('enabled').notNull().default(true),
});
export const discountUses = pgTable('discount_uses', {
  requestId: text('request_id').primaryKey(), code: text('code').notNull(),
  userId: text('user_id').notNull(), amount: integer('amount').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// bytea column type for binary file storage
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

// 1. Users Table
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // internal id used as the cross-table reference
  phoneNumber: text('phone_number').notNull(),
  email: text('email'),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  role: text('role').notNull(), // 'customer' | 'operator' | 'admin'
  dateJoined: text('date_joined').notNull(),
  walletBalance: integer('wallet_balance').default(0).notNull(),
  nationalId: text('national_id'), // filled by the user later from the profile tab
  address: text('address'),
  postalCode: text('postal_code'),
  gender: text('gender'),
  birthDate: text('birth_date'),
  occupation: text('occupation'),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. Services Table
export const services = pgTable('services', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  price: integer('price').notNull(),
  estCompletionDays: integer('est_completion_days').notNull(),
  category: text('category').notNull(),
  requiredDocuments: jsonb('required_documents').notNull(), // string[]
  formSchema: jsonb('form_schema').notNull(), // DynamicFormField[]
  isActive: boolean('is_active').default(true).notNull(),
  icon: text('icon').notNull(),
});

// 3. Service Requests Table
export const serviceRequests = pgTable('service_requests', {
  id: text('id').primaryKey(),
  trackingCode: text('tracking_code').notNull().unique(),
  serviceId: text('service_id').notNull(),
  customerId: text('customer_id').notNull(), // references users.uid
  customerName: text('customer_name').notNull(),
  customerPhone: text('customer_phone').notNull(),
  operatorId: text('operator_id'), // references users.uid
  status: text('status').notNull(), // 'pending' | 'waiting_for_documents' | 'under_review' | 'in_progress' | 'completed' | 'rejected' | 'cancelled'
  currentStep: integer('current_step').notNull(),
  formData: jsonb('form_data').notNull(), // Record<string, string>
  documents: jsonb('documents').notNull(), // UploadedFile[]
  timeline: jsonb('timeline').notNull(), // TimelineEvent[]
  messages: jsonb('messages').notNull(), // Message[]
  invoice: jsonb('invoice'), // Invoice
  paymentTrackingCode: text('payment_tracking_code'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 4. Notifications Table
export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(), // references users.uid
  title: text('title').notNull(),
  description: text('description').notNull(),
  timestamp: text('timestamp').notNull(),
  read: boolean('read').default(false).notNull(),
});

// 5. Sessions Table (server-side auth tokens)
export const sessions = pgTable('sessions', {
  token: text('token').primaryKey(), // crypto-random bearer token
  userId: text('user_id').notNull(), // references users.uid
  createdAt: timestamp('created_at').defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
});

// 6. OTP Codes Table (SMS verification — multi-instance safe)
export const otpCodes = pgTable('otp_codes', {
  phoneNumber: text('phone_number').primaryKey(), // one active code per number
  code: text('code').notNull(),
  e164: text('e164').notNull(),
  messageId: text('message_id'),
  providerStatus: text('provider_status'),
  attempts: integer('attempts').default(0).notNull(),
  lastSentAt: timestamp('last_sent_at').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
});

// 7. Payment Sessions Table
export const paymentSessions = pgTable('payment_sessions', {
  authority: text('authority').primaryKey(),
  amount: integer('amount').notNull(),
  description: text('description').notNull(),
  type: text('type').notNull(), // 'request' | 'wallet'
  targetId: text('target_id').notNull().default(''), // request.id or user.uid
  userId: text('user_id').notNull(), // session owner who created the payment
  customerPhone: text('customer_phone'),
  callbackUrl: text('callback_url'),
  paymentUrl: text('payment_url'), // gateway checkout page, reused while the attempt is open
  status: text('status').notNull().default('pending'), // 'pending' | 'verified' | 'failed'
  refId: text('ref_id'),
  cardPan: text('card_pan'),
  walletCreditedAt: timestamp('wallet_credited_at'),
  createdAt: timestamp('created_at').defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
});

// 8. Case Files Table (uploaded documents stored as bytea)
export const caseFiles = pgTable('case_files', {
  id: text('id').primaryKey(), // crypto-random file id used in URLs
  requestId: text('request_id'), // attached case (null until linked to a request)
  uploadedBy: text('uploaded_by').notNull(), // users.uid
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  data: bytea('data').notNull(), // raw file bytes
  createdAt: timestamp('created_at').defaultNow(),
});

export const financeCategories = pgTable('finance_categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  kind: text('kind').notNull(),
});
export const walletClassifications = pgTable('wallet_classifications', {
  transactionId: text('transaction_id').primaryKey(),
  categoryId: text('category_id').notNull().references(() => financeCategories.id),
});
