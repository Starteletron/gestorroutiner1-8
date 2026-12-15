import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Briefcase, Search, Image as ImageIcon, Calendar } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function InternalUsesTab() {
  const { selectedCompany } = useClient();
  const { theme, isDark } = useClientThemeClasses();
  const [search, setSearch] = usePersistentFilter("InternalUsesTab:search", "");

  const { data: uses = [], isLoading } = useQuery({
    queryKey: ["product-internal-uses", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const [usesRes, snRes] = await Promise.all([
        (supabase
          .from("product_internal_uses" as any)
          .select("*, products(name, sku), product_serial_numbers(serial_number)")
          .eq("company_id", selectedCompany.id)
          .order("created_at", { ascending: false }) as any),
        (supabase
          .from("product_serial_numbers" as any)
          .select("id, serial_number, created_at, updated_at, products(name, sku)")
          .eq("company_id", selectedCompany.id)
          .eq("status", "uso_interno") as any),
      ]);
      if (usesRes.error) throw usesRes.error;
      if (snRes.error) throw snRes.error;

      const usesRows = (usesRes.data || []) as any[];
      const trackedSnIds = new Set(usesRows.map((u) => u.serial_number_id).filter(Boolean));

      const snRows = ((snRes.data || []) as any[])
        .filter((sn) => !trackedSnIds.has(sn.id))
        .map((sn) => ({
          id: `sn-${sn.id}`,
          company_id: selectedCompany.id,
          product_id: null,
          serial_number_id: sn.id,
          motivo: "Separado para uso interno",
          descricao: null,
          observacoes: null,
          status: "em_uso",
          fotos: [],
          created_at: sn.updated_at || sn.created_at,
          products: sn.products,
          product_serial_numbers: { serial_number: sn.serial_number },
        }));

      return [...usesRows, ...snRows].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    },
    enabled: !!selectedCompany?.id,
  });

  const filtered = uses.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.motivo?.toLowerCase().includes(q) ||
      u.descricao?.toLowerCase().includes(q) ||
      u.products?.name?.toLowerCase().includes(q) ||
      u.product_serial_numbers?.serial_number?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Briefcase className={cn("h-5 w-5", theme.accent)} />
          <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>Produtos de Uso Interno</h2>
          <Badge variant="outline" className={cn(isDark && "border-white/15 text-white")}>{uses.length}</Badge>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 opacity-50" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar..."
            className={cn("pl-8 h-9", isDark && "bg-[#111111] border-white/10 text-white")}
          />
        </div>
      </div>

      {isLoading ? (
        <p className={cn("text-center py-10 text-sm", theme.textSecondary)}>Carregando...</p>
      ) : filtered.length === 0 ? (
        <Card className={cn(isDark && "bg-[#0b1730] border-white/10")}>
          <CardContent className="py-10 text-center">
            <Briefcase className={cn("h-10 w-10 mx-auto mb-3 opacity-40", theme.textSecondary)} />
            <p className={cn("text-sm", theme.textSecondary)}>
              {search ? "Nenhum produto encontrado" : "Nenhum produto separado para uso interno"}
            </p>
            <p className={cn("text-xs mt-1", theme.textSecondary)}>
              Marque um SN como "Uso Interno" no cadastro do produto.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((u) => {
            const fotos = u.fotos || [];
            return (
              <Card key={u.id} className={cn(isDark && "bg-[#0b1730] border-white/10")}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={cn("font-medium truncate", theme.textPrimary)}>
                        {u.products?.name || "Produto"}
                      </p>
                      {u.product_serial_numbers?.serial_number && (
                        <p className={cn("text-xs font-mono opacity-70", theme.textSecondary)}>
                          SN: {u.product_serial_numbers.serial_number}
                        </p>
                      )}
                    </div>
                    <Badge className="bg-blue-500/15 text-blue-400 border-0">Em uso</Badge>
                  </div>

                  <div className="text-xs space-y-1">
                    <p className={theme.textPrimary}><span className="opacity-60">Motivo:</span> {u.motivo}</p>
                    {u.descricao && (
                      <p className={theme.textPrimary}><span className="opacity-60">Descrição:</span> {u.descricao}</p>
                    )}
                    {u.observacoes && (
                      <p className={cn("italic", theme.textSecondary)}>{u.observacoes}</p>
                    )}
                  </div>

                  {fotos.length > 0 && (
                    <div className="flex gap-1.5 flex-wrap pt-1">
                      {fotos.slice(0, 5).map((url: string, i: number) => (
                        <img
                          key={i}
                          src={url}
                          alt=""
                          className="h-12 w-12 object-cover rounded border border-white/10 cursor-pointer"
                          onClick={() => window.open(url, "_blank")}
                        />
                      ))}
                      {fotos.length > 5 && (
                        <div className="h-12 w-12 rounded border border-white/10 flex items-center justify-center text-[10px]">
                          +{fotos.length - 5}
                        </div>
                      )}
                    </div>
                  )}

                  <div className={cn("flex items-center gap-1 text-[10px] pt-1", theme.textSecondary)}>
                    <Calendar className="h-3 w-3" />
                    {format(new Date(u.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
