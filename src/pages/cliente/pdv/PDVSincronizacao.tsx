import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { RefreshCw, Download, AlertTriangle, CheckCircle2, CloudOff, Trash2 } from "lucide-react";
import { localDB, type OutboxOperation } from "@/lib/offline/db";
import { useOfflineSync } from "@/hooks/useOfflineSync";

export default function PDVSincronizacao() {
  const { selectedCompany } = useClient() as any;
  const companyId = selectedCompany?.id as string | undefined;
  const queryClient = useQueryClient();
  const { state, pending, lastSync, sync, syncing } = useOfflineSync({ companyId });
  const [outbox, setOutbox] = useState<OutboxOperation[]>([]);

  const loadOutbox = async () => {
    if (!companyId) return;
    const rows = await localDB.outbox.where("company_id").equals(companyId).toArray();
    setOutbox(rows.sort((a, b) => b.created_at_local.localeCompare(a.created_at_local)));
  };

  useEffect(() => {
    loadOutbox();
    const id = setInterval(loadOutbox, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, syncing]);

  const { data: conflicts, refetch: refetchConflicts } = useQuery({
    queryKey: ["pdv-sync-conflicts", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("pdv_sync_conflicts")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const openConflicts = useMemo(
    () => (conflicts || []).filter((c: any) => c.status === "aberto"),
    [conflicts]
  );

  const resolve = async (id: string, resolution: string) => {
    const { error } = await supabase
      .from("pdv_sync_conflicts")
      .update({
        status: "resolvido",
        resolution,
        resolved_at: new Date().toISOString(),
        resolved_by: (await supabase.auth.getUser()).data.user?.id ?? null,
      })
      .eq("id", id);
    if (error) {
      toast({ title: "Erro ao resolver", description: error.message, variant: "destructive" });
      return;
    }
    await localDB.conflicts.clear();
    refetchConflicts();
    queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
    toast({ title: "Conflito resolvido" });
  };

  const clearSent = async () => {
    if (!companyId) return;
    const rows = await localDB.outbox.where("company_id").equals(companyId).toArray();
    await localDB.outbox.bulkDelete(rows.filter((r) => r.status === "enviado").map((r) => r.id));
    loadOutbox();
    toast({ title: "Histórico enviado limpo" });
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      pendente: "bg-amber-500/15 text-amber-600 border-amber-500/30",
      enviando: "bg-blue-500/15 text-blue-600 border-blue-500/30",
      enviado: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
      erro: "bg-red-500/15 text-red-600 border-red-500/30",
      conflito: "bg-orange-500/15 text-orange-600 border-orange-500/30",
    };
    return <Badge variant="outline" className={`rounded-none ${map[s] || ""}`}>{s}</Badge>;
  };

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Sincronização do PDV</h1>
          <p className="text-sm text-muted-foreground">
            Fila de envio, catálogo local e conflitos de estoque.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="rounded-none" onClick={() => sync("pull")} disabled={syncing || state === "offline"}>
            <Download className="mr-2 h-4 w-4" /> Baixar catálogo
          </Button>
          <Button className="rounded-none" onClick={() => sync("full")} disabled={syncing || state === "offline"}>
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} /> Sincronizar agora
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="rounded-none shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Conexão</p>
            <p className="flex items-center gap-2 text-lg font-bold">
              {state === "offline" ? <CloudOff className="h-4 w-4 text-amber-600" /> : <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              {state === "offline" ? "Offline" : state === "syncing" ? "Sincronizando" : "Online"}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-none shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pendentes de envio</p>
            <p className="text-lg font-bold">{pending}</p>
          </CardContent>
        </Card>
        <Card className="rounded-none shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Conflitos abertos</p>
            <p className="text-lg font-bold text-orange-600">{openConflicts.length}</p>
          </CardContent>
        </Card>
        <Card className="rounded-none shadow-none">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Último catálogo</p>
            <p className="text-sm font-semibold">
              {lastSync ? new Date(lastSync).toLocaleString("pt-BR") : "Nunca baixado"}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-none shadow-none">
        <CardHeader className="flex flex-row items-center justify-between py-3">
          <CardTitle className="text-base">Fila de operações offline</CardTitle>
          <Button size="sm" variant="ghost" className="rounded-none" onClick={clearSent}>
            <Trash2 className="mr-1 h-3.5 w-3.5" /> Limpar enviados
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nº local</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Criado em</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Nº na nuvem</TableHead>
                <TableHead>Erro</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {outbox.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    Nenhuma operação offline registrada.
                  </TableCell>
                </TableRow>
              )}
              {outbox.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-xs">{o.local_number || "—"}</TableCell>
                  <TableCell className="text-xs">{o.type}</TableCell>
                  <TableCell className="text-xs">{new Date(o.created_at_local).toLocaleString("pt-BR")}</TableCell>
                  <TableCell>{statusBadge(o.status)}</TableCell>
                  <TableCell className="font-mono text-xs">{o.server_number || "—"}</TableCell>
                  <TableCell className="max-w-[280px] truncate text-xs text-red-600">{o.last_error || ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="rounded-none shadow-none">
        <CardHeader className="py-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-orange-600" /> Conflitos de sincronização
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Caixa</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Detalhes</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(conflicts || []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    Nenhum conflito registrado.
                  </TableCell>
                </TableRow>
              )}
              {(conflicts || []).map((c: any) => (
                <TableRow key={c.id}>
                  <TableCell className="text-xs">{new Date(c.created_at).toLocaleString("pt-BR")}</TableCell>
                  <TableCell className="font-mono text-xs">{c.device_id || "—"}</TableCell>
                  <TableCell className="text-xs font-medium">{c.reason}</TableCell>
                  <TableCell className="max-w-[360px] text-xs text-muted-foreground">{c.details}</TableCell>
                  <TableCell>{statusBadge(c.status === "aberto" ? "conflito" : "enviado")}</TableCell>
                  <TableCell className="text-right">
                    {c.status === "aberto" ? (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" className="h-7 rounded-none text-xs" onClick={() => resolve(c.id, "aceitar_nuvem")}>
                          Aceitar nuvem
                        </Button>
                        <Button size="sm" variant="outline" className="h-7 rounded-none text-xs" onClick={() => resolve(c.id, "ajuste_estoque")}>
                          Ajustar estoque
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 rounded-none text-xs" onClick={() => resolve(c.id, "descartado")}>
                          Descartar
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">{c.resolution}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
