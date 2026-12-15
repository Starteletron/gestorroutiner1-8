import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrendingUp, Users, AlertTriangle, Star, DollarSign, ShoppingBag, Calendar } from "lucide-react";
import { format, subDays, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface CustomerStats {
  id: string;
  nome: string;
  telefone: string | null;
  totalCompras: number;
  valorTotal: number;
  ticketMedio: number;
  ultimaCompra: string | null;
  diasSemCompra: number;
  frequencia: string;
}


const PDVAnalytics = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const [inactiveDays, setInactiveDays] = useState("30");
  const [activeTab, setActiveTab] = useState("top");

  const { data: customerStats, isLoading } = useQuery({
    queryKey: ["pdv-customer-analytics", selectedCompany?.id],
    queryFn: async () => {
      const { data: customers, error: customersError } = await supabase
        .from("pdv_customers")
        .select("id, nome, telefone")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true);

      if (customersError) throw customersError;

      const { data: sales, error: salesError } = await supabase
        .from("sales")
        .select("customer_id, total, created_at, revenue_generating")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "concluida")
        .not("customer_id", "is", null);

      if (salesError) throw salesError;

      const stats: CustomerStats[] = customers?.map((customer) => {
        const customerSales = sales?.filter((s) => s.customer_id === customer.id) || [];
        const totalCompras = customerSales.length;
        const valorTotal = customerSales.reduce((sum, s) => sum + (s.revenue_generating === false ? 0 : Number(s.total || 0)), 0);
        const ticketMedio = totalCompras > 0 ? valorTotal / totalCompras : 0;
        
        const sortedSales = [...customerSales].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        const ultimaCompra = sortedSales[0]?.created_at || null;
        const diasSemCompra = ultimaCompra
          ? differenceInDays(new Date(), new Date(ultimaCompra))
          : 999;

        let frequencia = "novo";
        if (totalCompras >= 10) {
          frequencia = "frequente";
        } else if (totalCompras >= 5) {
          frequencia = "regular";
        } else if (totalCompras >= 2) {
          frequencia = "ocasional";
        } else if (totalCompras === 1) {
          frequencia = "esporadico";
        }

        return {
          id: customer.id,
          nome: customer.nome,
          telefone: customer.telefone,
          totalCompras,
          valorTotal,
          ticketMedio,
          ultimaCompra,
          diasSemCompra,
          frequencia,
        };
      }) || [];

      return stats;
    },
    enabled: !!selectedCompany?.id,
  });

  const topCustomers = [...(customerStats || [])]
    .filter((c) => c.totalCompras > 0)
    .sort((a, b) => b.valorTotal - a.valorTotal)
    .slice(0, 20);

  const inactiveCustomers = [...(customerStats || [])]
    .filter((c) => c.totalCompras > 0 && c.diasSemCompra >= parseInt(inactiveDays))
    .sort((a, b) => b.diasSemCompra - a.diasSemCompra);

  const frequencyGroups = {
    frequente: customerStats?.filter((c) => c.frequencia === "frequente") || [],
    regular: customerStats?.filter((c) => c.frequencia === "regular") || [],
    ocasional: customerStats?.filter((c) => c.frequencia === "ocasional") || [],
    esporadico: customerStats?.filter((c) => c.frequencia === "esporadico") || [],
    novo: customerStats?.filter((c) => c.frequencia === "novo") || [],
  };

  const frequencyLabels: Record<string, { label: string; color: string }> = {
    frequente: { label: `${t.frequent} (${t.frequentDesc})`, color: isDark ? "bg-green-500/30" : "bg-green-500" },
    regular: { label: `${t.regular} (${t.regularDesc})`, color: isDark ? "bg-blue-500/30" : "bg-blue-500" },
    ocasional: { label: `${t.occasional} (${t.occasionalDesc})`, color: isDark ? "bg-yellow-500/30" : "bg-yellow-500" },
    esporadico: { label: `${t.sporadic} (${t.sporadicDesc})`, color: isDark ? "bg-orange-500/30" : "bg-orange-500" },
    novo: { label: `${t.newCustomerFreq} (${t.newDesc})`, color: isDark ? "bg-gray-500/30" : "bg-gray-400" },
  };

  const totalCustomers = customerStats?.length || 0;
  const activeCustomers = customerStats?.filter((c) => c.diasSemCompra < 30).length || 0;
  const totalRevenue = customerStats?.reduce((sum, c) => sum + c.valorTotal, 0) || 0;
  const avgTicket = totalCustomers > 0
    ? customerStats?.reduce((sum, c) => sum + c.ticketMedio, 0)! / customerStats?.filter((c) => c.totalCompras > 0).length!
    : 0;

  if (!selectedCompany) {
    return (
      <Card className={theme.cardClass}>
        <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
          {t.selectCompanyAnalytics}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className={theme.cardClass}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={cn("p-2 rounded-full", isDark ? "bg-blue-500/20 text-blue-400" : "bg-blue-100 text-blue-600")}>
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{totalCustomers}</p>
              <p className={cn("text-sm", theme.textSecondary)}>{t.totalCustomers}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={theme.cardClass}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={cn("p-2 rounded-full", isDark ? "bg-green-500/20 text-green-400" : "bg-green-100 text-green-600")}>
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>{activeCustomers}</p>
              <p className={cn("text-sm", theme.textSecondary)}>{t.activeDays}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={theme.cardClass}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={cn("p-2 rounded-full", isDark ? "bg-[#1e3a5f]/20 text-[#5b9bd5]" : "bg-purple-100 text-purple-600")}>
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <p className={cn("text-2xl font-bold", theme.accent)}>
                R$ {totalRevenue.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </p>
              <p className={cn("text-sm", theme.textSecondary)}>{t.totalRevenue}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={theme.cardClass}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className={cn("p-2 rounded-full", isDark ? "bg-orange-500/20 text-orange-400" : "bg-orange-100 text-orange-600")}>
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <p className={cn("text-2xl font-bold", theme.textPrimary)}>
                R$ {avgTicket.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </p>
              <p className={cn("text-sm", theme.textSecondary)}>{t.averageTicket}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Distribuição por frequência */}
      <Card className={theme.cardClass}>
        <CardHeader className={cn("border-b", theme.border)}>
          <CardTitle className={cn("text-base", theme.textPrimary)}>{t.customerDistribution}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid gap-2 md:grid-cols-5">
            {Object.entries(frequencyGroups).map(([key, customers]) => (
              <div key={key} className={cn("flex items-center gap-3 p-3 rounded-lg border", theme.border, theme.cardBgAlt)}>
                <div className={`w-3 h-3 rounded-full ${frequencyLabels[key].color}`} />
                <div>
                  <p className={cn("font-medium", theme.textPrimary)}>{customers.length}</p>
                  <p className={cn("text-xs", theme.textSecondary)}>{frequencyLabels[key].label}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <ReorderableTabsList groupKey="PDVAnalytics" className={cn(isDark && "bg-[#111111]")}>
          <TabsTrigger value="top" className={cn("flex items-center gap-2", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
            <Star className="h-4 w-4" />
            {t.topBuyers}
          </TabsTrigger>
          <TabsTrigger value="inactive" className={cn("flex items-center gap-2", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
            <AlertTriangle className="h-4 w-4" />
            {t.inactiveCustomers}
          </TabsTrigger>
          <TabsTrigger value="frequency" className={cn("flex items-center gap-2", isDark && "data-[state=active]:bg-[#1e3a5f] data-[state=active]:text-white")}>
            <Calendar className="h-4 w-4" />
            {t.byFrequency}
          </TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="top" className="mt-4">
          <Card className={theme.cardClass}>
            <CardHeader className={cn("border-b", theme.border)}>
              <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
                <Star className={cn("h-4 w-4", theme.accent)} />
                {t.top20ByValue}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <p className={cn("p-6", theme.textSecondary)}>{t.loading}</p>
              ) : !topCustomers.length ? (
                <p className={cn("text-center py-8", theme.textSecondary)}>{t.noCustomersWithPurchases}</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className={cn(isDark && "border-white/10")}>
                      <TableHead className={theme.textSecondary}>#</TableHead>
                      <TableHead className={theme.textSecondary}>{t.customer}</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.purchases}</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.total}</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.averageTicket}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.lastPurchase}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topCustomers.map((customer, index) => (
                      <TableRow key={customer.id} className={cn(isDark && "border-white/10", theme.tableRowHover)}>
                        <TableCell className={theme.textPrimary}>
                          {index < 3 ? (
                            <span className="text-lg">{["🥇", "🥈", "🥉"][index]}</span>
                          ) : (
                            index + 1
                          )}
                        </TableCell>
                        <TableCell className={cn("font-medium", theme.textPrimary)}>{customer.nome}</TableCell>
                        <TableCell className={cn("text-right", theme.textPrimary)}>{customer.totalCompras}</TableCell>
                        <TableCell className={cn("text-right font-medium", theme.accent)}>
                          R$ {customer.valorTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className={cn("text-right", theme.textPrimary)}>
                          R$ {customer.ticketMedio.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className={theme.textPrimary}>
                          {customer.ultimaCompra
                            ? format(new Date(customer.ultimaCompra), "dd/MM/yyyy", { locale: ptBR })
                            : "-"
                          }
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="inactive" className="mt-4">
          <Card className={theme.cardClass}>
            <CardHeader className={cn("border-b", theme.border)}>
              <div className="flex items-center justify-between">
                <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
                  <AlertTriangle className="h-4 w-4 text-orange-500" />
                  {t.inactiveCustomers}
                </CardTitle>
                <Select value={inactiveDays} onValueChange={setInactiveDays}>
                  <SelectTrigger className={cn("w-48", theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    <SelectItem value="15" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.noPurchaseDays15}</SelectItem>
                    <SelectItem value="30" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.noPurchaseDays30}</SelectItem>
                    <SelectItem value="60" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.noPurchaseDays60}</SelectItem>
                    <SelectItem value="90" className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{t.noPurchaseDays90}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <p className={cn("p-6", theme.textSecondary)}>{t.loading}</p>
              ) : !inactiveCustomers.length ? (
                <p className={cn("text-center py-8", theme.textSecondary)}>
                  {t.noInactiveCustomers}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className={cn(isDark && "border-white/10")}>
                      <TableHead className={theme.textSecondary}>{t.customer}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.phone}</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.previousPurchases}</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.total}</TableHead>
                      <TableHead className={theme.textSecondary}>{t.lastPurchase}</TableHead>
                      <TableHead className={cn("text-right", theme.textSecondary)}>{t.daysInactive}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inactiveCustomers.map((customer) => (
                      <TableRow key={customer.id} className={cn(isDark && "border-white/10", theme.tableRowHover)}>
                        <TableCell className={cn("font-medium", theme.textPrimary)}>{customer.nome}</TableCell>
                        <TableCell className={theme.textPrimary}>{customer.telefone || "-"}</TableCell>
                        <TableCell className={cn("text-right", theme.textPrimary)}>{customer.totalCompras}</TableCell>
                        <TableCell className={cn("text-right", theme.accent)}>
                          R$ {customer.valorTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className={theme.textPrimary}>
                          {customer.ultimaCompra
                            ? format(new Date(customer.ultimaCompra), "dd/MM/yyyy", { locale: ptBR })
                            : "-"
                          }
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant={customer.diasSemCompra > 60 ? "destructive" : "secondary"} className={cn(isDark && customer.diasSemCompra <= 60 && "bg-[#21262d] text-white/70")}>
                            {customer.diasSemCompra} {t.days}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="frequency" className="mt-4">
          <div className="grid gap-4">
            {Object.entries(frequencyGroups)
              .filter(([_, customers]) => customers.length > 0)
              .map(([key, customers]) => (
                <Card key={key} className={theme.cardClass}>
                  <CardHeader className={cn("border-b", theme.border)}>
                    <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
                      <div className={`w-3 h-3 rounded-full ${frequencyLabels[key].color}`} />
                      {frequencyLabels[key].label} ({customers.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow className={cn(isDark && "border-white/10")}>
                          <TableHead className={theme.textSecondary}>{t.customer}</TableHead>
                          <TableHead className={cn("text-right", theme.textSecondary)}>{t.purchases}</TableHead>
                          <TableHead className={cn("text-right", theme.textSecondary)}>{t.total}</TableHead>
                          <TableHead className={theme.textSecondary}>{t.lastPurchase}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {customers.map((customer) => (
                          <TableRow key={customer.id} className={cn(isDark && "border-white/10", theme.tableRowHover)}>
                            <TableCell className={cn("font-medium", theme.textPrimary)}>{customer.nome}</TableCell>
                            <TableCell className={cn("text-right", theme.textPrimary)}>{customer.totalCompras}</TableCell>
                            <TableCell className={cn("text-right", theme.accent)}>
                              R$ {customer.valorTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                            </TableCell>
                            <TableCell className={theme.textPrimary}>
                              {customer.ultimaCompra
                                ? format(new Date(customer.ultimaCompra), "dd/MM/yyyy", { locale: ptBR })
                                : "-"
                              }
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              ))
            }
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default PDVAnalytics;

