-- The account a BOQ's quotation asks to be paid into; null is the company's own.
-- Restrict: removing an account must not quietly change where a quote is paid.
alter table public.boqs
  add column if not exists payment_account_id uuid
  references public.payment_accounts(id) on delete restrict;
