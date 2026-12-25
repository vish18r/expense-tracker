// Response shapes of the admin and ledger endpoints (mirrors the backend DTO records).

export type LedgerEventType = 'UPI_SALE' | 'CASH_SALE' | 'SETTLEMENT' | 'REFUND' | 'EXPENSE' | 'OTHER' | 'REVERSAL';
export type LedgerDirection = 'CREDIT' | 'DEBIT';

export type LedgerEntry = {
  id: string;
  entryNumber: number;
  occurredAt: string;
  payerName: string | null;
  amount: number;
  direction: LedgerDirection;
  eventType: LedgerEventType;
  source: string;
  enteredBy: string | null;
  enteredByName: string | null;
  note: string | null;
  reversesEntryId: string | null;
  reversalReason: string | null;
  reversed: boolean;
  createdAt: string;
};

export type EventTotal = { eventType: string; credits: number; debits: number; count: number };
export type UserTotal = {
  userId: string | null;
  name: string | null;
  credits: number;
  debits: number;
  net: number;
  sales: number;
  count: number;
};
export type LedgerTotals = {
  credits: number;
  debits: number;
  net: number;
  sales: number;
  paymentCount: number;
  byEventType: EventTotal[];
  byUser: UserTotal[] | null;
};
export type LedgerSummary = { date: string; totals: LedgerTotals };

export type Page<T> = { items: T[]; page: number; size: number; totalItems: number; totalPages: number; hasNext: boolean };

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'SUPER_ADMIN' | 'STAFF' | 'USER' | 'ADMIN' | 'GENERAL_USER';
  firstName: string | null;
  lastName: string | null;
  shopName: string | null;
  lastLoginAt: string | null;
  verified: boolean;
  enabled: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  createdAt: string;
};

export type AuditEntry = {
  id: string;
  occurredAt: string;
  actorId: string | null;
  action: string;
  targetId: string | null;
  detail: string | null;
  ipAddress: string | null;
};

export type ReverseResult = { reversal: LedgerEntry; corrected: LedgerEntry | null };
