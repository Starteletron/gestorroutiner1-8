import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, XCircle, PackageCheck } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import ScannerInput from "./ScannerInput";

interface ScanLine {
  code: string;
  ok: boolean;
  message: string;
  at: string;
}

export default function ReceiveScanTab() {
  const { selectedCompany } = useClient();
  const companyId = selectedCompany?.id;
  const qc = useQueryClient();
  const [log, setLog] = useState<ScanLine[]>([]);

  const { data: pendentes = 0 } = useQuery({
    queryKey: ["recebimento-count", companyId, "pendente"],
    enabled: !!companyId,
    queryFn: async () => {
      const { count } = await supabase
        .from("receiving_labels")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId!)
        .eq("status", "pendente");
      return count ?? 0;
    },
  });

  const push = (line: ScanLine) => setLog((prev) => [line, ...prev].slice(0, 50));

  const logEvent = async (labelId: string | null, codigo: string, resultado: string, mensagem: string) => {
    if (!companyId) return;
    const { data: userData } = await supabase.auth.getUser();
    await supabase.from("receiving_label_events").insert({
      company_id: companyId,
      label_id: labelId,
      codigo_lido: codigo,
      tipo: "recebimento",
      resultado,
      mensagem,
      created_by: userData.user?.id ?? null,
    } as any);
  };

  const handleScan = async (code: string) => {
    if (!companyId) return;
    const codigo = code.trim().toUpperCase();
    const { data: label, error } = await supabase
      .from("receiving_labels")
      .select("*")
      .eq("company_id", companyId)
      .eq("codigo", codigo)
      .maybeSingle();

    if (error || !label) {
      await logEvent(null, codigo, "erro", "Etiqueta não encontrada");
      push({ code: codigo, ok: false, message: "Etiqueta não encontrada", at: new Date().toLocaleTimeString("pt-BR") });
      toast({ title: "Etiqueta não encontrada", variant: "destructive" });
      return;
    }
    if ((label as any).status === "cancelada") {
      await logEvent(label.id, codigo, "erro", "Etiqueta cancelada");
      push({ code: codigo, ok: false, message: "Etiqueta cancelada", at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }
    if ((label as any).status !== "pendente") {
      await logEvent(label.id, codigo, "duplicado", "Etiqueta já recebida");
      push({
        code: codigo,
        ok: false,
        message: `Já ${(label as any).status === "armazenada" ? "armazenada" : "recebida"}: ${(label as any).product_name || ""}`,
        at: new Date().toLocaleTimeString("pt-BR"),
      });
      return;
    }

    const { data: userData } = await supabase.auth.getUser();
    const { error: upErr } = await supabase
      .from("receiving_labels")
      .update({
        status: "recebida",
        received_at: new Date().toISOString(),
        received_by: userData.user?.id ?? null,
      } as any)
      .eq("id", label.id);

    if (upErr) {
      await logEvent(label.id, codigo, "erro", upErr.message);
      push({ code: codigo, ok: false, message: upErr.message, at: new Date().toLocaleTimeString("pt-BR") });
      return;
    }

    await logEvent(label.id, codigo, "ok", "Mercadoria recebida");
    push({
      code: codigo,
      ok: true,
      message: `Recebida: ${(label as any).product_name || "produto"}`,
      at: new Date().toLocaleTimeString("pt-BR"),
    });
    qc.invalidateQueries({ queryKey: ["recebimento-labels", companyId] });
    qc.invalidateQueries({ queryKey: ["recebimento-count", companyId, "pendente"] });
  };

  return (
    <div className="space-y-4">
      <Card className="rounded-none border-border shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="h-4 w-4" /> Receber mercadoria
            <Badge variant="secondary">{pendentes} pendente(s)</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Bipe a etiqueta de cada volume recebido. O status muda de <strong>Pendente</strong> para <strong>Recebida</strong>.
          </p>
          <ScannerInput placeholder="Bipe a etiqueta (ET-...)" onScan={handleScan} />
        </CardContent>
      </Card>

      <Card className="rounded-none border-border shadow-none">
        <CardHeader><CardTitle className="text-base">Histórico da sessão</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {!log.length && <p className="text-sm text-muted-foreground">Nenhuma leitura ainda.</p>}
          {log.map((l, i) => (
            <div key={`${l.code}-${i}`} className={`flex items-center gap-2 rounded-md border p-2 text-sm ${l.ok ? "border-emerald-500/30 bg-emerald-500/5" : "border-destructive/30 bg-destructive/5"}`}>
              {l.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-destructive" />}
              <span className="font-mono text-xs">{l.code}</span>
              <span className="flex-1">{l.message}</span>
              <span className="text-xs text-muted-foreground">{l.at}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
