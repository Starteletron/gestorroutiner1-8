
CREATE OR REPLACE FUNCTION public.inbound_invoice_number(_numero text, _access_key text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT NULLIF(ltrim(regexp_replace(
    COALESCE(NULLIF(_numero, ''), CASE WHEN length(COALESCE(_access_key,'')) = 44 THEN substring(_access_key from 26 for 9) ELSE NULL END, ''),
    '[^0-9]', '', 'g'), '0'), '')
$$;

CREATE OR REPLACE FUNCTION public.link_inbound_invoice_to_purchase()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_num text;
  v_purchase uuid;
BEGIN
  IF NEW.purchase_id IS NOT NULL THEN
    IF NEW.imported_at IS NULL THEN NEW.imported_at := now(); END IF;
    RETURN NEW;
  END IF;

  v_num := public.inbound_invoice_number(NEW.numero, NEW.access_key);
  IF v_num IS NULL THEN RETURN NEW; END IF;

  SELECT p.id INTO v_purchase
  FROM public.purchases p
  WHERE p.company_id = NEW.company_id
    AND NULLIF(ltrim(regexp_replace(COALESCE(p.invoice_number,''), '[^0-9]', '', 'g'), '0'), '') = v_num
  ORDER BY p.created_at DESC
  LIMIT 1;

  IF v_purchase IS NOT NULL THEN
    NEW.purchase_id := v_purchase;
    IF NEW.imported_at IS NULL THEN NEW.imported_at := now(); END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_link_inbound_invoice_to_purchase ON public.inbound_invoices;
CREATE TRIGGER trg_link_inbound_invoice_to_purchase
BEFORE INSERT OR UPDATE OF numero, access_key, purchase_id ON public.inbound_invoices
FOR EACH ROW EXECUTE FUNCTION public.link_inbound_invoice_to_purchase();

CREATE OR REPLACE FUNCTION public.link_purchase_to_inbound_invoices()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_num text;
BEGIN
  v_num := NULLIF(ltrim(regexp_replace(COALESCE(NEW.invoice_number,''), '[^0-9]', '', 'g'), '0'), '');
  IF v_num IS NULL THEN RETURN NEW; END IF;

  UPDATE public.inbound_invoices i
  SET purchase_id = NEW.id,
      imported_at = COALESCE(i.imported_at, now())
  WHERE i.company_id = NEW.company_id
    AND i.purchase_id IS NULL
    AND public.inbound_invoice_number(i.numero, i.access_key) = v_num;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_link_purchase_to_inbound_invoices ON public.purchases;
CREATE TRIGGER trg_link_purchase_to_inbound_invoices
AFTER INSERT OR UPDATE OF invoice_number ON public.purchases
FOR EACH ROW EXECUTE FUNCTION public.link_purchase_to_inbound_invoices();

UPDATE public.inbound_invoices i
SET purchase_id = p.id,
    imported_at = COALESCE(i.imported_at, now())
FROM public.purchases p
WHERE i.purchase_id IS NULL
  AND p.company_id = i.company_id
  AND NULLIF(ltrim(regexp_replace(COALESCE(p.invoice_number,''), '[^0-9]', '', 'g'), '0'), '') = public.inbound_invoice_number(i.numero, i.access_key);
