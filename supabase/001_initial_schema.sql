-- Ledgerly MVP schema. All monetary amounts are integer paise.
create extension if not exists pgcrypto;

create table if not exists businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency char(3) not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists import_batches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  source_filename text,
  status text not null check (status in ('processing','completed','completed_with_errors','failed')),
  total_rows int not null default 0,
  imported_rows int not null default 0,
  error_rows int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists bank_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  import_batch_id uuid references import_batches(id) on delete set null,
  transaction_date date not null,
  description text not null,
  normalized_merchant text,
  amount_paise bigint not null check (amount_paise > 0),
  direction text not null check (direction in ('debit','credit')),
  reference text,
  category text,
  status text not null default 'unmatched'
    check (status in ('unmatched','suggested','needs_review','matched')),
  source_row jsonb,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  unique (business_id, fingerprint)
);

create index if not exists bank_transactions_business_date_idx
  on bank_transactions (business_id, transaction_date desc);
create index if not exists bank_transactions_business_status_idx
  on bank_transactions (business_id, status);

create table if not exists receipts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  storage_key text not null,
  original_filename text,
  mime_type text,
  file_size_bytes bigint,
  merchant text,
  normalized_merchant text,
  receipt_date date,
  total_paise bigint check (total_paise is null or total_paise >= 0),
  tax_paise bigint check (tax_paise is null or tax_paise >= 0),
  currency char(3) default 'INR',
  receipt_number text,
  line_items jsonb not null default '[]'::jsonb,
  extraction_status text not null default 'queued'
    check (extraction_status in ('queued','processing','needs_review','complete','failed')),
  extraction_confidence numeric,
  user_corrected boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists receipts_business_date_idx
  on receipts (business_id, receipt_date desc);

create table if not exists reconciliation_matches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  transaction_id uuid not null references bank_transactions(id) on delete cascade,
  receipt_id uuid not null references receipts(id) on delete cascade,
  score numeric not null check (score >= 0 and score <= 100),
  status text not null check (status in ('suggested','needs_review','confirmed','rejected','reopened')),
  evidence jsonb not null default '{}'::jsonb,
  amount_delta_paise bigint,
  date_delta_days int,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists one_active_confirmed_match_per_transaction
  on reconciliation_matches (transaction_id)
  where status = 'confirmed';
create unique index if not exists one_active_confirmed_match_per_receipt
  on reconciliation_matches (receipt_id)
  where status = 'confirmed';

create table if not exists audit_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  actor text not null,
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create table if not exists month_end_reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  computed_facts jsonb not null,
  narrative text,
  status text not null default 'drafted',
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

-- For production, enable RLS and add policies tied to authenticated workspace membership.
-- The hackathon demo should use a server-only service key and never expose it to the browser.
