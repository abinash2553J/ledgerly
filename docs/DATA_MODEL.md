# Ledgerly — Data Model

All monetary amounts are stored as integer paise (`BIGINT`) with currency code `INR`. UI converts paise to rupees for display.

## Tables

### businesses
- `id UUID PRIMARY KEY`
- `name TEXT NOT NULL`
- `currency CHAR(3) NOT NULL DEFAULT 'INR'`
- `timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata'`
- `is_demo BOOLEAN NOT NULL DEFAULT false`
- `created_at TIMESTAMPTZ`

### import_batches
- `id UUID PRIMARY KEY`
- `business_id UUID REFERENCES businesses`
- `source_filename TEXT`
- `status TEXT` (`processing`, `completed`, `completed_with_errors`, `failed`)
- `total_rows INT`
- `imported_rows INT`
- `error_rows INT`
- `created_at TIMESTAMPTZ`

### bank_transactions
- `id UUID PRIMARY KEY`
- `business_id UUID REFERENCES businesses`
- `import_batch_id UUID REFERENCES import_batches`
- `transaction_date DATE NOT NULL`
- `description TEXT NOT NULL`
- `normalized_merchant TEXT`
- `amount_paise BIGINT NOT NULL CHECK (amount_paise > 0)`
- `direction TEXT NOT NULL CHECK (direction IN ('debit','credit'))`
- `reference TEXT`
- `category TEXT`
- `status TEXT NOT NULL DEFAULT 'unmatched'`
- `source_row JSONB`
- `fingerprint TEXT NOT NULL`
- `created_at TIMESTAMPTZ`
- Unique constraint on `(business_id, fingerprint)`.

### receipts
- `id UUID PRIMARY KEY`
- `business_id UUID REFERENCES businesses`
- `storage_key TEXT NOT NULL`
- `original_filename TEXT`
- `mime_type TEXT`
- `file_size_bytes BIGINT`
- `merchant TEXT`
- `normalized_merchant TEXT`
- `receipt_date DATE`
- `total_paise BIGINT`
- `tax_paise BIGINT`
- `currency CHAR(3) DEFAULT 'INR'`
- `receipt_number TEXT`
- `line_items JSONB`
- `extraction_status TEXT` (`queued`, `processing`, `needs_review`, `complete`, `failed`)
- `extraction_confidence NUMERIC`
- `user_corrected BOOLEAN DEFAULT false`
- `created_at TIMESTAMPTZ`

### reconciliation_matches
- `id UUID PRIMARY KEY`
- `business_id UUID REFERENCES businesses`
- `transaction_id UUID REFERENCES bank_transactions`
- `receipt_id UUID REFERENCES receipts`
- `score NUMERIC NOT NULL`
- `status TEXT NOT NULL` (`suggested`, `needs_review`, `confirmed`, `rejected`, `reopened`)
- `evidence JSONB NOT NULL`
- `amount_delta_paise BIGINT`
- `date_delta_days INT`
- `confirmed_at TIMESTAMPTZ`
- `created_at TIMESTAMPTZ`
- A confirmed transaction may have only one active confirmed match; a receipt may have only one active confirmed match. Enforce with partial unique indexes.

### audit_events
- `id UUID PRIMARY KEY`
- `business_id UUID REFERENCES businesses`
- `actor TEXT NOT NULL` (e.g. `demo_user`)
- `entity_type TEXT NOT NULL`
- `entity_id UUID NOT NULL`
- `action TEXT NOT NULL`
- `details JSONB`
- `created_at TIMESTAMPTZ`

### month_end_reports
- `id UUID PRIMARY KEY`
- `business_id UUID REFERENCES businesses`
- `period_start DATE NOT NULL`
- `period_end DATE NOT NULL`
- `computed_facts JSONB NOT NULL`
- `narrative TEXT`
- `status TEXT`
- `created_at TIMESTAMPTZ`

## Important constraints
- Do not store rupee decimal floats.
- Ensure transaction amount is positive; direction stores debit/credit.
- Keep source rows for traceability but avoid logging full receipt image bytes.
- Use private storage for uploaded receipts.
- Reconciliation confirmation must be a database transaction/RPC: lock relevant records, check neither is already actively confirmed, create/activate match, update transaction status, write audit event, commit.
- Partial unique indexes should prevent duplicate active confirmed matches even under concurrent requests.
- Add indexes for `(business_id, transaction_date)`, `(business_id, status)`, `(business_id, receipt_date)` and merchant lookup.
