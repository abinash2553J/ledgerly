export type ReconciliationStatus = "matched" | "suggested" | "needs_review" | "unmatched" | "rejected"
export type TxDirection = "debit" | "credit"

export interface DemoTransaction {
  id: string
  date: string
  description: string
  merchant: string
  direction: TxDirection
  amountPaise: number
  status: ReconciliationStatus
  linkedReceiptId?: string
  exceptionType?: "missing_receipt" | "amount_mismatch" | "duplicate_receipt" | "ambiguous_merchant"
}

export interface DemoReceipt {
  id: string
  fileName: string
  merchant: string | null
  receiptDate: string | null
  totalPaise: number | null
  taxPaise: number | null
  invoiceNo: string | null
  extractionStatus: "extracted" | "needs_review"
}

export interface DemoMatchCandidate {
  id: string
  transactionId: string
  receiptId: string
  score: number
  status: "suggested" | "needs_review" | "matched" | "rejected"
  amountDeltaPaise: number
  dateDeltaDays: number
  reason: string
}

export const DEMO_BUSINESS_NAME = "Kaveri Craft & Office Supplies Pvt. Ltd."

export const DEMO_TRANSACTIONS: DemoTransaction[] = [
  {
    id: "tx-101",
    date: "2026-09-28",
    description: "UPI/DR/ABC STATIONERS/INV-4421",
    merchant: "ABC Stationers",
    direction: "debit",
    amountPaise: 485000,
    status: "matched",
    linkedReceiptId: "rcpt-201",
  },
  {
    id: "tx-102",
    date: "2026-09-26",
    description: "NEFT/CR/MALABAR RETAILERS/INV-091",
    merchant: "Malabar Retailers",
    direction: "credit",
    amountPaise: 6420000,
    status: "unmatched",
  },
  {
    id: "tx-103",
    date: "2026-09-24",
    description: "POS/BLUEDART EXPRESS COURIER",
    merchant: "BlueDart Express",
    direction: "debit",
    amountPaise: 194000,
    status: "suggested",
    linkedReceiptId: "rcpt-202",
  },
  {
    id: "tx-104",
    date: "2026-09-21",
    description: "UPI/DR/ZOHO CORP INDIA",
    merchant: "Zoho Corp",
    direction: "debit",
    amountPaise: 354000,
    status: "needs_review",
    linkedReceiptId: "rcpt-203",
    exceptionType: "amount_mismatch",
  },
  {
    id: "tx-105",
    date: "2026-09-18",
    description: "IMPS/DR/SHARMA PACKAGING",
    merchant: "Sharma Packaging",
    direction: "debit",
    amountPaise: 1280000,
    status: "unmatched",
    exceptionType: "missing_receipt",
  },
  {
    id: "tx-106",
    date: "2026-09-15",
    description: "POS/AIRTEL BUSINESS FIBER",
    merchant: "Airtel Business",
    direction: "debit",
    amountPaise: 235900,
    status: "matched",
    linkedReceiptId: "rcpt-204",
  },
  {
    id: "tx-107",
    date: "2026-09-10",
    description: "NEFT/CR/DECCAN TRADERS SETTLEMENT",
    merchant: "Deccan Traders",
    direction: "credit",
    amountPaise: 4180000,
    status: "unmatched",
  },
  {
    id: "tx-108",
    date: "2026-09-06",
    description: "UPI/DR/PRINTER HUB BENGALURU",
    merchant: "Printer Hub",
    direction: "debit",
    amountPaise: 760000,
    status: "needs_review",
    linkedReceiptId: "rcpt-205",
    exceptionType: "duplicate_receipt",
  },
]

export const DEMO_RECEIPTS: DemoReceipt[] = [
  {
    id: "rcpt-201",
    fileName: "abc-stationery-4421.pdf",
    merchant: "ABC Stationery",
    receiptDate: "2026-09-28",
    totalPaise: 485000,
    taxPaise: 73983,
    invoiceNo: "INV-4421",
    extractionStatus: "extracted",
  },
  {
    id: "rcpt-202",
    fileName: "bluedart-awb-882.jpg",
    merchant: "BlueDart Express",
    receiptDate: "2026-09-23",
    totalPaise: 194000,
    taxPaise: 29593,
    invoiceNo: "BD-882",
    extractionStatus: "extracted",
  },
  {
    id: "rcpt-203",
    fileName: "zoho-sept-renewal.pdf",
    merchant: "Zoho Corporation",
    receiptDate: "2026-09-21",
    totalPaise: 300000,
    taxPaise: 54000,
    invoiceNo: "ZH-9021",
    extractionStatus: "needs_review",
  },
  {
    id: "rcpt-204",
    fileName: "airtel-fiber-sep.pdf",
    merchant: "Airtel Business",
    receiptDate: "2026-09-15",
    totalPaise: 235900,
    taxPaise: 35985,
    invoiceNo: "AB-2026-09",
    extractionStatus: "extracted",
  },
  {
    id: "rcpt-205",
    fileName: "printer-hub-scan.png",
    merchant: "Printer Hub",
    receiptDate: "2026-09-06",
    totalPaise: 760000,
    taxPaise: null,
    invoiceNo: null,
    extractionStatus: "needs_review",
  },
]

export const DEMO_CANDIDATES: DemoMatchCandidate[] = [
  {
    id: "cand-1",
    transactionId: "tx-103",
    receiptId: "rcpt-202",
    score: 92,
    status: "suggested",
    amountDeltaPaise: 0,
    dateDeltaDays: 1,
    reason: "Exact amount (₹1,940.00), 1-day date proximity, strong merchant match.",
  },
  {
    id: "cand-2",
    transactionId: "tx-104",
    receiptId: "rcpt-203",
    score: 64,
    status: "needs_review",
    amountDeltaPaise: 54000,
    dateDeltaDays: 0,
    reason: "Same date and merchant, but bank debit exceeds receipt subtotal by ₹540.00 (likely 18% GST).",
  },
  {
    id: "cand-3",
    transactionId: "tx-108",
    receiptId: "rcpt-205",
    score: 68,
    status: "needs_review",
    amountDeltaPaise: 0,
    dateDeltaDays: 0,
    reason: "Exact amount and date, flagged for duplicate-receipt check and missing invoice number.",
  },
]

export function formatInr(paise: number): string {
  const rupees = paise / 100
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees)
}

export function computeWorkspaceMetrics(transactions: DemoTransaction[]) {
  const totalCount = transactions.length
  const matchedCount = transactions.filter((t) => t.status === "matched").length
  const needsReviewCount = transactions.filter(
    (t) => t.status === "needs_review" || t.status === "suggested",
  ).length
  const unmatchedCount = transactions.filter((t) => t.status === "unmatched").length
  const totalInflowsPaise = transactions
    .filter((t) => t.direction === "credit")
    .reduce((sum, t) => sum + t.amountPaise, 0)
  const totalOutflowsPaise = transactions
    .filter((t) => t.direction === "debit")
    .reduce((sum, t) => sum + t.amountPaise, 0)
  const unresolvedExceptionPaise = transactions
    .filter((t) => t.status !== "matched" && t.direction === "debit")
    .reduce((sum, t) => sum + t.amountPaise, 0)
  const progressPct = totalCount === 0 ? 0 : Math.round((matchedCount / totalCount) * 100)

  return {
    totalCount,
    matchedCount,
    needsReviewCount,
    unmatchedCount,
    totalInflowsPaise,
    totalOutflowsPaise,
    unresolvedExceptionPaise,
    progressPct,
  }
}
