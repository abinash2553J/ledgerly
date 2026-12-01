# Ledgerly — Architecture

## High-level shape
Single deployable Node/Express service on Google Cloud Run:
- Vite/React frontend compiled to static assets.
- Express API serves `/api/*` and the production frontend.
- Supabase PostgreSQL stores businesses, imports, transactions, receipts, match suggestions, confirmed matches and reports.
- Supabase Storage private bucket stores receipt source files.
- Gemini API is called only from the server for receipt extraction and report narrative generation.

## Recommended repository layout
Adapt to the existing repository rather than creating duplicate scaffolding.

```text
client/
  src/
    app/
    components/
      landing/
      layout/
      overview/
      transactions/
      receipts/
      reconciliation/
      reports/
      shared/
    lib/
    pages/
    styles/
server/
  routes/
  controllers/
  services/
    ai/
    imports/
    reconciliation/
    reports/
  repositories/
  middleware/
  prompts/
  utils/
supabase/
  migrations/
  seed.sql
tests/
```

The supplied landing component belongs in `client/src/components/landing/MaroonFintechLanding.tsx` (or keep its current path and import it). Preserve its CSS and all SVG artwork. Use the supplied `demo-custom.tsx` as a reference for props, not as the app shell.

## Routes
- `/` — marketing landing page using the supplied forest palette.
- `/app` — Ledgerly workspace overview.
- `/app/transactions` — imported bank transactions.
- `/app/receipts` — receipt library and extraction review.
- `/app/reconciliation` — suggested matches and exceptions.
- `/app/reports` — month-end report generation and history.

For hackathon demo, use a seeded demo workspace. If no auth exists, make demo mode explicit and do not expose real user data. Keep repository/service interfaces ready for auth later.

## Backend boundaries
- Controllers validate HTTP inputs and call services.
- Import service parses and validates CSV rows.
- Receipt service stores files, calls Gemini extraction and validates structured output.
- Reconciliation service calculates candidates and enforces one-to-one matching.
- Report service computes all totals in code, then optionally calls Gemini to draft narrative.
- Repository layer owns Supabase queries.
- No Supabase service-role key or Gemini key in Vite `VITE_*` variables.

## Receipt extraction flow
1. Validate upload MIME type, extension and size.
2. Store file in private bucket under a non-guessable object key.
3. Send file bytes or signed short-lived URL to Gemini from server.
4. Request JSON matching schema in `server/prompts/receipt-extraction.md`.
5. Parse/validate JSON with a runtime schema (Zod or equivalent).
6. Store raw model response for debugging only if it contains no unnecessary sensitive content; prefer storing normalized result and model/version metadata.
7. Mark extraction `needs_review` if required fields are absent or confidence is low.
8. Let user edit and save normalized receipt fields.

## Matching design
Use a deterministic scoring engine; no LLM call required for the first match pass.

Suggested candidate features:
- Exact amount: 55 points; small amount delta: 20–40; material delta: 0.
- Merchant normalized similarity: up to 25.
- Date proximity: up to 15.
- Compatible debit/credit direction: 5; incompatible: candidate rejected.
- Candidate threshold: >= 80 `suggested`; 55–79 `needs_review`; below 55 no suggestion.
These are starting thresholds. Tune with tests and explain that confidence is a heuristic, not a probability.

Exact amount + merchant/date evidence should rank highest. Never auto-confirm. Prevent two receipts being assigned to one transaction or vice versa. Recompute candidates when receipt data or transaction data changes.

## Report design
The server queries data for the selected month and computes:
- debit total, credit total, net movement
- transaction count, matched count, unmatched count
- unresolved exception count and values
- category totals where category data exists
- list of missing receipt/mismatch cases
Gemini receives this compact, already-computed JSON and drafts narrative only. Validate the response and display the source facts alongside the narrative.

## Deployment
- Build frontend during Cloud Run source build.
- Express listens on `process.env.PORT` (fallback 8080).
- `GET /health` returns service health without secrets.
- Configure Gemini and Supabase credentials through Cloud Run environment/Secret Manager.
- Use `asia-south1` unless the hackathon organizer specifies another region.
- Keep Cloud Run URL as the deployed submission URL.
