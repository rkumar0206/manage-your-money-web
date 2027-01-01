import { SpringPage } from '../../expense/models/expense.model';

export type { SpringPage };

// ===========================================================================
// Enums (backend string unions)
// ===========================================================================

export type BillKind = 'BILL' | 'SUBSCRIPTION' | 'RENT' | 'EMI' | 'SIP' | 'OTHER';
export type AmountType = 'FIXED' | 'VARIABLE';
export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type BillStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
export type OccurrenceStatus = 'PENDING' | 'OVERDUE' | 'PAID' | 'SKIPPED';
export type PaidSource = 'MANUAL' | 'AUTO';

// ===========================================================================
// Recurring bill DTOs
// ===========================================================================

export interface RecurringBillResponse {
  id: number;
  name: string;
  description: string | null;
  kind: BillKind;
  amountType: AmountType;
  amount: number | null;
  currency: string;
  categoryId: number | null;
  categoryName: string | null;
  paymentMethods: string[] | null;
  frequency: RecurrenceFrequency;
  interval: number;
  startDate: string; // ISO local date (yyyy-MM-dd)
  endDate: string | null;
  nextDueDate: string | null;
  status: BillStatus;
  autoPost: boolean;
  reminderDaysBefore: number;
  note: string | null;
  monthlyEquivalent: number | null;
  yearlyEquivalent: number | null;
  created: string;
  modified: string;
  synced: boolean;
}

export interface RecurringBillCreateRequest {
  name: string;
  description?: string | null;
  kind?: BillKind;
  amountType?: AmountType;
  amount?: number | null;
  currency?: string;
  categoryId: number;
  paymentMethods?: string[];
  frequency: RecurrenceFrequency;
  interval?: number;
  startDate: string;
  endDate?: string | null;
  autoPost?: boolean;
  reminderDaysBefore?: number;
  note?: string | null;
}

export type RecurringBillUpdateRequest = RecurringBillCreateRequest & {
  isSynced?: boolean;
};

// ===========================================================================
// Summary / upcoming
// ===========================================================================

export interface CategoryMonthlyAmount {
  categoryId: number;
  categoryName: string;
  monthlyAmount: number;
}

export interface NextDue {
  occurrenceId: number;
  billId: number;
  billName: string;
  dueDate: string;
  expectedAmount: number | null;
  daysUntilDue: number;
}

export interface RecurringBillSummaryResponse {
  activeCount: number;
  pausedCount: number;
  overdueCount: number;
  dueThisWeekCount: number;
  monthlyTotal: number;
  yearlyTotal: number;
  subscriptionMonthlyTotal: number;
  byCategory: CategoryMonthlyAmount[];
  nextDue: NextDue | null;
}

// ===========================================================================
// Occurrence DTOs
// ===========================================================================

export interface OccurrenceResponse {
  id: number;
  billId: number;
  billName: string;
  kind: BillKind;
  categoryId: number | null;
  categoryName: string | null;
  paymentMethods: string[] | null;
  dueDate: string;
  expectedAmount: number | null;
  status: OccurrenceStatus;
  paidAt: string | null;
  paidAmount: number | null;
  paidSource: PaidSource | null;
  expenseId: number | null;
  note: string | null;
  daysUntilDue: number;
  created: string;
  modified: string;
}

export interface UpcomingOccurrencesResponse {
  occurrences: OccurrenceResponse[];
}

export interface PayOccurrenceRequest {
  amount?: number | null;
  paidAt?: string | null;
  paymentMethods?: string[] | null;
  spentOn?: string | null;
  note?: string | null;
}

export interface SkipOccurrenceRequest {
  note?: string | null;
}

export interface OccurrenceAdjustRequest {
  dueDate?: string | null;
  expectedAmount?: number | null;
  note?: string | null;
}

// ===========================================================================
// UI option lists & badge styling
// ===========================================================================

export interface BillOption<T extends string> {
  value: T;
  label: string;
}

export const BILL_KINDS: readonly BillOption<BillKind>[] = [
  { value: 'BILL', label: 'Bill' },
  { value: 'SUBSCRIPTION', label: 'Subscription' },
  { value: 'RENT', label: 'Rent' },
  { value: 'EMI', label: 'EMI' },
  { value: 'SIP', label: 'SIP' },
  { value: 'OTHER', label: 'Other' },
];

export const BILL_KIND_MAP: ReadonlyMap<BillKind, BillOption<BillKind>> = new Map(
  BILL_KINDS.map((k) => [k.value, k]),
);

export const AMOUNT_TYPES: readonly BillOption<AmountType>[] = [
  { value: 'FIXED', label: 'Fixed' },
  { value: 'VARIABLE', label: 'Variable' },
];

export interface FrequencyOption extends BillOption<RecurrenceFrequency> {
  unit: string;
}

export const FREQUENCIES: readonly FrequencyOption[] = [
  { value: 'DAILY', label: 'Daily', unit: 'day' },
  { value: 'WEEKLY', label: 'Weekly', unit: 'week' },
  { value: 'MONTHLY', label: 'Monthly', unit: 'month' },
  { value: 'YEARLY', label: 'Yearly', unit: 'year' },
];

export const FREQUENCY_MAP: ReadonlyMap<RecurrenceFrequency, FrequencyOption> = new Map(
  FREQUENCIES.map((f) => [f.value, f]),
);

export const ALL_BILL_STATUSES: readonly BillStatus[] = [
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'ARCHIVED',
];

export const ALL_OCCURRENCE_STATUSES: readonly OccurrenceStatus[] = [
  'PENDING',
  'OVERDUE',
  'PAID',
  'SKIPPED',
];

export interface StatusBadge {
  label: string;
  pillClass: string;
}

export const BILL_STATUS_BADGES: Record<BillStatus, StatusBadge> = {
  ACTIVE: { label: 'Active', pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PAUSED: { label: 'Paused', pillClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  COMPLETED: { label: 'Completed', pillClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  ARCHIVED: { label: 'Archived', pillClass: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const OCCURRENCE_STATUS_BADGES: Record<OccurrenceStatus, StatusBadge> = {
  PENDING: { label: 'Pending', pillClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  OVERDUE: { label: 'Overdue', pillClass: 'bg-red-50 text-red-700 border-red-200' },
  PAID: { label: 'Paid', pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  SKIPPED: { label: 'Skipped', pillClass: 'bg-slate-100 text-slate-600 border-slate-200' },
};
