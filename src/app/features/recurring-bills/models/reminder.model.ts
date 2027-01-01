import { OccurrenceStatus } from './recurring-bill.model';

export type ReminderType = 'BILL_DUE' | 'RENTER_DUE' | 'SPLIT_SETTLE' | 'CUSTOM';
export type ReminderRefType = 'RECURRING_OCCURRENCE' | 'RENTER_PAYMENT' | 'SPLIT' | 'NONE';
export type ReminderStatus = 'PENDING' | 'DISMISSED' | 'DONE' | 'CANCELLED';
export type ReminderChannel = 'IN_APP';

export interface ReminderOccurrence {
  id: number;
  billId: number;
  billName: string;
  dueDate: string;
  expectedAmount: number | null;
  status: OccurrenceStatus;
}

export interface ReminderResponse {
  id: number;
  type: ReminderType;
  refType: ReminderRefType;
  refId: number | null;
  title: string;
  message: string | null;
  remindAt: string;
  status: ReminderStatus;
  channel: ReminderChannel;
  occurrence: ReminderOccurrence | null;
  created: string;
  modified: string;
}

export interface ActiveRemindersResponse {
  reminders: ReminderResponse[];
}

export interface ReminderCountResponse {
  count: number;
}

export interface ReminderSnoozeRequest {
  days: number;
}

export interface ReminderCreateRequest {
  title: string;
  message?: string | null;
  remindAt: string;
}
