import express, { type Response } from "express"
import { z } from "zod"
import {
  commitImportedTransactions,
  confirmMatch,
  createManualMatch,
  getReport,
  getWorkspaceOverview,
  listCandidates,
  listReports,
  listTransactions,
  recomputeCandidates,
  rejectMatch,
  reopenMatch,
  resetDemoWorkspace,
} from "../repositories/workspace-store"
import { parseBankStatementCsv } from "../services/imports/csv-importer"
import { generateMonthEndReport, renderReportMarkdown } from "../services/reports/report-service"

function sendError(res: Response, status: number, code: string, message: string, details?: unknown) {
  res.status(status).json({ data: null, error: { code, message, details } })
}

const csvBodySchema = z.object({
  csvText: z.string().min(1).max(2_000_000),
})

const manualMatchSchema = z.object({
  transactionId: z.string().min(1),
  receiptId: z.string().min(1),
})

const monthReportSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM"),
})

export function createWorkspaceRouter() {
  const router = express.Router()

  router.get("/demo/summary", (_req, res) => {
    res.json({ data: getWorkspaceOverview(), error: null })
  })

  router.post("/demo/reset", (_req, res) => {
    resetDemoWorkspace()
    res.json({ data: getWorkspaceOverview(), error: null })
  })

  router.post("/imports/bank-statement/preview", (req, res) => {
    const parsed = csvBodySchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(res, 400, "VALIDATION_ERROR", "Missing or invalid CSV text.")
      return
    }
    const preview = parseBankStatementCsv(parsed.data.csvText)
    res.json({ data: preview, error: null })
  })

  router.post("/imports/bank-statement/commit", (req, res) => {
    const parsed = csvBodySchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(res, 400, "VALIDATION_ERROR", "Missing or invalid CSV text.")
      return
    }
    const preview = parseBankStatementCsv(parsed.data.csvText)
    if (preview.validRows.length === 0) {
      sendError(res, 400, "VALIDATION_ERROR", "No valid rows to import.", preview.errors)
      return
    }
    const committed = commitImportedTransactions(preview.validRows)
    res.status(201).json({
      data: { ...committed, errorCount: preview.errors.length, errors: preview.errors },
      error: null,
    })
  })

  router.get("/transactions", (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : undefined
    const q = typeof req.query.q === "string" ? req.query.q : undefined
    const from = typeof req.query.from === "string" ? req.query.from : undefined
    const to = typeof req.query.to === "string" ? req.query.to : undefined
    const transactions = listTransactions({ status, q, from, to })
    res.json({ data: { transactions }, error: null })
  })

  router.get("/reconciliation/overview", (_req, res) => {
    res.json({ data: getWorkspaceOverview(), error: null })
  })

  router.post("/reconciliation/run", (_req, res) => {
    const candidates = recomputeCandidates()
    res.json({ data: { candidates }, error: null })
  })

  router.get("/reconciliation/candidates", (req, res) => {
    const txId = typeof req.query.transactionId === "string" ? req.query.transactionId : undefined
    res.json({ data: { candidates: listCandidates(txId) }, error: null })
  })

  router.post("/reconciliation/:matchId/confirm", (req, res) => {
    const idempotencyKey =
      typeof req.headers["idempotency-key"] === "string"
        ? req.headers["idempotency-key"]
        : undefined
    const result = confirmMatch(req.params.matchId, idempotencyKey)
    if (!result.ok) {
      sendError(res, result.code === "NOT_FOUND" ? 404 : 409, result.code, result.message)
      return
    }
    res.json({ data: { match: result.match }, error: null })
  })

  router.post("/reconciliation/:matchId/reject", (req, res) => {
    const match = rejectMatch(req.params.matchId)
    if (!match) {
      sendError(res, 404, "NOT_FOUND", "Match candidate not found.")
      return
    }
    res.json({ data: { match }, error: null })
  })

  router.post("/reconciliation/:matchId/reopen", (req, res) => {
    const match = reopenMatch(req.params.matchId)
    if (!match) {
      sendError(res, 404, "NOT_FOUND", "Match candidate not found.")
      return
    }
    res.json({ data: { match }, error: null })
  })

  router.post("/reconciliation/manual-match", (req, res) => {
    const parsed = manualMatchSchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(res, 400, "VALIDATION_ERROR", "Provide transactionId and receiptId.")
      return
    }
    const result = createManualMatch(parsed.data.transactionId, parsed.data.receiptId)
    if (!result.ok) {
      sendError(res, result.code === "NOT_FOUND" ? 404 : 409, result.code, result.message)
      return
    }
    res.status(201).json({ data: { match: result.match }, error: null })
  })

  router.post("/reports/month-end", async (req, res) => {
    const parsed = monthReportSchema.safeParse(req.body)
    if (!parsed.success) {
      sendError(res, 400, "VALIDATION_ERROR", "Provide month in YYYY-MM format.")
      return
    }
    const report = await generateMonthEndReport(parsed.data.month)
    res.status(201).json({ data: { report }, error: null })
  })

  router.get("/reports", (_req, res) => {
    res.json({ data: { reports: listReports() }, error: null })
  })

  router.get("/reports/:id/markdown", (req, res) => {
    const report = getReport(req.params.id)
    if (!report) {
      sendError(res, 404, "NOT_FOUND", "Report not found.")
      return
    }
    res.type("text/markdown").send(renderReportMarkdown(report))
  })

  return router
}
