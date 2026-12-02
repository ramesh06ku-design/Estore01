export interface LedgerEntry {
  _id: string;
  entryType: string;
  direction: "debit" | "credit";
  amountPaise: number;
  currency: "INR";
  referenceKey: string;
  sourceType: string;
  description: string;
  occurredAt: string;
  createdAt: string;
}
export interface LedgerPage {
  items: LedgerEntry[];
  nextCursor: string | null;
  outstandingBalancePaise: number;
}
export interface Invoice {
  _id: string;
  invoiceNumber: string;
  status: "draft" | "issued" | "paid" | "void";
  documentKind: "billing_statement" | "tax_invoice";
  periodStart: string;
  periodEnd: string;
  lineItems: Array<{
    ledgerEntryId: string;
    description: string;
    amountPaise: number;
  }>;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  taxConfigurationFinalized: boolean;
  issuedAt?: string;
  paidAt?: string;
  createdAt: string;
}
export interface InvoicePage {
  items: Invoice[];
  nextCursor: string | null;
}
export interface BillingOverview {
  subscription: unknown;
  ledger: LedgerPage;
  invoices: Invoice[];
  dailyFees: { totalPaise: number; count: number };
  commissions: { assessedPaise: number; reversedPaise: number };
}
