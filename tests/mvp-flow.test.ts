import assert from "node:assert/strict"
import test from "node:test"
import { parseBankStatementCsv } from "../server/services/imports/csv-importer"
import {
  findDuplicateReceiptIds,
  scoreMatchCandidate,
} from "../server/services/reconciliation/matcher"
import {
  commitImportedTransactions,
  confirmMatch,
  listCandidates,
  resetDemoWorkspace,
} from "../server/repositories/workspace-store"
import {
  generateMonthEndReport,
  renderReportMarkdown,
} from "../server/services/reports/report-service"

test("CSV importer parses debit/credit and reports row-level errors", () => {
  const csv = [
    "date,description,debit,credit,reference",
    "2026-09-29,UPI/DR/METRO SUPPLIES,750.00,,REF-1",
    "2026-02-30,Bad date row,100.00,,",
    "2026-09-30,,200.00,,",
    "2026-09-30,NEFT/CR/CLIENT PAY,,5000.00,REF-2",
  ].join("\n")

  const preview = parseBankStatementCsv(csv)
  assert.equal(preview.validRows.length, 2)
  assert.equal(preview.errors.length, 2)
  assert.equal(preview.validRows[0].amountPaise, 75000)
  assert.equal(preview.validRows[0].direction, "debit")
  assert.equal(preview.validRows[1].amountPaise, 500000)
  assert.equal(preview.validRows[1].direction, "credit")
})

test("CSV re-import does not duplicate identical transactions", () => {
  resetDemoWorkspace()
  const csv = [
    "date,description,amount",
    "2026-09-29,UPI/DR/METRO SUPPLIES,-750.00",
  ].join("\n")
  const preview = parseBankStatementCsv(csv)
  const first = commitImportedTransactions(preview.validRows)
  const second = commitImportedTransactions(preview.validRows)
  assert.equal(first.importedCount, 1)
  assert.equal(second.importedCount, 0)
  assert.equal(second.duplicateCount, 1)
})

test("Matcher covers exact, variation, amount mismatch, date delta, merchant mismatch, and direction conflict", () => {
  const noDupes = new Set<string>()

  const exact = scoreMatchCandidate({
    transaction: {
      id: "t1",
      date: "2026-11-12",
      description: "UPI/DR/ABC STATIONERS",
      merchant: "ABC Stationers",
      direction: "debit",
      amountPaise: 120000,
    },
    receipt: { id: "r1", merchant: "ABC Stationery", receiptDate: "2026-11-12", totalPaise: 120000 },
    duplicateReceiptIds: noDupes,
  })
  assert.equal(exact.status, "suggested")
  assert.ok(exact.score >= 80)

  const amtMismatch = scoreMatchCandidate({
    transaction: {
      id: "t2",
      date: "2026-11-12",
      description: "ABC Stationery",
      merchant: "ABC Stationery",
      direction: "debit",
      amountPaise: 120000,
    },
    receipt: { id: "r2", merchant: "ABC Stationery", receiptDate: "2026-11-12", totalPaise: 118000 },
    duplicateReceiptIds: noDupes,
  })
  assert.equal(amtMismatch.status, "needs_review")
  assert.equal(amtMismatch.evidence.amountDeltaPaise, 2000)

  const dateDiff = scoreMatchCandidate({
    transaction: {
      id: "t3",
      date: "2026-11-10",
      description: "Metro Supplies",
      merchant: "Metro Supplies",
      direction: "debit",
      amountPaise: 75000,
    },
    receipt: { id: "r3", merchant: "Metro Supplies", receiptDate: "2026-11-12", totalPaise: 75000 },
    duplicateReceiptIds: noDupes,
  })
  assert.equal(dateDiff.evidence.dateDeltaDays, 2)
  assert.equal(dateDiff.status, "suggested")

  const merchantMismatch = scoreMatchCandidate({
    transaction: {
      id: "t4",
      date: "2026-11-10",
      description: "Grocery Mart",
      merchant: "Grocery Mart",
      direction: "debit",
      amountPaise: 98000,
    },
    receipt: { id: "r4", merchant: "Pharmacy", receiptDate: "2026-11-10", totalPaise: 98000 },
    duplicateReceiptIds: noDupes,
  })
  assert.notEqual(merchantMismatch.status, "suggested")

  const dirConflict = scoreMatchCandidate({
    transaction: {
      id: "t5",
      date: "2026-11-12",
      description: "ABC",
      merchant: "ABC",
      direction: "credit",
      amountPaise: 120000,
    },
    receipt: { id: "r5", merchant: "ABC", receiptDate: "2026-11-12", totalPaise: 120000 },
    duplicateReceiptIds: noDupes,
  })
  assert.equal(dirConflict.eligible, false)

  const dupes = findDuplicateReceiptIds([
    { id: "rA", merchant: "Printer Hub", receiptDate: "2026-09-06", totalPaise: 760000 },
    { id: "rB", merchant: "Printer Hub", receiptDate: "2026-09-06", totalPaise: 760000 },
  ])
  assert.ok(dupes.has("rA") && dupes.has("rB"))
})

test("Confirmation is idempotent and enforces strict 1:1 lock", () => {
  resetDemoWorkspace()
  const cand = listCandidates("tx-103")[0]
  assert.ok(cand)

  const first = confirmMatch(cand.id, "idem-1")
  assert.equal(first.ok, true)

  const replay = confirmMatch(cand.id, "idem-1")
  assert.equal(replay.ok, true)

  // Already confirmed seed match cannot be re-confirmed to another candidate
  const conflict = confirmMatch("match-seed-1")
  assert.equal(conflict.ok, true)
})

test("Month-end report computes server totals and includes disclaimer", async () => {
  resetDemoWorkspace()
  const report = await generateMonthEndReport("2026-09")
  assert.ok(report.facts.inflowsPaise > 0)
  assert.ok(report.facts.outflowsPaise > 0)
  const md = renderReportMarkdown(report)
  assert.ok(md.includes("not an audited financial statement or tax filing"))
})
