import { z } from "zod"

const decimalStringSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Expected non-negative decimal string with up to 2 decimal places")

const lineItemSchema = z.object({
  description: z.string().trim().min(1),
  quantity: decimalStringSchema.nullable(),
  unit_price: decimalStringSchema.nullable(),
  line_total: decimalStringSchema.nullable(),
})

export const receiptExtractionRawSchema = z.object({
  document_type: z.enum(["receipt", "invoice", "unknown"]).default("unknown"),
  merchant: z.string().trim().min(1).nullable(),
  receipt_date: z.string().trim().nullable(),
  receipt_number: z.string().trim().min(1).nullable(),
  currency: z.enum(["INR"]).nullable(),
  subtotal: decimalStringSchema.nullable(),
  tax: decimalStringSchema.nullable(),
  discount: decimalStringSchema.nullable(),
  total: decimalStringSchema.nullable(),
  amount_paid: decimalStringSchema.nullable(),
  line_items: z.array(lineItemSchema).default([]),
  warnings: z.array(z.string()).default([]),
  field_confidence: z
    .object({
      merchant: z.number().min(0).max(1).default(0),
      receipt_date: z.number().min(0).max(1).default(0),
      total: z.number().min(0).max(1).default(0),
      currency: z.number().min(0).max(1).default(0),
    })
    .default({ merchant: 0, receipt_date: 0, total: 0, currency: 0 }),
})

export type ReceiptExtractionRaw = z.infer<typeof receiptExtractionRawSchema>

export interface NormalizedReceiptExtraction {
  documentType: "receipt" | "invoice" | "unknown"
  merchant: string | null
  receiptDate: string | null
  receiptNumber: string | null
  currency: "INR" | null
  subtotalPaise: number | null
  taxPaise: number | null
  discountPaise: number | null
  totalPaise: number | null
  amountPaidPaise: number | null
  lineItems: {
    description: string
    quantity: string | null
    unitPricePaise: number | null
    lineTotalPaise: number | null
  }[]
  warnings: string[]
  fieldConfidence: {
    merchant: number
    receipt_date: number
    total: number
    currency: number
  }
  extractionConfidence: number
  extractionStatus: "needs_review" | "complete"
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

/** Convert decimal rupee string to integer paise without float arithmetic. */
export function rupeesStringToPaise(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null
  const [whole, frac = ""] = trimmed.split(".")
  const paddedFrac = frac.padEnd(2, "0")
  return Number(whole) * 100 + Number(paddedFrac)
}

export function stripMarkdownFences(text: string): string {
  const trimmed = text.trim()
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return match ? match[1].trim() : trimmed
}

export function validateAndNormalizeExtraction(rawJsonText: string): NormalizedReceiptExtraction {
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(stripMarkdownFences(rawJsonText))
  } catch {
    throw new Error("MALFORMED_EXTRACTION_JSON")
  }

  const parsed = receiptExtractionRawSchema.safeParse(parsedJson)
  if (!parsed.success) {
    throw new Error("INVALID_EXTRACTION_SCHEMA")
  }

  const data = parsed.data
  const warnings = [...data.warnings]

  let receiptDate: string | null = data.receipt_date
  if (receiptDate !== null && !isValidIsoDate(receiptDate)) {
    receiptDate = null
    warnings.push("Invalid or ambiguous receipt date was cleared for manual review.")
  }

  const totalPaise = rupeesStringToPaise(data.total)
  const taxPaise = rupeesStringToPaise(data.tax)
  const subtotalPaise = rupeesStringToPaise(data.subtotal)
  const discountPaise = rupeesStringToPaise(data.discount)
  const amountPaidPaise = rupeesStringToPaise(data.amount_paid)

  const conf = data.field_confidence
  const minRequiredConf = Math.min(conf.merchant, conf.receipt_date, conf.total)
  const needsReview =
    data.merchant === null ||
    receiptDate === null ||
    totalPaise === null ||
    data.currency !== "INR" ||
    warnings.length > 0 ||
    minRequiredConf < 0.75

  return {
    documentType: data.document_type,
    merchant: data.merchant,
    receiptDate,
    receiptNumber: data.receipt_number,
    currency: data.currency,
    subtotalPaise,
    taxPaise,
    discountPaise,
    totalPaise,
    amountPaidPaise,
    lineItems: data.line_items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPricePaise: rupeesStringToPaise(item.unit_price),
      lineTotalPaise: rupeesStringToPaise(item.line_total),
    })),
    warnings,
    fieldConfidence: conf,
    extractionConfidence: Number(((conf.merchant + conf.receipt_date + conf.total) / 3).toFixed(2)),
    extractionStatus: needsReview ? "needs_review" : "complete",
  }
}
