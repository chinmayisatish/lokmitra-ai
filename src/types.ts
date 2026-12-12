export type LanguageCode = 'en' | 'kn' | 'hi' | 'ta' | 'te';

export type ModuleId =
  | 'dashboard'
  | 'assistant'
  | 'dukaansaathi'
  | 'mandimitra'
  | 'kaamsaathi'
  | 'seekhosaathi'
  | 'exploresaathi'
  | 'activity'
  | 'reports'
  | 'integrations'
  | 'settings'
  | 'profile';

export type DataSourceType = 'user' | 'external_api' | 'ai_generated' | 'demo';

export interface UserProfile {
  id: number;
  user_name: string;
  business_name: string;
  location: string;
  preferred_language: LanguageCode;
  voice_auto_speak: number;
  voice_rate: number;
  role_focus: string;
  phone: string;
  email: string;
  updated_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  notes: string;
  is_demo: number;
  outstanding_balance: number;
  total_sales: number;
  created_at: string;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  category: string;
  unit: string;
  unit_price: number;
  stock_qty: number;
  low_stock_threshold: number;
  is_demo: number;
  updated_at: string;
}

export interface SaleRecord {
  id: number;
  customer_id: number | null;
  customer_name: string;
  item_summary: string;
  amount: number;
  payment_type: 'cash' | 'upi' | 'udhaar';
  sale_date: string;
  notes: string;
  is_demo: number;
  created_at: string;
}

export interface UdhaarPayment {
  id: number;
  customer_id: number;
  customer_name?: string;
  amount: number;
  type: 'credit' | 'repayment';
  note: string;
  payment_date: string;
  is_demo: number;
  created_at: string;
}

export interface ExpenseRecord {
  id: number;
  title: string;
  category: string;
  amount: number;
  expense_date: string;
  notes: string;
  is_demo: number;
  created_at: string;
}

export interface WorkProfile {
  id: number;
  title: string;
  skills: string;
  hourly_rate: number;
  availability: string;
  bio: string;
  updated_at: string;
}

export interface WorkClient {
  id: number;
  name: string;
  contact: string;
  organization: string;
  is_demo: number;
  created_at: string;
}

export interface WorkOrder {
  id: number;
  client_id: number | null;
  client_name: string;
  title: string;
  status: 'pending' | 'in_progress' | 'completed';
  amount: number;
  paid_amount: number;
  hours_worked: number;
  due_date: string;
  notes: string;
  is_demo: number;
  created_at: string;
  completed_at: string | null;
}

export interface LearningLesson {
  id: number;
  topic_key: string;
  title: string;
  category: string;
  language: LanguageCode;
  difficulty: string;
  content_json: string;
  status: 'not_started' | 'in_progress' | 'completed';
  score: number;
  is_ai_generated: number;
  completed_at: string | null;
  created_at: string;
}

export interface PendingAssistantAction {
  type: 'add_sale' | 'add_expense' | 'add_udhaar' | 'add_work_order';
  summary: string;
  payload: Record<string, string | number | null>;
}

export interface Conversation {
  id: number;
  title: string;
  language: LanguageCode;
  created_at: string;
  updated_at: string;
}

export interface ConversationMessage {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant';
  content: string;
  language: LanguageCode;
  detected_module: string;
  action_json: string | null;
  source_label: string;
  created_at: string;
}

export interface ActivityRecord {
  id: number;
  module: string;
  action_type: string;
  summary: string;
  data_source: DataSourceType;
  metadata_json: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  module: string;
  is_read: number;
  created_at: string;
}

export interface DashboardData {
  profile: UserProfile;
  demoDataCount: number;
  metrics: {
    totalSales: number;
    todaySales: number;
    totalExpenses: number;
    netProfitEstimate: number;
    pendingUdhaar: number;
    lowStockCount: number;
    activeWorkOrders: number;
    completedWorkOrders: number;
    workEarningsPaid: number;
    workPendingPayments: number;
    completedLessons: number;
    totalLessons: number;
  };
  cashflowSeries: Array<{
    date: string;
    sales: number;
    expenses: number;
    workIncome: number;
  }>;
  recentActivities: ActivityRecord[];
  mandiStatus: {
    configured: boolean;
    message: string;
  };
}

export interface IntegrationStatus {
  id: string;
  name: string;
  envVar: string;
  configured: boolean;
  status: 'connected' | 'not_configured' | 'error';
  purpose: string;
  setupInstructions: string;
  lastError?: string;
}

export interface MandiRecord {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrival_date: string;
  min_price: number | null;
  max_price: number | null;
  modal_price: number | null;
}

export interface PlaceResult {
  id: string;
  name: string;
  address: string;
  rating?: number;
  userRatingCount?: number;
  isOpenNow?: boolean;
  openingHours?: string[];
  types?: string[];
  location?: { latitude: number; longitude: number };
  googleMapsUri?: string;
  summary?: string;
}
