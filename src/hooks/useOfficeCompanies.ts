import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface OfficeCompany { id: string; razao_social: string; nome_fantasia: string | null; cnpj: string | null }

const PAGE = 1000;

/** Lê todas as páginas de uma consulta, com ordem estável, para o limite de linhas não cortar a lista. */
export async function fetchAllPages<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data as T[]) ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Empresas que o usuário do escritório pode ver, para nomes e seletores das centrais. */
export function useOfficeCompanies() {
  const query = useQuery({
    queryKey: ["office-companies-basic"],
    staleTime: 5 * 60 * 1000,
    queryFn: () => fetchAllPages<OfficeCompany>((from, to) =>
      supabase.from("companies").select("id, razao_social, nome_fantasia, cnpj").order("razao_social").order("id").range(from, to)),
  });
  const byId = useMemo(() => new Map((query.data ?? []).map((c) => [c.id, c])), [query.data]);
  const nameOf = (id?: string | null) => {
    const c = id ? byId.get(id) : null;
    return c ? c.nome_fantasia || c.razao_social : "Empresa não identificada";
  };
  return { ...query, companies: query.data ?? [], byId, nameOf };
}
