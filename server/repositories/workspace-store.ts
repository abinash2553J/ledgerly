import crypto from "node:crypto"
import {
  findDuplicateReceiptIds,
  scoreMatchCandidate,
  type MatchEvidence,
} from "../services/reconciliation/matcher"
import type { NormalizedReceiptExtraction } from "../services/ai/receipt-schema"
import { listReceipts, type StoredReceipt } from "./receipt-store"

export type TransactionStatus = "unmatched" | "suggested" | "needs_review" | "matched"

export interface StoredTransaction {
  id: string
  businessId: string
  importBatchId: string
  date: string
  description: string
  merchant: string
  direction: "debit" | "credit"
  amountPaise: number
  reference: string | null
  status: TransactionStatus
  fingerprint: string
  sourceRow?: Record<string, string>
  createdAt: string
}

export interface StoredMatch {
  id: string
  businessId: string
  transactionId: string
  receiptId: string
  score: number
  status: "suggested" | "needs_review" | "confirmed" | "rejected" | "reopened"
  evidence: MatchEvidence
  confirmedAt: string | null
  createdAt: string
}

export interface AuditEvent {
  id: string
  businessId: string
  actor: string
  entityType: "match" | "import" | "receipt" | "report"
  entityId: string
  action: string
  details: Record<string, unknown>
  createdAt: string
}

export interface StoredReport {
  id: string
  month: string
  generatedAt: string
  provider: "gemini" | "deterministic_demo"
  facts: {
    inflowsPaise: number
    outflowsPaise: number
    netMovementPaise: number
    totalCount: number
    matchedCount: number
    needsReviewCount: number
    unmatchedCount: number
    unresolvedExceptionPaise: number
    progressPct: number
    exceptions: { id: string; date: string; merchant: string; amountPaise: number; reason: string }[]
  }
  narrative: {
    title: string
    executive_summary: string
    highlights: string[]
    items_to_review: { type: string; description: string; suggested_action: string }[]
    closing_note: string
  }
}

export const DEMO_BUSINESS_ID = "demo-kaveri-craft"
export const DEMO_BUSINESS_NAME = "Kaveri Craft & Office Supplies Pvt. Ltd."

function makeFingerprint(date: string, description: string, direction: string, amountPaise: number, reference: string | null) {
  const normDesc = description.trim().toLowerCase().replace(/\s+/g, " ")
  const signed = direction === "credit" ? amountPaise : -amountPaise
  return crypto
    .createHash("sha256")
    .update(`${DEMO_BUSINESS_ID}|${date}|${normDesc}|${signed}|${reference ?? ""}`)
    .digest("hex")
    .slice(0, 24)
}

const INITIAL_TRANSACTIONS: Omit<StoredTransaction, "fingerprint">[] = [
  {
    id: "tx-101",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-28",
    description: "UPI/DR/ABC STATIONERS/INV-4421",
    merchant: "ABC Stationers",
    direction: "debit",
    amountPaise: 485000,
    reference: "INV-4421",
    status: "matched",
    createdAt: "2026-09-28T10:00:00.000Z",
  },
  {
    id: "tx-102",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-26",
    description: "NEFT/CR/MALABAR RETAILERS/INV-091",
    merchant: "Malabar Retailers",
    direction: "credit",
    amountPaise: 6420000,
    reference: "NEFT-091",
    status: "unmatched",
    createdAt: "2026-09-26T11:00:00.000Z",
  },
  {
    id: "tx-103",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-24",
    description: "POS/BLUEDART EXPRESS COURIER",
    merchant: "BlueDart Express",
    direction: "debit",
    amountPaise: 194000,
    reference: "BD-882",
    status: "suggested",
    createdAt: "2026-09-24T12:00:00.000Z",
  },
  {
    id: "tx-104",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-21",
    description: "UPI/DR/ZOHO CORP INDIA",
    merchant: "Zoho Corp",
    direction: "debit",
    amountPaise: 354000,
    reference: "ZH-9021",
    status: "needs_review",
    createdAt: "2026-09-21T09:00:00.000Z",
  },
  {
    id: "tx-105",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-18",
    description: "IMPS/DR/SHARMA PACKAGING",
    merchant: "Sharma Packaging",
    direction: "debit",
    amountPaise: 1280000,
    reference: "IMPS-8821",
    status: "unmatched",
    createdAt: "2026-09-18T14:00:00.000Z",
  },
  {
    id: "tx-106",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-15",
    description: "POS/AIRTEL BUSINESS FIBER",
    merchant: "Airtel Business",
    direction: "debit",
    amountPaise: 235900,
    reference: "AB-2026-09",
    status: "matched",
    createdAt: "2026-09-15T11:00:00.000Z",
  },
  {
    id: "tx-107",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-10",
    description: "NEFT/CR/DECCAN TRADERS SETTLEMENT",
    merchant: "Deccan Traders",
    direction: "credit",
    amountPaise: 4180000,
    reference: "NEFT-402",
    status: "unmatched",
    createdAt: "2026-09-10T15:00:00.000Z",
  },
  {
    id: "tx-108",
    businessId: DEMO_BUSINESS_ID,
    importBatchId: "batch-demo-sep",
    date: "2026-09-06",
    description: "UPI/DR/PRINTER HUB BENGALURU",
    merchant: "Printer Hub",
    direction: "debit",
    amountPaise: 760000,
    reference: null,
    status: "needs_review",
    createdAt: "2026-09-06T16:00:00.000Z",
  },
]

const transactions = new Map<string, StoredTransaction>()
const matches = new Map<string, StoredMatch>()
const auditEvents: AuditEvent[] = []
const reports = new Map<string, StoredReport>()
const idempotencyCache = new Map<string, StoredMatch>()

function seedWorkspace() {
  transactions.clear()
  matches.clear()
  auditEvents.length = 0
  reports.clear()
  idempotencyCache.clear()

  for (const t of INITIAL_TRANSACTIONS) {
    transactions.set(t.id, {
      ...t,
      fingerprint: makeFingerprint(t.date, t.description, t.direction, t.amountPaise, t.reference),
    })
  }

  // Seed two already-confirmed 1:1 matches (tx-101 <-> rcpt-201, tx-106 <-> rcpt-204)
  matches.set("match-seed-1", {
    id: "match-seed-1",
    businessId: DEMO_BUSINESS_ID,
    transactionId: "tx-101",
    receiptId: "rcpt-201",
    score: 95,
    status: "confirmed",
    evidence: {
      amountScore: 55,
      merchantScore: 20,
      dateScore: 15,
      directionScore: 5,
      amountDeltaPaise: 0,
      dateDeltaDays: 0,
      merchantSimilarity: 0.8,
      duplicateReceiptWarning: false,
      summary: "Exact amount match, same date, strong merchant match.",
    },
    confirmedAt: "2026-09-28T11:00:00.000Z",
    createdAt: "2026-09-28T10:30:00.000Z",
  })

  matches.set("match-seed-2", {
    id: "match-seed-2",
    businessId: DEMO_BUSINESS_ID,
    transactionId: "tx-106",
    receiptId: "rcpt-204",
    score: 100,
    status: "confirmed",
    evidence: {
      amountScore: 55,
      merchantScore: 25,
      dateScore: 15,
      directionScore: 5,
      amountDeltaPaise: 0,
      dateDeltaDays: 0,
      merchantSimilarity: 1,
      duplicateReceiptWarning: false,
      summary: "Exact amount match, same date, strong merchant match.",
    },
    confirmedAt: "2026-09-15T12:00:00.000Z",
    createdAt: "2026-09-15T11:50:00.000Z",
  })

  recomputeCandidates()
}

export function resetDemoWorkspace() {
  seedWorkspace()
}

export function listTransactions(filter?: {
  status?: string
  q?: string
  from?: string
  to?: string
}): StoredTransaction[] {
  const q = filter?.q?.trim().toLowerCase() ?? ""
  const status = filter?.status?.trim() ?? ""
  return Array.from(transactions.values())
    .filter((t) => {
      if (status && status !== "all" && t.status !== status) return false
      if (filter?.from && t.date < filter.from) return false
      if (filter?.to && t.date > filter.to) return false
      if (!q) return true
      return (
        t.description.toLowerCase().includes(q) ||
        t.merchant.toLowerCase().includes(q) ||
        (t.reference?.toLowerCase().includes(q) ?? false)
      )
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

export function commitImportedTransactions(
  rows: {
    date: string
    description: string
    merchant: string
    direction: "debit" | "credit"
    amountPaise: number
    reference: string | null
    sourceRow: Record<string, string>
  }[],
): { batchId: string; importedCount: number; duplicateCount: number } {
  const batchId = `batch-${crypto.randomUUID().slice(0, 8)}`
  const existingFingerprints = new Set(Array.from(transactions.values()).map((t) => t.fingerprint))

  let importedCount = 0
  let duplicateCount = 0

  for (const row of rows) {
    const fp = makeFingerprint(row.date, row.description, row.direction, row.amountPaise, row.reference)
    if (existingFingerprints.has(fp)) {
      duplicateCount += 1
      continue
    }
    existingFingerprints.add(fp)
    const id = `tx-${crypto.randomUUID().slice(0, 8)}`
    transactions.set(id, {
      id,
      businessId: DEMO_BUSINESS_ID,
      importBatchId: batchId,
      date: row.date,
      description: row.description,
      merchant: row.merchant,
      direction: row.direction,
      amountPaise: row.amountPaise,
      reference: row.reference,
      status: "unmatched",
      fingerprint: fp,
      sourceRow: row.sourceRow,
      createdAt: new Date().toISOString(),
    })
    importedCount += 1
  }

  auditEvents.push({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    businessId: DEMO_BUSINESS_ID,
    actor: "demo_user",
    entityType: "import",
    entityId: batchId,
    action: "bank_statement_committed",
    details: { importedCount, duplicateCount },
    createdAt: new Date().toISOString(),
  })

  recomputeCandidates()
  return { batchId, importedCount, duplicateCount }
}

export function recomputeCandidates(): StoredMatch[] {
  const receipts = listReceipts()
  const dupes = findDuplicateReceiptIds(receipts)

  const confirmedTxIds = new Set<string>()
  const confirmedRcptIds = new Set<string>()
  const rejectedPairs = new Set<string>()

  for (const m of matches.values()) {
    if (m.status === "confirmed") {
      confirmedTxIds.add(m.transactionId)
      confirmedRcptIds.add(m.receiptId)
    } else if (m.status === "rejected") {
      rejectedPairs.add(`${m.transactionId}|${m.receiptId}`)
    }
  }

  // Clear non-confirmed, non-rejected candidates before recomputing.
  for (const [id, m] of matches.entries()) {
    if (m.status === "suggested" || m.status === "needs_review" || m.status === "reopened") {
      matches.delete(id)
    }
  }

  for (const tx of transactions.values()) {
    if (confirmedTxIds.has(tx.id)) {
      tx.status = "matched"
      continue
    }
    let bestStatus: TransactionStatus = "unmatched"
    for (const rcpt of receipts) {
      if (confirmedRcptIds.has(rcpt.id)) continue
      if (rejectedPairs.has(`${tx.id}|${rcpt.id}`)) continue

      const scored = scoreMatchCandidate({
        transaction: tx,
        receipt: rcpt,
        duplicateReceiptIds: dupes,
      })
      if (!scored.eligible || !scored.status) continue

      const id = `match-${tx.id}-${rcpt.id}`
      matches.set(id, {
        id,
        businessId: DEMO_BUSINESS_ID,
        transactionId: tx.id,
        receiptId: rcpt.id,
        score: scored.score,
        status: scored.status,
        evidence: scored.evidence,
        confirmedAt: null,
        createdAt: new Date().toISOString(),
      })

      if (scored.status === "suggested") bestStatus = "suggested"
      else if (bestStatus === "unmatched") bestStatus = "needs_review"
    }
    tx.status = bestStatus
  }

  return listCandidates()
}

export function listCandidates(transactionId?: string): StoredMatch[] {
  return Array.from(matches.values())
    .filter((m) => (transactionId ? m.transactionId === transactionId : true))
    .sort((a, b) => b.score - a.score)
}

export function confirmMatch(
  matchId: string,
  idempotencyKey?: string,
): { ok: true; match: StoredMatch } | { ok: false; code: "NOT_FOUND" | "CONFLICT_ALREADY_MATCHED"; message: string } {
  if (idempotencyKey && idempotencyCache.has(idempotencyKey)) {
    return { ok: true, match: idempotencyCache.get(idempotencyKey)! }
  }

  const target = matches.get(matchId)
  if (!target) {
    return { ok: false, code: "NOT_FOUND", message: "Match candidate not found." }
  }

  if (target.status === "confirmed") {
    if (idempotencyKey) idempotencyCache.set(idempotencyKey, target)
    return { ok: true, match: target }
  }

  // Enforce strict 1:1 constraint: neither tx nor receipt may have another active confirmed match.
  for (const m of matches.values()) {
    if (m.status === "confirmed" && (m.transactionId === target.transactionId || m.receiptId === target.receiptId)) {
      return {
        ok: false,
        code: "CONFLICT_ALREADY_MATCHED",
        message: "Transaction or receipt is already confirmed in another active match.",
      }
    }
  }

  const now = new Date().toISOString()
  target.status = "confirmed"
  target.confirmedAt = now

  const tx = transactions.get(target.transactionId)
  if (tx) tx.status = "matched"

  // Reject competing unconfirmed candidates for either side.
  for (const m of matches.values()) {
    if (
      m.id !== target.id &&
      m.status !== "confirmed" &&
      (m.transactionId === target.transactionId || m.receiptId === target.receiptId)
    ) {
      m.status = "rejected"
    }
  }

  auditEvents.push({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    businessId: DEMO_BUSINESS_ID,
    actor: "demo_user",
    entityType: "match",
    entityId: target.id,
    action: "match_confirmed",
    details: { transactionId: target.transactionId, receiptId: target.receiptId, score: target.score },
    createdAt: now,
  })

  if (idempotencyKey) idempotencyCache.set(idempotencyKey, target)
  return { ok: true, match: target }
}

export function rejectMatch(matchId: string): StoredMatch | null {
  const target = matches.get(matchId)
  if (!target) return null
  target.status = "rejected"
  auditEvents.push({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    businessId: DEMO_BUSINESS_ID,
    actor: "demo_user",
    entityType: "match",
    entityId: target.id,
    action: "match_rejected",
    details: { transactionId: target.transactionId, receiptId: target.receiptId },
    createdAt: new Date().toISOString(),
  })
  recomputeCandidates()
  return target
}

export function reopenMatch(matchId: string): StoredMatch | null {
  const target = matches.get(matchId)
  if (!target) return null
  target.status = "reopened"
  target.confirmedAt = null
  auditEvents.push({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    businessId: DEMO_BUSINESS_ID,
    actor: "demo_user",
    entityType: "match",
    entityId: target.id,
    action: "match_reopened",
    details: { transactionId: target.transactionId, receiptId: target.receiptId },
    createdAt: new Date().toISOString(),
  })
  recomputeCandidates()
  return matches.get(matchId) ?? target
}

export function createManualMatch(
  transactionId: string,
  receiptId: string,
): { ok: true; match: StoredMatch } | { ok: false; code: "NOT_FOUND" | "CONFLICT_ALREADY_MATCHED"; message: string } {
  const tx = transactions.get(transactionId)
  const rcpt = listReceipts().find((r) => r.id === receiptId)
  if (!tx || !rcpt) {
    return { ok: false, code: "NOT_FOUND", message: "Transaction or receipt not found." }
  }
  for (const m of matches.values()) {
    if (m.status === "confirmed" && (m.transactionId === transactionId || m.receiptId === receiptId)) {
      return {
        ok: false,
        code: "CONFLICT_ALREADY_MATCHED",
        message: "Transaction or receipt is already confirmed.",
      }
    }
  }

  const scored = scoreMatchCandidate({
    transaction: tx,
    receipt: rcpt,
    duplicateReceiptIds: new Set<string>(),
  })
  const id = `match-manual-${tx.id}-${rcpt.id}`
  const match: StoredMatch = {
    id,
    businessId: DEMO_BUSINESS_ID,
    transactionId,
    receiptId,
    score: scored.score,
    status: "needs_review",
    evidence: {
      ...scored.evidence,
      summary: `Manual candidate created for review. ${scored.evidence.summary}`,
    },
    confirmedAt: null,
    createdAt: new Date().toISOString(),
  }
  matches.set(id, match)
  tx.status = "needs_review"
  return { ok: true, match }
}

export function getWorkspaceOverview(month?: string) {
  const allTx = listTransactions()
  const filtered = month ? allTx.filter((t) => t.date.startsWith(month)) : allTx
  const totalCount = filtered.length
  const matchedCount = filtered.filter((t) => t.status === "matched").length
  const needsReviewCount = filtered.filter(
    (t) => t.status === "needs_review" || t.status === "suggested",
  ).length
  const unmatchedCount = filtered.filter((t) => t.status === "unmatched").length
  const inflowsPaise = filtered
    .filter((t) => t.direction === "credit")
    .reduce((s, t) => s + t.amountPaise, 0)
  const outflowsPaise = filtered
    .filter((t) => t.direction === "debit")
    .reduce((s, t) => s + t.amountPaise, 0)
  const unresolvedExceptionPaise = filtered
    .filter((t) => t.status !== "matched" && t.direction === "debit")
    .reduce((s, t) => s + t.amountPaise, 0)
  const progressPct = totalCount === 0 ? 0 : Math.round((matchedCount / totalCount) * 100)

  return {
    businessName: DEMO_BUSINESS_NAME,
    isDemo: true,
    totalCount,
    matchedCount,
    needsReviewCount,
    unmatchedCount,
    inflowsPaise,
    outflowsPaise,
    netMovementPaise: inflowsPaise - outflowsPaise,
    unresolvedExceptionPaise,
    progressPct,
    receiptCount: listReceipts().length,
    auditCount: auditEvents.length,
  }
}

export function saveReport(report: StoredReport) {
  reports.set(report.id, report)
}

export function listReports(): StoredReport[] {
  return Array.from(reports.values()).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))
}

export function getReport(id: string): StoredReport | null {
  return reports.get(id) ?? null
}

// Initialize seeded workspace on module load.
seedWorkspace()

export type { NormalizedReceiptExtraction, StoredReceipt }
