import assert from "node:assert/strict"
import test from "node:test"
import {
  isValidIsoDate,
  rupeesStringToPaise,
  validateAndNormalizeExtraction,
} from "../server/services/ai/receipt-schema"
import { extractReceiptFromBuffer } from "../server/services/ai/receipt-extractor"

test("rupeesStringToPaise converts decimal strings to integer paise without float drift", () => {
  assert.equal(rupeesStringToPaise("19.99"), 1999)
  assert.equal(rupeesStringToPaise("4850.00"), 485000)
  assert.equal(rupeesStringToPaise("100.5"), 10050)
  assert.equal(rupeesStringToPaise("0"), 0)
  assert.equal(rupeesStringToPaise(null), null)
  assert.equal(rupeesStringToPaise("-12.00"), null)
  assert.equal(rupeesStringToPaise("12.345"), null)
})

test("isValidIsoDate rejects impossible calendar dates", () => {
  assert.equal(isValidIsoDate("2026-09-28"), true)
  assert.equal(isValidIsoDate("2026-02-30"), false)
  assert.equal(isValidIsoDate("28-09-2026"), false)
})

test("validateAndNormalizeExtraction parses valid Gemini JSON into complete paise record", () => {
  const raw = JSON.stringify({
    document_type: "invoice",
    merchant: "ABC Stationery",
    receipt_date: "2026-09-28",
    receipt_number: "INV-4421",
    currency: "INR",
    subtotal: "4110.17",
    tax: "739.83",
    discount: null,
    total: "4850.00",
    amount_paid: "4850.00",
    line_items: [
      { description: "A4 Paper Reams", quantity: "10", unit_price: "411.02", line_total: "4110.17" },
    ],
    warnings: [],
    field_confidence: { merchant: 0.96, receipt_date: 0.94, total: 0.98, currency: 0.99 },
  })

  const normalized = validateAndNormalizeExtraction(raw)
  assert.equal(normalized.extractionStatus, "complete")
  assert.equal(normalized.totalPaise, 485000)
  assert.equal(normalized.taxPaise, 73983)
  assert.equal(normalized.lineItems[0].unitPricePaise, 41102)
})

test("validateAndNormalizeExtraction keeps uncertain/invalid fields null and flags needs_review", () => {
  const raw = JSON.stringify({
    document_type: "receipt",
    merchant: "Zoho Corp",
    receipt_date: "2026-02-30",
    receipt_number: null,
    currency: "INR",
    subtotal: null,
    tax: null,
    discount: null,
    total: null,
    amount_paid: null,
    line_items: [],
    warnings: [],
    field_confidence: { merchant: 0.85, receipt_date: 0.4, total: 0.2, currency: 0.9 },
  })

  const normalized = validateAndNormalizeExtraction(raw)
  assert.equal(normalized.extractionStatus, "needs_review")
  assert.equal(normalized.receiptDate, null)
  assert.equal(normalized.totalPaise, null)
  assert.ok(normalized.warnings.length >= 1)
})

test("validateAndNormalizeExtraction rejects malformed JSON and schema mismatches", () => {
  assert.throws(() => validateAndNormalizeExtraction("not json"), /MALFORMED_EXTRACTION_JSON/)
  assert.throws(
    () => validateAndNormalizeExtraction(JSON.stringify({ total: 123 })),
    /INVALID_EXTRACTION_SCHEMA/,
  )
})

test("extractReceiptFromBuffer uses explicit demo fixture when GEMINI_API_KEY is unset", async () => {
  const prev = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  try {
    const res = await extractReceiptFromBuffer({
      buffer: Buffer.from("fake-image-bytes"),
      mimeType: "image/png",
      originalFilename: "office-chai.png",
    })
    assert.equal(res.aiAvailable, false)
    assert.equal(res.provider, "demo_fixture")
    assert.equal(res.extraction.extractionStatus, "needs_review")
    assert.equal(res.extraction.totalPaise, null)
  } finally {
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev
  }
})
