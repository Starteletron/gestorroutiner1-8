import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase as appSupabase } from "@/integrations/supabase/client";
const supabase = appSupabase;
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Users, AlertTriangle, Cake, CalendarClock, UserCheck, ShieldAlert } from "lucide-react";

export default function ClienteLifecycleDashboard() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ["lifecycle-customers", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await appSupabase
        .from("pdv_customers")
        .select("id, nome, telefone, email, status_financeiro, data_nascimento, created_at, nivel_confianca")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const { data: sales = [] } = useQuery({
    queryKey: ["lifecycle-sales", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await appSupabase
        .from("store_orders")
        .select("customer_id, created_at, preco_total")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false });
      if (error) return [];
      return data || [];
    },
    enabled: !!companyId,
  });

  const stats = useMemo(() => {
    const now = new Date();
    const lastSaleByCustomer = new Map<string, Date>();
    sales.forEach((s: any) => {
      if (!s.customer_id) return;
      const dt = new Date(s.created_at);
      const current = lastSaleByCustomer.get(s.customer_id);
      if (!current || dt > current) {
        lastSaleByCustomer.set(s.customer_id, dt);
      }
    });

    let ativos = 0;
    let inativos30 = 0;
    let inativos60 = 0;
    let inativos90 = 0;
    let aniversariantesMes: any[] = [];
    let pendentesFinanceiro: any[] = [];

    const currentMonth = now.getMonth();

    customers.forEach((c: any) => {
      const lastSale = lastSaleByCustomer.get(c.id);
      const daysInactive = lastSale
        ? Math.floor((now.getTime() - lastSale.getTime()) / (1000 * 60 * 60 * 24))
        : Math.floor((now.getTime() - new Date(c.created_at).getTime()) / (1000 * 60 * 60 * 24));

      if (daysInactive <= 30) ativos++;
      else if (daysInactive <= 60) inativos30++;
      else if (daysInactive <= 90) inativos60++;
      else inativos90++;

      if (c.data_nascimento) {
        const [, m] = c.data_nascimento.split("-");
        if (m && parseInt(m, 10) - 1 === currentMonth) {
          aniversariantesMes.push(c);
        }
      }

      if (c.status_financeiro === "pendente") {
        pendentesFinanceiro.push(c);
      }
    });

    return {
      total: customers.length,
      ativos,
      inativos30,
      inativos60,
      inativos90,
      aniversariantesMes,
      pendentesFinanceiro,
    };
  }, [customers, sales]);

  if (isLoading) {
    return <div className="p-8 text-center text-muted-foreground text-sm">Carregando métricas de clientes...</div>;
  }

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Ativos (&le;30d)</p>
              <p className="text-2xl font-bold">{stats.ativos}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-600">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Inativos 31-60d</p>
              <p className="text-2xl font-bold">{stats.inativos30}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-orange-500/10 text-orange-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Inativos 61-90d</p>
              <p className="text-2xl font-bold">{stats.inativos60}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-rose-500/10 text-rose-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground font-medium">Inativos 90d+</p>
              <p className="text-2xl font-bold">{stats.inativos90}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Cake className="h-4 w-4 text-pink-500" /> Aniversariantes do Mês ({stats.aniversariantesMes.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 max-h-72 overflow-auto">
            {stats.aniversariantesMes.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground text-center">Nenhum aniversariante registrado neste mês.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>WhatsApp</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.aniversariantesMes.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium text-xs">{c.nome}</TableCell>
                      <TableCell className="text-xs font-mono">{c.data_nascimento}</TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">{c.telefone || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Régua de Cobrança / Pendentes ({stats.pendentesFinanceiro.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 max-h-72 overflow-auto">
            {stats.pendentesFinanceiro.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground text-center">Nenhum cliente com cobrança pendente.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>WhatsApp</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stats.pendentesFinanceiro.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium text-xs">{c.nome}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/30 text-[10px]">
                          Pendente
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">{c.telefone || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
