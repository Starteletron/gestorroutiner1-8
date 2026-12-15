import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserCheck, TrendingUp, ShoppingCart, DollarSign } from "lucide-react";
import { startOfMonth, endOfMonth } from "date-fns";
import { cn } from "@/lib/utils";

interface SellerStats {
  id: string;
  nome: string;
  totalVendas: number;
  valorTotal: number;
  ticketMedio: number;
  comissaoTotal: number;
}

const PDVVendedores = () => {
  const { selectedCompany } = useClient();
  const { roles } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const isAdmin = roles.includes("cliente_admin");

  const { data: members, isLoading } = useQuery({
    queryKey: ["pdv-salespeople", selectedCompany?.id, isAdmin],
    queryFn: async () => {
      let query = supabase
        .from("company_members")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "ativo")
        .order("nome");

      if (!isAdmin) {
        query = query.in("role_cliente", ["cliente_pdv", "cliente_admin"]);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data?.filter((m) => m.role_cliente !== "cliente_admin") || [];
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: monthlySales } = useQuery({
    queryKey: ["pdv-salesperson-sales", selectedCompany?.id],
    queryFn: async () => {
      const start = startOfMonth(new Date());
      const end = endOfMonth(new Date());

      const { data, error } = await supabase
        .from("sales")
        .select("salesperson_id, total")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "concluida")
        .gte("created_at", start.toISOString())
        .lte("created_at", end.toISOString());

      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: sellerStats, isLoading: isLoadingSellers } = useQuery({
    queryKey: ["pdv-seller-analytics", selectedCompany?.id],
    queryFn: async () => {
      const { data: salespeople, error: spError } = await supabase
        .from("company_salespeople")
        .select("id, nome")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true);

      if (spError) throw spError;

      const { data: sales, error: salesError } = await supabase
        .from("sales")
        .select("salesperson_id, sold_by, total, comissao_valor")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "concluida");

      if (salesError) throw salesError;

      const soldByIds = [...new Set(
        (sales || []).filter(s => !s.salesperson_id && s.sold_by).map(s => s.sold_by!)
      )];

      let profilesMap: Record<string, string> = {};
      if (soldByIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", soldByIds);
        profiles?.forEach(p => { profilesMap[p.id] = p.full_name || "Sem nome"; });
      }

      const statsMap: Record<string, SellerStats> = {};

      salespeople?.forEach(sp => {
        statsMap[`sp_${sp.id}`] = {
          id: sp.id, nome: sp.nome,
          totalVendas: 0, valorTotal: 0, ticketMedio: 0, comissaoTotal: 0,
        };
      });

      (sales || []).forEach(sale => {
        let key: string;
        if (sale.salesperson_id) {
          key = `sp_${sale.salesperson_id}`;
          if (!statsMap[key]) {
            const sp = salespeople?.find(s => s.id === sale.salesperson_id);
            statsMap[key] = { id: sale.salesperson_id, nome: sp?.nome || "Vendedor removido", totalVendas: 0, valorTotal: 0, ticketMedio: 0, comissaoTotal: 0 };
          }
        } else if (sale.sold_by) {
          key = `user_${sale.sold_by}`;
          if (!statsMap[key]) {
            statsMap[key] = { id: sale.sold_by, nome: profilesMap[sale.sold_by] || "Usuário", totalVendas: 0, valorTotal: 0, ticketMedio: 0, comissaoTotal: 0 };
          }
        } else {
          return;
        }

        statsMap[key].totalVendas += 1;
        statsMap[key].valorTotal += Number(sale.total || 0);
        statsMap[key].comissaoTotal += Number(sale.comissao_valor || 0);
      });

      Object.values(statsMap).forEach(s => {
        s.ticketMedio = s.totalVendas > 0 ? s.valorTotal / s.totalVendas : 0;
      });

      return Object.values(statsMap)
        .filter(s => s.totalVendas > 0)
        .sort((a, b) => b.valorTotal - a.valorTotal);
    },
    enabled: !!selectedCompany?.id,
  });

  const getSalespersonStats = (salespersonId: string) => {
    const sales = monthlySales?.filter((s) => s.salesperson_id === salespersonId) || [];
    const totalSales = sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
    return { count: sales.length, total: totalSales };
  };

  const overallStats = {
    totalSales: monthlySales?.length || 0,
    totalRevenue: monthlySales?.reduce((sum, s) => sum + Number(s.total || 0), 0) || 0,
    activeSellers: new Set(monthlySales?.map((s) => s.salesperson_id).filter(Boolean)).size,
  };

  if (!selectedCompany) {
    return (
      <p className={cn("p-6 text-center", theme.textSecondary)}>
        {t.selectCompanyTeam}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>{t.salesTeam}</h2>
        <p className={cn("text-sm", theme.textSecondary)}>
          {isAdmin ? t.allCollaborators : t.pdvCollaborators}
        </p>
      </div>

      {isAdmin && monthlySales && (
        <div className="grid gap-3 grid-cols-3">
          <div className="flex items-center gap-3 p-3">
            <ShoppingCart className={cn("h-5 w-5", theme.accent)} />
            <div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.monthlySales}</p>
              <p className={cn("text-lg font-bold", theme.textPrimary)}>{overallStats.totalSales}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3">
            <DollarSign className={cn("h-5 w-5", isDark ? "text-emerald-400" : "text-emerald-600")} />
            <div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.billing2}</p>
              <p className={cn("text-lg font-bold", isDark ? "text-emerald-400" : "text-emerald-600")}>
                R$ {overallStats.totalRevenue.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3">
            <TrendingUp className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-blue-600")} />
            <div>
              <p className={cn("text-xs", theme.textSecondary)}>{t.activeSellers}</p>
              <p className={cn("text-lg font-bold", theme.textPrimary)}>{overallStats.activeSellers}</p>
            </div>
          </div>
        </div>
      )}

      {isAdmin && (
        <div>
          <h3 className={cn("text-base font-semibold flex items-center gap-2 mb-2", theme.textPrimary)}>
            <UserCheck className={cn("h-4 w-4", theme.accent)} />
            {t.salesBySellerTitle}
          </h3>
          {isLoadingSellers ? (
            <p className={theme.textSecondary}>{t.loading}</p>
          ) : !sellerStats?.length ? (
            <p className={cn("text-center py-8", theme.textSecondary)}>{t.noSellersWithSales}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className={cn(isDark && "border-white/10")}>
                  <TableHead className={theme.textSecondary}>#</TableHead>
                  <TableHead className={theme.textSecondary}>{t.sellers}</TableHead>
                  <TableHead className={cn("text-right", theme.textSecondary)}>{t.sales}</TableHead>
                  <TableHead className={cn("text-right", theme.textSecondary)}>{t.billing2}</TableHead>
                  <TableHead className={cn("text-right", theme.textSecondary)}>{t.averageTicket}</TableHead>
                  <TableHead className={cn("text-right", theme.textSecondary)}>{t.commission}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sellerStats.map((seller, index) => (
                  <TableRow key={seller.id} className={cn(isDark && "border-white/10", theme.tableRowHover)}>
                    <TableCell className={theme.textPrimary}>
                      {index < 3 ? (
                        <span className="text-lg">{["🥇", "🥈", "🥉"][index]}</span>
                      ) : (
                        index + 1
                      )}
                    </TableCell>
                    <TableCell className={cn("font-medium", theme.textPrimary)}>{seller.nome}</TableCell>
                    <TableCell className={cn("text-right", theme.textPrimary)}>{seller.totalVendas}</TableCell>
                    <TableCell className={cn("text-right font-semibold", isDark ? "text-emerald-400" : "text-emerald-600")}>
                      R$ {seller.valorTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell className={cn("text-right", theme.textPrimary)}>
                      R$ {seller.ticketMedio.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </TableCell>
                    <TableCell className={cn("text-right", theme.textPrimary)}>
                      R$ {seller.comissaoTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      <h3 className={cn("text-base font-semibold", theme.textPrimary)}>{t.collaborators}</h3>
      {isLoading ? (
        <p className={theme.textSecondary}>{t.loading}</p>
      ) : !members?.length ? (
        <p className={cn("p-6 text-center", theme.textSecondary)}>
          {t.noCollaborators}
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {members.map((member) => {
            const stats = getSalespersonStats(member.id);
            const hasPdvAccess = member.role_cliente === "cliente_pdv" || member.role_cliente === "cliente_admin";

            return (
              <div key={member.id} className={cn("space-y-2 p-3", isDark && "border-b border-white/5")}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                      <UserCheck className={cn("h-3.5 w-3.5", theme.accent)} />
                      {member.nome}
                    </p>
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {member.funcao && (
                        <Badge variant="secondary" className={cn("text-[10px]", isDark && "bg-[#111111] text-white/70")}>
                          {member.funcao}
                        </Badge>
                      )}
                      {hasPdvAccess && (
                        <Badge className={cn("text-[10px]", isDark ? "bg-emerald-900/50 text-emerald-300" : "bg-emerald-100 text-emerald-700")}>
                          PDV
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex gap-4 text-sm">
                  <div>
                    <span className={theme.textSecondary}>{t.monthlySales}:</span>
                    <span className={cn("ml-1 font-medium", theme.textPrimary)}>{stats.count}</span>
                  </div>
                  <div>
                    <span className={theme.textSecondary}>{t.total}:</span>
                    <span className={cn("ml-1 font-medium", theme.accent)}>
                      R$ {stats.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
                {member.email && (
                  <p className={cn("text-xs", theme.textSecondary)}>{member.email}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PDVVendedores;
