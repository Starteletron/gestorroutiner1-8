import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Users, Settings, Search, UserCheck, ShieldCheck, MapPin, ExternalLink } from "lucide-react";
import BrazilMapSVG from "@/components/cliente/BrazilMapSVG";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface MemberBasic {
  id: string;
  nome: string;
  funcao: string | null;
  role_cliente: string | null;
  user_id: string | null;
}

interface CustomerWithAssignments {
  id: string;
  nome: string;
  vendedor_id: string | null;
  posvenda_id: string | null;
  representante_vendedor_id: string | null;
}

const ClienteVendedores = () => {
  const { selectedCompany } = useClient();
  const { roles } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const isAdmin = roles.includes("cliente_admin");
  const [search, setSearch] = usePersistentFilter("ClienteVendedores:search", "");

  // Fetch active members
  const { data: members = [] } = useQuery({
    queryKey: ["vendedores-members", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao, role_cliente, user_id")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return (data || []) as MemberBasic[];
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch customers with assignments
  const { data: customers = [] } = useQuery({
    queryKey: ["vendedor-customers-all", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("id, nome, vendedor_id, posvenda_id, representante_vendedor_id")
        .eq("company_id", selectedCompany!.id)
        .order("nome");
      if (error) throw error;
      return (data || []) as CustomerWithAssignments[];
    },
    enabled: !!selectedCompany?.id,
  });

  const vendedores = members.filter(
    (m) => m.funcao === "vendedor" || m.role_cliente === "cliente_pdv"
  );
  const posVendas = members.filter((m) => m.funcao === "pos_venda");

  const getMemberName = (id: string | null) => {
    if (!id) return null;
    return members.find((m) => m.id === id)?.nome || null;
  };

  // Mutation to update customer assignments
  const updateAssignment = useMutation({
    mutationFn: async ({
      customerId,
      field,
      value,
    }: {
      customerId: string;
      field: "vendedor_id" | "posvenda_id" | "representante_vendedor_id";
      value: string | null;
    }) => {
      const { error } = await supabase
        .from("pdv_customers")
        .update({ [field]: value } as any)
        .eq("id", customerId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vendedor-customers-all"] });
      toast.success(t.assignmentUpdated);
    },
    onError: () => toast.error(t.assignmentError),
  });

  const filteredCustomers = customers.filter((c) =>
    c.nome?.toLowerCase().includes(search.toLowerCase())
  );

  // Stats
  const customersWithVendedor = customers.filter((c) => c.vendedor_id).length;
  const customersWithPosvenda = customers.filter((c) => c.posvenda_id).length;
  const customersWithBoth = customers.filter((c) => c.vendedor_id && c.posvenda_id).length;

  if (!selectedCompany) {
    return (
      <Card className={theme.cardClass}>
        <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
          {t.selectCompany}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4 p-4 lg:p-0">
      <div className="flex items-center justify-between">
        <h1 className={cn("text-xl font-bold", theme.textPrimary)}>{t.sellersTitle}</h1>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { value: customers.length, label: t.customers },
          { value: customersWithVendedor, label: t.withSeller },
          { value: customersWithPosvenda, label: t.withAfterSales },
          { value: customersWithBoth, label: t.complete },
        ].map((stat) => (
          <div key={stat.label} className={cn("p-3 text-center border", theme.border)}>
            <p className={cn("text-2xl font-bold", theme.textPrimary)}>{stat.value}</p>
            <p className={cn("text-xs", theme.textSecondary)}>{stat.label}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="visao">
        <ReorderableTabsList groupKey="ClienteVendedores" className={cn("bg-transparent border-b rounded-none h-auto p-0 w-full justify-start gap-0", isDark ? "border-white/10" : "border-border")}>
          <TabsTrigger value="visao" className={cn("rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:shadow-none px-4 py-2 text-sm", isDark ? "text-white/50 data-[state=active]:text-white data-[state=active]:bg-transparent" : "text-muted-foreground data-[state=active]:text-foreground data-[state=active]:bg-transparent")}>
            <Users className="h-4 w-4 mr-2" /> {t.overview}
          </TabsTrigger>
          {isAdmin && (
            <TabsTrigger value="config" className={cn("rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:shadow-none px-4 py-2 text-sm", isDark ? "text-white/50 data-[state=active]:text-white data-[state=active]:bg-transparent" : "text-muted-foreground data-[state=active]:text-foreground data-[state=active]:bg-transparent")}>
              <Settings className="h-4 w-4 mr-2" /> {t.configure}
            </TabsTrigger>
          )}
          <TabsTrigger value="mapa" className={cn("rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:shadow-none px-4 py-2 text-sm", isDark ? "text-white/50 data-[state=active]:text-white data-[state=active]:bg-transparent" : "text-muted-foreground data-[state=active]:text-foreground data-[state=active]:bg-transparent")}>
            <MapPin className="h-4 w-4 mr-2" /> {t.map}
          </TabsTrigger>
        </ReorderableTabsList>

        {/* Visão Geral - grouped by vendedor */}
        <TabsContent value="visao" className="mt-4 space-y-4">
          {vendedores.map((v) => {
            const vendorCustomers = customers.filter((c) => c.vendedor_id === v.id);
            if (vendorCustomers.length === 0) return null;
            return (
              <Card key={v.id} className={theme.cardClass}>
                <CardHeader className={cn("pb-3 border-b", theme.border)}>
                  <CardTitle className={cn("text-base flex items-center gap-2", theme.textPrimary)}>
                    <UserCheck className={cn("h-4 w-4", theme.accent)} />
                    {v.nome}
                    <Badge variant="secondary" className={cn("text-xs ml-auto", isDark && "bg-white/10 text-white/60")}>
                      {vendorCustomers.length} {t.customers.toLowerCase()}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-3 space-y-2">
                  {vendorCustomers.map((c) => {
                    const pvName = getMemberName(c.posvenda_id);
                    return (
                      <div key={c.id} className={cn("flex items-center justify-between p-2 rounded-lg", isDark ? "bg-white/5" : "bg-muted/50")}>
                        <span className={cn("text-sm font-medium", theme.textPrimary)}>{c.nome}</span>
                        {pvName ? (
                          <Badge className={cn("text-[10px]", isDark ? "bg-purple-900/50 text-purple-300" : "bg-purple-100 text-purple-700")}>
                            <ShieldCheck className="h-3 w-3 mr-1" />
                            {pvName}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className={cn("text-[10px]", isDark && "border-white/20 text-white/40")}>
                            {t.noAfterSales}
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            );
          })}

          {/* Customers without vendedor */}
          {(() => {
            const unassigned = customers.filter((c) => !c.vendedor_id);
            if (unassigned.length === 0) return null;
            return (
              <Card className={theme.cardClass}>
                <CardHeader className={cn("pb-3 border-b", theme.border)}>
                  <CardTitle className={cn("text-base", theme.textSecondary)}>
                    {t.customersWithoutSeller} ({unassigned.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-3 space-y-2">
                  {unassigned.map((c) => (
                    <div key={c.id} className={cn("flex items-center p-2 rounded-lg", isDark ? "bg-white/5" : "bg-muted/50")}>
                      <span className={cn("text-sm", theme.textPrimary)}>{c.nome}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })()}
        </TabsContent>

        {/* Config Tab */}
        {isAdmin && (
          <TabsContent value="config" className="mt-4 space-y-4">
            <Card className={theme.cardClass}>
              <CardHeader className={cn("border-b", theme.border)}>
                <CardTitle className={cn("text-base", theme.textPrimary)}>
                  {t.assignSellerAfterSales}
                </CardTitle>
                <div className="relative mt-2">
                  <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
                  <Input
                    placeholder={t.searchCustomer}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className={cn("pl-9", isDark && "bg-white/5 border-white/10 text-white")}
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {filteredCustomers.length === 0 ? (
                  <p className={cn("p-6 text-center", theme.textSecondary)}>
                    {t.noCustomerFound}
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className={cn(isDark && "border-white/10")}>
                        <TableHead className={theme.textSecondary}>{t.customer}</TableHead>
                        <TableHead className={theme.textSecondary}>{t.seller}</TableHead>
                        <TableHead className={theme.textSecondary}>{t.afterSales}</TableHead>
                        <TableHead className={theme.textSecondary}>Representação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCustomers.map((c) => (
                        <TableRow key={c.id} className={cn(isDark && "border-white/10")}>
                          <TableCell className={cn("font-medium", theme.textPrimary)}>
                            {c.nome}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={c.vendedor_id || "none"}
                              onValueChange={(val) =>
                                updateAssignment.mutate({
                                  customerId: c.id,
                                  field: "vendedor_id",
                                  value: val === "none" ? null : val,
                                })
                              }
                            >
                              <SelectTrigger className={cn("w-[180px]", isDark && "bg-white/5 border-white/10 text-white")}>
                                <SelectValue placeholder={t.selectPlaceholder} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">{t.none}</SelectItem>
                                {vendedores.map((v) => (
                                  <SelectItem key={v.id} value={v.id}>
                                    {v.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={c.posvenda_id || "none"}
                              onValueChange={(val) =>
                                updateAssignment.mutate({
                                  customerId: c.id,
                                  field: "posvenda_id",
                                  value: val === "none" ? null : val,
                                })
                              }
                            >
                              <SelectTrigger className={cn("w-[180px]", isDark && "bg-white/5 border-white/10 text-white")}>
                                <SelectValue placeholder={t.selectPlaceholder} />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">{t.none}</SelectItem>
                                {posVendas.map((pv) => (
                                  <SelectItem key={pv.id} value={pv.id}>
                                    {pv.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={c.representante_vendedor_id || "none"}
                              onValueChange={(val) =>
                                updateAssignment.mutate({
                                  customerId: c.id,
                                  field: "representante_vendedor_id",
                                  value: val === "none" ? null : val,
                                })
                              }
                            >
                              <SelectTrigger className={cn("w-[180px]", isDark && "bg-white/5 border-white/10 text-white")}>
                                <SelectValue placeholder="Selecione..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Nenhum</SelectItem>
                                {vendedores.map((v) => (
                                  <SelectItem key={v.id} value={v.id}>
                                    {v.nome}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
        <TabsContent value="mapa" className="mt-4">
          <BrazilMapSVG />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteVendedores;
