-- Bank accounts a quotation can name besides the company's own (companies.bank_*).
-- The accounts themselves are data, not schema: never add a real account number
-- to this repository.
create table public.payment_accounts (
  id            uuid primary key default gen_random_uuid(),
  label         text not null,
  bank_name     text not null,
  account_no    text not null,
  account_name  text not null,
  sort_order    integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.payment_accounts enable row level security;
