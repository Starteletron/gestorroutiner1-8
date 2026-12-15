ALTER TABLE public.lavajato_vehicles
  ADD COLUMN IF NOT EXISTS default_service_id uuid REFERENCES public.lavajato_services(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS default_value numeric,
  ADD COLUMN IF NOT EXISTS customer_is_driver boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS default_driver_name text,
  ADD COLUMN IF NOT EXISTS default_driver_phone text,
  ADD COLUMN IF NOT EXISTS internal_notes text;

CREATE INDEX IF NOT EXISTS lavajato_vehicles_default_service_idx
  ON public.lavajato_vehicles(default_service_id)
  WHERE default_service_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_lavajato_vehicle_preferences()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.default_value IS NOT NULL AND NEW.default_value < 0 THEN
    RAISE EXCEPTION 'O valor padrão não pode ser negativo';
  END IF;

  IF NEW.default_service_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.lavajato_services s
    WHERE s.id = NEW.default_service_id
      AND s.company_id = NEW.company_id
      AND s.ativo = true
  ) THEN
    RAISE EXCEPTION 'O serviço padrão deve estar ativo e pertencer à mesma empresa';
  END IF;

  IF NEW.customer_is_driver THEN
    NEW.default_driver_name := NULL;
    NEW.default_driver_phone := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_lavajato_vehicle_preferences_trigger ON public.lavajato_vehicles;
CREATE TRIGGER validate_lavajato_vehicle_preferences_trigger
BEFORE INSERT OR UPDATE OF company_id, default_service_id, default_value, customer_is_driver, default_driver_name, default_driver_phone
ON public.lavajato_vehicles
FOR EACH ROW
EXECUTE FUNCTION public.validate_lavajato_vehicle_preferences();