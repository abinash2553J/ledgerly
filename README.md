# Ledgerly — AI-Assisted Bookkeeping Reconciliation MVP

Ledgerly matches business bank statement transactions to receipts, flags discrepancies for human review, and drafts a month-end bookkeeping summary for Indian MSMEs (`INR`, integer paise precision, `Asia/Kolkata`).

- **`/`**: Preserved `MaroonFintechLanding` marketing page (`forest` palette).
- **`/app`**: Workspace overview (`/app`), bank transactions & CSV import (`/app/transactions`), receipt upload & extraction review (`/app/receipts`), 1:1 reconciliation queue (`/app/reconciliation`), and month-end reports (`/app/reports`).

## Quick Start

```bash
npm install
npm run build
npm start
```

Open `http://localhost:8080` (or `npm run dev` + `npm run dev:server` in two terminals for Vite HMR).

## Environment Variables

Copy `.env.example` to `.env` (optional for demo mode):

- `PORT` — HTTP port (default `8080`, set automatically by Google Cloud Run).
- `GEMINI_API_KEY` — Optional server-only Gemini API key for receipt extraction and month-end report narrative. When unset, Ledgerly runs in explicit **demo fixture / deterministic summary mode** and never fakes a Gemini call.
- `GEMINI_MODEL` — Optional model override (default `gemini-2.5-flash`).

## Demo Mode & Sample Data

- Seeded with a fictional Indian MSME (*Kaveri Craft & Office Supplies Pvt. Ltd.*, September 2026) and clearly badged **Demo data** in the workspace topbar.
- Reset anytime via **Reset demo** on `/app` (`POST /api/demo/reset`).

## Tests & Verification

```bash
npm test
npm run typecheck
npm run build
```

## Google Cloud Run Deployment

```bash
gcloud run deploy ledgerly --source . --region asia-south1 --allow-unauthenticated
```

Express serves the built Vite assets from `dist/client` and listens on `process.env.PORT || 8080` with `GET /health`.

## Known Limitations (Hackathon MVP)

- Uses an in-memory + local `uploads/` store seeded from demo fixtures by default (ready to swap for Supabase PostgreSQL + private Storage using `supabase/001_initial_schema.sql`).
- Operational bookkeeping summary only — not an audited financial statement, GST filing, or tax advice.
- No automatic bank feeds, payment initiation, or multi-tenant user authentication.
