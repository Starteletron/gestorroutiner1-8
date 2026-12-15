import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";

/**
 * Hook to retrieve the name of the unit (branch/matrix) that actually owns a warehouse.
 * Used to ensure reports show the origin of the goods rather than the seller's name.
 */
export function useMovementOrigin(companyId?: string) {
  const [originName, setOriginName] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;

    const fetchOrigin = async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("nome_fantasia, razao_social")
        .eq("id", companyId)
        .maybeSingle();

      if (data && !error) {
        setOriginName(data.nome_fantasia || data.razao_social || "Unidade");
      }
    };

    fetchOrigin();
  }, [companyId]);

  return originName;
}
