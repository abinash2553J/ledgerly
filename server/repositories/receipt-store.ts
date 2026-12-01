import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { NormalizedReceiptExtraction } from "../services/ai/receipt-schema"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.resolve(__dirname, "../../uploads")

export interface StoredReceipt {
  id: string
  businessId: string
  originalFilename: string
  mimeType: string
  fileSizeBytes: number
  merchant: string | null
  receiptDate: string | null
  receiptNumber: string | null
  currency: "INR" | null
  totalPaise: number | null
  taxPaise: number | null
  subtotalPaise: number | null
  lineItems: NormalizedReceiptExtraction["lineItems"]
  warnings: string[]
  extractionStatus: "needs_review" | "complete"
  extractionConfidence: number | null
  provider: "gemini" | "demo_fixture" | "seeded_demo"
  userCorrected: boolean
  hasFile: boolean
  createdAt: string
}

interface InternalReceiptRecord extends StoredReceipt {
  storageKey: string | null
}

const DEMO_BUSINESS_ID = "demo-kaveri-craft"

const SEEDED_RECEIPTS: InternalReceiptRecord[] = [
  {
    id: "rcpt-201",
    businessId: DEMO_BUSINESS_ID,
    storageKey: null,
    originalFilename: "abc-stationery-4421.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 84210,
    merchant: "ABC Stationery",
    receiptDate: "2026-09-28",
    receiptNumber: "INV-4421",
    currency: "INR",
    totalPaise: 485000,
    taxPaise: 73983,
    subtotalPaise: 411017,
    lineItems: [],
    warnings: [],
    extractionStatus: "complete",
    extractionConfidence: 0.96,
    provider: "seeded_demo",
    userCorrected: false,
    hasFile: false,
    createdAt: "2026-09-28T10:15:00.000Z",
  },
  {
    id: "rcpt-202",
    businessId: DEMO_BUSINESS_ID,
    storageKey: null,
    originalFilename: "bluedart-awb-882.jpg",
    mimeType: "image/jpeg",
    fileSizeBytes: 124500,
    merchant: "BlueDart Express",
    receiptDate: "2026-09-23",
    receiptNumber: "BD-882",
    currency: "INR",
    totalPaise: 194000,
    taxPaise: 29593,
    subtotalPaise: 164407,
    lineItems: [],
    warnings: [],
    extractionStatus: "complete",
    extractionConfidence: 0.93,
    provider: "seeded_demo",
    userCorrected: false,
    hasFile: false,
    createdAt: "2026-09-23T14:20:00.000Z",
  },
  {
    id: "rcpt-203",
    businessId: DEMO_BUSINESS_ID,
    storageKey: null,
    originalFilename: "zoho-sept-renewal.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 91200,
    merchant: "Zoho Corporation",
    receiptDate: "2026-09-21",
    receiptNumber: "ZH-9021",
    currency: "INR",
    totalPaise: 300000,
    taxPaise: 54000,
    subtotalPaise: 246000,
    lineItems: [],
    warnings: ["Receipt subtotal differs from bank debit by ₹540.00 (18% GST)."],
    extractionStatus: "needs_review",
    extractionConfidence: 0.72,
    provider: "seeded_demo",
    userCorrected: false,
    hasFile: false,
    createdAt: "2026-09-21T09:10:00.000Z",
  },
  {
    id: "rcpt-204",
    businessId: DEMO_BUSINESS_ID,
    storageKey: null,
    originalFilename: "airtel-fiber-sep.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 68120,
    merchant: "Airtel Business",
    receiptDate: "2026-09-15",
    receiptNumber: "AB-2026-09",
    currency: "INR",
    totalPaise: 235900,
    taxPaise: 35985,
    subtotalPaise: 199915,
    lineItems: [],
    warnings: [],
    extractionStatus: "complete",
    extractionConfidence: 0.95,
    provider: "seeded_demo",
    userCorrected: false,
    hasFile: false,
    createdAt: "2026-09-15T11:45:00.000Z",
  },
  {
    id: "rcpt-205",
    businessId: DEMO_BUSINESS_ID,
    storageKey: null,
    originalFilename: "printer-hub-scan.png",
    mimeType: "image/png",
    fileSizeBytes: 215400,
    merchant: "Printer Hub",
    receiptDate: "2026-09-06",
    receiptNumber: null,
    currency: "INR",
    totalPaise: 760000,
    taxPaise: null,
    subtotalPaise: null,
    lineItems: [],
    warnings: ["Invoice number not legible on scan."],
    extractionStatus: "needs_review",
    extractionConfidence: 0.68,
    provider: "seeded_demo",
    userCorrected: false,
    hasFile: false,
    createdAt: "2026-09-06T16:05:00.000Z",
  },
]

// shortcut: in-memory + local uploads/ store for hackathon demo; swap for Supabase PostgreSQL + private Storage bucket
const records = new Map<string, InternalReceiptRecord>(
  SEEDED_RECEIPTS.map((r) => [r.id, r]),
)

function toPublicReceipt(rec: InternalReceiptRecord): StoredReceipt {
  const { storageKey: _hidden, ...pub } = rec
  return pub
}

export function listReceipts(filter?: { status?: string; q?: string }): StoredReceipt[] {
  const q = filter?.q?.trim().toLowerCase() ?? ""
  const status = filter?.status?.trim() ?? ""
  return Array.from(records.values())
    .filter((r) => {
      if (status && status !== "all" && r.extractionStatus !== status) return false
      if (!q) return true
      return (
        r.originalFilename.toLowerCase().includes(q) ||
        (r.merchant?.toLowerCase().includes(q) ?? false) ||
        (r.receiptNumber?.toLowerCase().includes(q) ?? false)
      )
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toPublicReceipt)
}

export function getReceipt(id: string): StoredReceipt | null {
  const rec = records.get(id)
  return rec ? toPublicReceipt(rec) : null
}

export function createReceiptFromUpload(params: {
  buffer: Buffer
  originalFilename: string
  mimeType: string
  provider: "gemini" | "demo_fixture"
  extraction: NormalizedReceiptExtraction
}): StoredReceipt {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  const id = `rcpt-${crypto.randomUUID().slice(0, 8)}`
  const storageKey = `${crypto.randomUUID()}${path.extname(params.originalFilename).toLowerCase()}`
  fs.writeFileSync(path.join(UPLOADS_DIR, storageKey), params.buffer)

  const record: InternalReceiptRecord = {
    id,
    businessId: DEMO_BUSINESS_ID,
    storageKey,
    originalFilename: params.originalFilename,
    mimeType: params.mimeType,
    fileSizeBytes: params.buffer.byteLength,
    merchant: params.extraction.merchant,
    receiptDate: params.extraction.receiptDate,
    receiptNumber: params.extraction.receiptNumber,
    currency: params.extraction.currency,
    totalPaise: params.extraction.totalPaise,
    taxPaise: params.extraction.taxPaise,
    subtotalPaise: params.extraction.subtotalPaise,
    lineItems: params.extraction.lineItems,
    warnings: params.extraction.warnings,
    extractionStatus: params.extraction.extractionStatus,
    extractionConfidence: params.extraction.extractionConfidence,
    provider: params.provider,
    userCorrected: false,
    hasFile: true,
    createdAt: new Date().toISOString(),
  }

  records.set(id, record)
  return toPublicReceipt(record)
}

export function updateReceiptFields(
  id: string,
  patch: {
    merchant?: string | null
    receiptDate?: string | null
    receiptNumber?: string | null
    totalPaise?: number | null
    taxPaise?: number | null
  },
): StoredReceipt | null {
  const existing = records.get(id)
  if (!existing) return null

  const merchant = patch.merchant !== undefined ? patch.merchant : existing.merchant
  const receiptDate = patch.receiptDate !== undefined ? patch.receiptDate : existing.receiptDate
  const receiptNumber =
    patch.receiptNumber !== undefined ? patch.receiptNumber : existing.receiptNumber
  const totalPaise = patch.totalPaise !== undefined ? patch.totalPaise : existing.totalPaise
  const taxPaise = patch.taxPaise !== undefined ? patch.taxPaise : existing.taxPaise

  const complete = Boolean(merchant && receiptDate && totalPaise !== null && totalPaise > 0)
  const updated: InternalReceiptRecord = {
    ...existing,
    merchant,
    receiptDate,
    receiptNumber,
    totalPaise,
    taxPaise,
    userCorrected: true,
    warnings: complete ? [] : existing.warnings,
    extractionStatus: complete ? "complete" : "needs_review",
  }

  records.set(id, updated)
  return toPublicReceipt(updated)
}

export function readPrivateReceiptFile(
  id: string,
): { buffer: Buffer; mimeType: string; originalFilename: string } | null {
  const rec = records.get(id)
  if (!rec?.storageKey) return null
  const fullPath = path.join(UPLOADS_DIR, rec.storageKey)
  if (!fs.existsSync(fullPath)) return null
  return {
    buffer: fs.readFileSync(fullPath),
    mimeType: rec.mimeType,
    originalFilename: rec.originalFilename,
  }
}
