# Ledgerly — Product Specification (Hackathon MVP)

## Product statement
Ledgerly matches business bank transactions to receipts, flags what does not add up, and drafts a month-end bookkeeping summary.

**Positioning:** AI-assisted financial reconciliation for small Indian businesses and MSMEs.

**Primary user:** An owner/operator or bookkeeper at a small Indian business who currently compares bank statement rows with receipts manually.

**Core promise:** Spend less time chasing receipts and identifying bookkeeping discrepancies.

## Problem
Small businesses often keep bank exports and receipts in separate places. At month end, owners/bookkeepers manually compare dates, merchant names and amounts. This is slow and error-prone, and missing receipts or mismatched amounts are easy to overlook.

## MVP user journey
1. User opens Ledgerly and enters the demo workspace (no real bank connection required).
2. User imports a bank statement CSV using the documented supported columns.
3. User uploads receipt images (JPG, PNG, WebP) or PDFs.
4. Server extracts structured receipt fields with Gemini, validates the result and stores it.
5. Reconciliation engine proposes one-to-one transaction/receipt matches with explainable reasons and confidence.
6. User reviews suggested matches and exceptions in the Reconciliation Workspace.
7. User confirms or rejects a proposed match. Confirmation is persisted atomically.
8. User generates a month-end summary from stored, confirmed data and outstanding exceptions.

## MVP features (P0)
### A. Workspace and overview
- One seeded demo business/workspace. Do not build multi-tenant account management in the first iteration.
- Overview KPIs: statement transactions, reconciled count, needs-review count, unmatched count, total inflows, total outflows, unresolved exception value.
- Reconciliation progress is based on persisted status, not a decorative hardcoded percentage.
- Display a persistent “Demo data” indicator when using seeded data.

### B. Bank statement import
- CSV upload with a preview and validation before import.
- Required fields after mapping: transaction date, description, amount, direction (debit/credit) or signed amount.
- Store original source row and import batch ID for traceability.
- Detect duplicate imports using a stable fingerprint (account/workspace + date + normalized description + signed amount + source row identity where available).
- Reject malformed dates, non-finite values and invalid amounts. Do not silently skip invalid rows; show row-level errors.
- MVP does not connect to bank accounts or scrape internet banking.

### C. Receipt upload and extraction
- Upload receipt image/PDF; enforce file size and MIME/type allowlist.
- Extract merchant, receipt/invoice date, total amount, currency, tax amount if visible, invoice/receipt number if visible, and line items if legible.
- Store original file in private storage. Do not expose public object URLs.
- Extraction fields may be null when uncertain. Never invent missing values.
- Display extracted values and allow the user to correct them before reconciliation.
- Use `INR` as MVP currency. Support paise precision.

### D. Reconciliation engine
- Generate candidate matches using deterministic rules:
  - Exact amount in paise is strongest.
  - Amount tolerance can be surfaced as a possible discrepancy, never silently treated as exact.
  - Merchant similarity uses normalized text and aliases.
  - Date proximity is a supporting signal.
  - Direction must be compatible (receipt purchase normally matches a debit; define and document exceptions).
- Each suggestion includes component evidence, total score and human-readable explanation.
- Suggested match states: `suggested`, `needs_review`, `matched`, `rejected`, `unmatched`.
- Match is one-to-one. A transaction or receipt may participate in at most one active confirmed match.
- Never auto-confirm. User confirmation is required.
- Amount mismatch, duplicate receipt, missing receipt and ambiguous merchant should be explicit exception types.
- Provide manual match and unmatch/reopen flow with audit history.

### E. Reconciliation workspace
- Table/list of bank transactions with date, description, debit/credit, status and linked receipt.
- Filters: status, date range, exception type; search merchant/description.
- Selecting a row shows bank transaction and candidate receipt side by side.
- Show why the candidate was suggested, including amount delta, date delta and merchant similarity.
- Actions: confirm match, reject suggestion, mark as needs review, attach a different receipt.
- Confirmation requires a final review step. Prevent double-click duplicate actions.

### F. Month-end report
- Generate a report for a selected month from persisted data.
- Include totals for credits/inflows and debits/outflows, net movement, reconciled count/rate, unresolved exceptions and categories where available.
- Include notable discrepancies and missing-receipt list.
- Gemini drafts a concise narrative using only supplied computed facts.
- Numeric totals are computed by server code, not Gemini.
- Clearly label as “Bookkeeping summary — not an audited financial statement or tax filing”.
- Allow regenerate and copy/download as Markdown or print-friendly HTML/PDF if time allows. Markdown export is sufficient for MVP.

## P1 if time remains
- Ask Ledgerly: natural-language Q&A constrained to current workspace data.
- Merchant alias management.
- CSV export.
- Multiple workspaces or user authentication.
- Better PDF parsing and OCR fallback.
- Recurring transaction insights.

## Explicitly out of scope
- Direct bank integrations, UPI/payment initiation, payment cards.
- GST filing, tax advice, statutory accounting, audit certification.
- Payroll processing or invoicing.
- Automated transfer or payment actions.
- Claims of guaranteed fraud detection.
- Real customer financial data in the public demo.

## Demo dataset
Seed a clearly fictional Indian MSME with:
- Approximately 100 bank transactions across 30–60 days.
- Approximately 70 receipts.
- Intentional cases: exact matches, missing receipt, amount mismatch, duplicate receipt, near-date merchant variation, ambiguous merchant, and unmatched bank row.
- INR values, `Asia/Kolkata` timezone and Indian date formatting.
- Demo data should be deterministic and repeatable.

## Product success for the hackathon
A judge can upload/import data, see receipts extracted, inspect explainable match suggestions, resolve an exception, and generate a report in one continuous demo without needing a real bank connection.
