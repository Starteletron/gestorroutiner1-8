import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bell, ChevronRight, X, MessageSquare } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface PendingRequest {
  id: string;
  protocol: string | null;
  subject: string | null;
  category: string | null;
  status: string;
  created_at: string;
  company_id: string;
  companyName?: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  alteracao_cadastral: "Alteração Cadastral",
  segunda_via: "Segunda Via",
  duvida_fiscal: "Dúvida Fiscal",
  duvida_dp: "Dúvida DP",
  nota_fiscal: "Nota Fiscal",
  nota_fiscal_servico: "NF de Serviço",
  recalculo_guia: "Recálculo de Guia",
  duvida_contabil: "Dúvida Contábil",
  melhoria_sistema: "Melhoria do Sistema",
  financeiro: "Financeiro",
  outros: "Outros",
};

export const PendingRequestsFloating = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const { data: requests = [] } = useQuery({
    queryKey: ["floating-pending-requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_requests")
        .select("id, protocol, subject, category, status, created_at, company_id")
        .in("status", ["aberta", "aberto", "em_andamento"])
        .neq("subject", "Chat Geral")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;
      if (!data?.length) return [] as PendingRequest[];

      const companyIds = [...new Set(data.map((r) => r.company_id))];
      const { data: companies } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia")
        .in("id", companyIds);

      const map = new Map(
        (companies || []).map((c) => [c.id, c.nome_fantasia || c.razao_social || ""]),
      );

      return data.map((r) => ({ ...r, companyName: map.get(r.company_id) })) as PendingRequest[];
    },
    refetchInterval: 30000,
  });

  const count = requests.length;
  const isOnConversas = location.pathname.startsWith("/app/conversas");

  if (count === 0 || dismissed || isOnConversas) return null;

  return (
    <div className="fixed bottom-24 right-4 z-40 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div className="w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-destructive/40 bg-card shadow-2xl animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">
                  {count} solicitação{count > 1 ? "ões" : ""} pendente{count > 1 ? "s" : ""}
                </p>
                <p className="text-xs text-muted-foreground">Aguardando atendimento</p>
              </div>
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <ScrollArea className="max-h-72">
            <div className="divide-y divide-border">
              {requests.map((request) => (
                <button
                  key={request.id}
                  type="button"
                  onClick={() => navigate("/app/conversas")}
                  className="w-full px-4 py-3 text-left transition-colors hover:bg-muted/60"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    {request.protocol && (
                      <span className="font-mono text-[11px] text-muted-foreground">{request.protocol}</span>
                    )}
                    {request.category && (
                      <Badge variant="outline" className="text-[10px]">
                        {CATEGORY_LABELS[request.category] || request.category}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-medium">{request.subject || "Solicitação"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {request.companyName || "Cliente"} ·{" "}
                    {format(new Date(request.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </p>
                </button>
              ))}
            </div>
          </ScrollArea>

          <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2">
            <Button variant="ghost" size="sm" onClick={() => setDismissed(true)}>
              Ocultar por agora
            </Button>
            <Button variant="destructive" size="sm" className="gap-1" onClick={() => navigate("/app/conversas")}>
              Ver todas
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <Button
        variant="destructive"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "gap-2 rounded-full shadow-lg shadow-destructive/30",
          !open && "animate-pulse",
        )}
      >
        <MessageSquare className="h-4 w-4" />
        <span className="hidden sm:inline">Solicitações pendentes</span>
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive-foreground px-1 text-xs font-bold text-destructive">
          {count}
        </span>
      </Button>
    </div>
  );
};

export default PendingRequestsFloating;
