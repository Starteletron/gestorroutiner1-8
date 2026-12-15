import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CheckCircle2, MapPin, XCircle, Warehouse } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import ScannerInput from "./ScannerInput";

interface ScanLine {
  code: string;
  ok: boolean;
  message: string;
  at: string;
}

export default function StoreScanTab() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const qc = useQueryClient();

  const [location, setLocation] = useState<any>(null);
  const [log, setLog] = useState<ScanLine[]>([]);

  const { data: recebidas = [] } = useQuery({
    queryKey: ["recebimento-recebidas", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receiving_labels")
        .select("*, sugerido:suggested_location_id(codigo)")
        .eq("company_id", companyId!)
        .eq("status", "recebida")
        .order("received_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const push = (line: ScanLine) => setLog((prev) => [line, ...prev].slice(0, 50));

  const logEvent = async (labelId: string | null, codigo: string, resultado: string, mensagem: string, locationId?: string | null) => {
    if (!companyId) return;
    const { data: userData } = await supabase.auth.getUser();
    await supabase.from("receiving_label_events").insert({
      company_id: companyId,
      label_id: labelId,
      codigo_lido: codigo,
      tipo: "armazenagem",
      resultado,
      mensagem,
      location_id: locationId ?? null,
      created_by: userData.user?.id ?? null,
    } as any);
  };

  const scanLocation = async (code: string) => {
    if (!companyId) return;
    const codigo = code.trim().toUpperCase();
    const { data, error } = await supabase
      .from("stock_locations")
      .select("*")
      .eq("company_id", companyId)
      .or(`codigo.eq.${codigo},barcode.eq.${codigo}`)
      .maybeSingle();
    if (error || !data) {
      toast({ title: "Endereço não encontrado", description: codigo, variant: "destructive" });
      push({ code: codigo, ok: false, message: "Endereço não encontrado", at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }
    setLocation(data);
    toast({ title: `Endereço ${data.codigo} selecionado` });
  };

  const scanLabel = async (code: string) => {
    if (!companyId || !location) return;
    const codigo = code.trim().toUpperCase();
    const { data: label } = await supabase
      .from("receiving_labels")
      .select("*")
      .eq("company_id", companyId)
      .eq("codigo", codigo)
      .maybeSingle();

    if (!label) {
      await logEvent(null, codigo, "erro", "Etiqueta não encontrada", location.id);
      push({ code: codigo, ok: false, message: "Etiqueta não encontrada", at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }
    if ((label as any).status === "pendente") {
      await logEvent(label.id, codigo, "erro", "Etiqueta ainda não recebida", location.id);
      push({ code: codigo, ok: false, message: "Bipe primeiro no recebimento", at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }
    if ((label as any).status !== "recebida") {
      await logEvent(label.id, codigo, "duplicado", `Etiqueta ${(label as any).status}`, location.id);
      push({ code: codigo, ok: false, message: `Etiqueta já ${(label as any).status}`, at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }

    const { data: userData } = await supabase.auth.getUser();
    const { error: upErr } = await supabase
      .from("receiving_labels")
      .update({
        status: "armazenada",
        location_id: location.id,
        stored_at: new Date().toISOString(),
        stored_by: userData.user?.id ?? null,
        warehouse_id: location.warehouse_id || (label as any).warehouse_id || null,
      } as any)
      .eq("id", label.id);

    if (upErr) {
      await logEvent(label.id, codigo, "erro", upErr.message, location.id);
      push({ code: codigo, ok: false, message: upErr.message, at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }

    // Atualiza o endereço do produto no cadastro
    if ((label as any).product_id) {
      await supabase
        .from("products")
        .update({
          zona: location.zona,
          corredor: location.corredor,
          prateleira: location.prateleira,
          nivel_prateleira: location.nivel,
          lado: location.lado,
          ...(location.warehouse_id ? { warehouse_id: location.warehouse_id } : {}),
        } as any)
        .eq("id", (label as any).product_id);
    }

    await logEvent(label.id, codigo, "ok", `Armazenada em ${location.codigo}`, location.id);
    push({
      code: codigo,
      ok: true,
      message: `${(label as any).product_name || "Produto"} → ${location.codigo}`,
      at: new Date().toLocaleTimeString("pt-BR"),
    });
    qc.invalidateQueries({ queryKey: ["recebimento-labels", companyId] });
    qc.invalidateQueries({ queryKey: ["recebimento-recebidas", companyId] });
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        {/* Etapa 1 */}
        <div className={`border ${location ? "border-emerald-500/40" : "border-border"} bg-card`}>
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <MapPin className="h-4 w-4" /> 1 · Local
            </div>
            {location && (
              <Button variant="ghost" size="sm" className="h-6 rounded-none px-2 text-xs" onClick={() => setLocation(null)}>
                Trocar
              </Button>
            )}
          </div>
          <div className="space-y-2 p-3">
            <ScannerInput placeholder="Bipe o código do endereço (LOC-...)" onScan={scanLocation} autoFocus={!location} />
            {location ? (
              <div className="flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span className="font-mono font-semibold">{location.codigo}</span>
                <span className="ml-auto text-xs text-muted-foreground">Local ativo</span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Bipe a etiqueta da prateleira para liberar a etapa 2.</p>
            )}
          </div>
        </div>

        {/* Etapa 2 */}
        <div className={`border bg-card ${location ? "border-border" : "border-dashed border-border opacity-70"}`}>
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Warehouse className="h-4 w-4" /> 2 · Mercadorias
            </div>
            <span className="text-xs text-muted-foreground">
              {log.filter((l) => l.ok).length} armazenadas nesta sessão
            </span>
          </div>
          <div className="space-y-2 p-3">
            <ScannerInput
              placeholder={location ? "Bipe a etiqueta (ET-...)" : "Bipe primeiro o local"}
              onScan={scanLabel}
              disabled={!location}
              autoFocus={!!location}
            />
            <p className="text-xs text-muted-foreground">
              {location ? `Todas as leituras irão para ${location.codigo}.` : "Aguardando leitura do endereço."}
            </p>
          </div>
        </div>
      </div>

      {/* Histórico */}
      <div className="border border-border bg-card">
        <div className="border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Histórico da sessão
        </div>
        <div className="max-h-64 overflow-y-auto">
          {!log.length && <p className="px-3 py-4 text-sm text-muted-foreground">Nenhuma leitura ainda.</p>}
          {log.map((l, i) => (
            <div
              key={`${l.code}-${i}`}
              className={`flex items-center gap-2 border-b border-border/60 px-3 py-2 text-sm last:border-b-0 ${
                l.ok ? "bg-emerald-500/5" : "bg-destructive/5"
              }`}
            >
              {l.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <XCircle className="h-4 w-4 shrink-0 text-destructive" />}
              <span className="font-mono text-xs">{l.code}</span>
              <span className="flex-1 truncate">{l.message}</span>
              <span className="text-xs text-muted-foreground">{l.at}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Pendentes */}
      <div className="border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Recebidas aguardando armazenagem
          <Badge variant="secondary" className="rounded-none">{recebidas.length}</Badge>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead className="h-9 text-xs">Etiqueta</TableHead>
                <TableHead className="h-9 text-xs">Produto</TableHead>
                <TableHead className="h-9 text-xs">Endereço sugerido</TableHead>
                <TableHead className="h-9 text-xs">Recebida em</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!recebidas.length && (
                <TableRow><TableCell colSpan={4} className="py-6 text-center text-sm text-muted-foreground">Nada pendente de armazenagem.</TableCell></TableRow>
              )}
              {(recebidas as any[]).map((l) => (
                <TableRow key={l.id} className="h-9">
                  <TableCell className="py-1.5 font-mono text-xs">{l.codigo}</TableCell>
                  <TableCell className="py-1.5 text-sm">{l.product_name}</TableCell>
                  <TableCell className="py-1.5 font-mono text-xs">{l.sugerido?.codigo || "—"}</TableCell>
                  <TableCell className="py-1.5 text-xs text-muted-foreground">
                    {l.received_at ? new Date(l.received_at).toLocaleString("pt-BR") : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}

