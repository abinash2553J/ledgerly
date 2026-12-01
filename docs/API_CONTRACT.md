# Ledgerly — API Contract

All endpoints are under `/api`. Return JSON consistently:
`{ "data": ..., "error": null }` or `{ "data": null, "error": { "code": "...", "message": "...", "details": ... } }`.

## Health and demo
- `GET /health` — `{ status: "ok" }`.
- `GET /api/demo/summary` — demo workspace summary and whether demo mode is active.
- `POST /api/demo/reset` — reset seeded demo data only; never available for non-demo workspace.

## Bank statement
- `POST /api/imports/bank-statement` — multipart CSV upload. Returns import batch, preview rows, errors. Prefer two-step import:
  - `POST /api/imports/bank-statement/preview`
  - `POST /api/imports/bank-statement/commit`
- `GET /api/transactions?from=&to=&status=&q=&page=&pageSize=`
- `GET /api/transactions/:id`

CSV supported header mapping should accept common variants:
- date: `date`, `transaction_date`, `txn date`
- description: `description`, `narration`, `details`, `merchant`
- amount: `amount` or debit/credit columns
- reference: `reference`, `ref`, `utr`, optional

## Receipts
- `POST /api/receipts` — multipart upload, returns receipt ID and extraction status.
- `GET /api/receipts?status=&q=&page=`
- `GET /api/receipts/:id` — normalized fields and extraction metadata; do not return private storage key as a public URL.
- `PATCH /api/receipts/:id` — user-corrected extracted fields.
- `GET /api/receipts/:id/file-url` — short-lived signed URL after workspace access check.

## Reconciliation
- `POST /api/reconciliation/run` — compute/recompute candidate suggestions for current workspace/date range.
- `GET /api/reconciliation/overview` — counts and amounts by status.
- `GET /api/reconciliation/candidates?transactionId=`
- `GET /api/reconciliation/exceptions?type=&status=&from=&to=`
- `POST /api/reconciliation/:matchId/confirm` — confirm one suggested pair; idempotency key recommended.
- `POST /api/reconciliation/:matchId/reject`
- `POST /api/reconciliation/:matchId/reopen`
- `POST /api/reconciliation/manual-match` — `{ transactionId, receiptId }`; server validates eligibility and creates reviewable candidate, never bypasses confirmation.

## Reports
- `POST /api/reports/month-end` — `{ month: "YYYY-MM" }`; computes facts server-side and drafts narrative.
- `GET /api/reports`
- `GET /api/reports/:id`
- `GET /api/reports/:id/markdown`

## Error codes
- `VALIDATION_ERROR` 400
- `UNSUPPORTED_FILE_TYPE` 415
- `FILE_TOO_LARGE` 413
- `NOT_FOUND` 404
- `CONFLICT_ALREADY_MATCHED` 409
- `AI_PROVIDER_ERROR` 502
- `RATE_LIMITED` 429
- `INTERNAL_ERROR` 500

## Security
- Validate all params, query strings, body and uploaded files.
- Restrict file size and allowed MIME types.
- Rate-limit upload, extraction and report-generation endpoints.
- Use private receipt storage and short-lived signed URLs.
- Do not return stack traces, prompts containing secrets or raw provider errors.
- All server-side routes must be scoped to the active business. Demo mode is a single explicitly seeded workspace, not a claim of production multi-user security.
