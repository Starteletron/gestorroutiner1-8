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
 * As filiais vêm da RPC `get_company_branches` (SECURITY DEFINER), que devolve
 * id, razão social, nome fantasia, CNPJ e status sem depender da RLS de `companies`.
 * Assim o seletor enxerga a filial mesmo quando o usuário só está vinculado à matriz.
 */
export function useReceivableUnits(companyId: string) {
  const { data, isLoading } = useQuery({
    queryKey: ["receivable-units", companyId],
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<{ units: ReceivableUnit[]; matrizId: string }> => {
      const db = supabase as any;

      // Empresa do contexto (matriz ou filial). Se a RLS bloquear, seguimos com os dados da RPC.
      let current: any = null;
      try {
        const { data: row } = await db
          .from("companies")
          .select("id, matriz_id, razao_social, nome_fantasia, cnpj, status")
          .eq("id", companyId)
          .maybeSingle();
        current = row || null;
      } catch {
        current = null;
      }

      const matrizId = current?.matriz_id || companyId;

      // Filiais retornadas pela RPC (não passam pela RLS de companies).
      let branchRows: any[] = [];
      try {
        const { data: rows, error } = await db.rpc("get_company_branches", { p_company_id: matrizId });
        if (!error) branchRows = (rows || []) as any[];
      } catch {
        branchRows = [];
      }

      const toUnit = (c: any, isMatriz: boolean): ReceivableUnit => ({
        id: String(c.id),
        name: c.nome_fantasia || c.razao_social || "Empresa",
        cnpj: c.cnpj ? formatCnpj(c.cnpj) : null,
        isMatriz,
      });

      const map = new Map<string, ReceivableUnit>();

      if (current) map.set(String(current.id), toUnit(current, !current.matriz_id));

      // Contexto é uma filial: tenta incluir a matriz (pode vir bloqueada pela RLS).
      if (current?.matriz_id) {
        try {
          const { data: matrizRow } = await db
            .from("companies")
            .select("id, matriz_id, razao_social, nome_fantasia, cnpj, status")
            .eq("id", current.matriz_id)
            .maybeSingle();
          if (matrizRow && matrizRow.status !== "inativo") {
            map.set(String(matrizRow.id), toUnit(matrizRow, true));
          }
        } catch {
          /* matriz fora do acesso do usuário */
        }
      }

      branchRows
        .filter((b) => b && b.id && b.status !== "inativo")
        .forEach((b) => {
          const id = String(b.id);
          if (!map.has(id)) map.set(id, toUnit(b, false));
        });

      // Se nada veio (RLS + RPC sem retorno), mantém a empresa do contexto como unidade única.
      if (map.size === 0) {
        if (current) {
          map.set(String(current.id), toUnit(current, !current.matriz_id));
        } else {
          map.set(String(companyId), { id: String(companyId), name: "Unidade atual", cnpj: null, isMatriz: true });
        }
      }

      const units = [...map.values()].sort((a, b) => {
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
