import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Unidade (matriz ou filial) disponível para consulta no Contas a Receber. */
export interface ReceivableUnit {
  id: string;
  name: string;
  cnpj: string | null;
  isMatriz: boolean;
}

const onlyDigits = (value?: string | null) => String(value || "").replace(/\D/g, "");

/** Formata o CNPJ para exibição (XX.XXX.XXX/0001-XX). */
export const formatCnpj = (value?: string | null) => {
  const raw = String(value || "").trim();
  const d = onlyDigits(raw);
  if (d.length !== 14) return raw;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
};

export const unitKindLabel = (unit: Pick<ReceivableUnit, "isMatriz">) => (unit.isMatriz ? "Matriz" : "Filial");

/**
 * Unidades vinculadas à empresa do contexto (matriz + filiais cadastradas).
 * Reaproveita o relacionamento companies.matriz_id / get_company_branches e
 * respeita as regras de acesso do banco: a leitura em `companies` passa pela RLS,
 * então só aparecem as unidades que o usuário pode consultar.
 */
export function useReceivableUnits(companyId: string) {
  const { data, isLoading } = useQuery({
    queryKey: ["receivable-units", companyId],
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<{ units: ReceivableUnit[]; matrizId: string }> => {
      const db = supabase as any;

      const { data: current, error: currentError } = await db
        .from("companies")
        .select("id, matriz_id, razao_social, nome_fantasia, cnpj, status")
        .eq("id", companyId)
        .maybeSingle();
      if (currentError) throw currentError;

      const matrizId = current?.matriz_id || companyId;

      let branchIds: string[] = [];
      try {
        const { data: branchRows, error: branchError } = await db.rpc("get_company_branches", {
          p_company_id: matrizId,
        });
        if (!branchError) branchIds = ((branchRows || []) as any[]).map((b) => String(b.id)).filter(Boolean);
      } catch {
        branchIds = [];
      }

      const ids = Array.from(new Set([companyId, matrizId, ...branchIds].filter(Boolean)));

      const { data: rows, error } = await db
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, matriz_id, status")
        .in("id", ids);
      if (error) throw error;

      const toUnit = (c: any): ReceivableUnit => ({
        id: String(c.id),
        name: c.nome_fantasia || c.razao_social || "Empresa",
        cnpj: c.cnpj ? formatCnpj(c.cnpj) : null,
        isMatriz: !c.matriz_id,
      });

      let units: ReceivableUnit[] = ((rows || []) as any[])
        .filter((c) => c.status !== "inativo")
        .map(toUnit);

      // Se a RLS não devolver nada (ex.: usuário vinculado só à filial), mantém a empresa do contexto.
      if (units.length === 0 && current) units = [toUnit(current)];

      units.sort((a, b) => {
        if (a.isMatriz !== b.isMatriz) return a.isMatriz ? -1 : 1;
        return a.name.localeCompare(b.name, "pt-BR");
      });

      return { units, matrizId };
    },
  });

  const units = useMemo(() => data?.units || [], [data]);
  const matrizId = data?.matrizId || companyId;

  return { units, matrizId, isLoading };
}
