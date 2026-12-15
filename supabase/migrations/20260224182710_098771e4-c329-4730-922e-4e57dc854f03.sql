-- Allow null product_id in merchandise_loan_items for kit-based loans
ALTER TABLE public.merchandise_loan_items ALTER COLUMN product_id DROP NOT NULL;