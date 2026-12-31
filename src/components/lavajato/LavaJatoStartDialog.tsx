import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Play } from "lucide-react";
import { LavaJatoOrder, useOrderActions, formatOrderNumber } from "@/hooks/useLavaJato";
import { useLavaJatoWashers } from "@/hooks/useLavaJatoOperations";
import { addonsWithoutExecutor } from "@/lib/lavajato-rules";
import LavaJatoWhatsAppCheckbox from "./LavaJatoWhatsAppCheckbox";

export default function LavaJatoStartDialog({ companyId, order, onClose }: { companyId: string; order: LavaJatoOrder | null; onClose: () => void }) {
  const { data: washers = [], isLoading, isError, refetch } = useLavaJatoWashers(companyId);
  const actions = useOrderActions(companyId);
  const [employeeId, setEmployeeId] = useState("");
  const [addons, setAddons] = useState<Record<string, string>>({});
  const [enviarWhatsapp, setEnviarWhatsapp] = useState(true);
  useEffect(() => {
    setEmployeeId(order?.washer_employee_id || "");
    setAddons(Object.fromEntries((order?.lavajato_order_items || []).filter((i) => i.tipo === "adicional").map((i) => [i.id, i.executor_employee_id || ""])));
    setEnviarWhatsapp(true);
  }, [order?.id]);
  const missing = addonsWithoutExecutor(order?.lavajato_order_items || [], addons);
  return <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>Iniciar lavagem</DialogTitle><DialogDescription>{order && `${formatOrderNumber(order.numero)} · ${order.placa || order.cliente_nome || "Sem placa"}`}</DialogDescription></DialogHeader>
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando lavadores...</p> : isError ? <div><p className="text-sm text-destructive">Não foi possível carregar os lavadores.</p><Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button></div> : !washers.length ? <p className="text-sm text-muted-foreground">Nenhum lavador disponível. Cadastre um funcionário ativo com o cargo "Lavador" (ou marque-o como habilitado para o Lava-Jato) no cadastro de funcionários.</p> : <>
        <div className="space-y-2"><Label htmlFor="start-washer">Lavador responsável</Label><Select value={employeeId} onValueChange={setEmployeeId}><SelectTrigger id="start-washer"><SelectValue placeholder="Selecione o lavador" /></SelectTrigger><SelectContent>{washers.map((w) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}</SelectContent></Select></div>
        {(order?.lavajato_order_items || []).filter((i) => i.tipo === "adicional").map((i) => <div key={i.id} className="space-y-2"><Label htmlFor={`addon-${i.id}`}>Quem faz: {i.nome}</Label><Select value={addons[i.id] || ""} onValueChange={(v) => setAddons((prev) => ({ ...prev, [i.id]: v }))}><SelectTrigger id={`addon-${i.id}`}><SelectValue placeholder="Selecione o responsável pelo adicional" /></SelectTrigger><SelectContent>{washers.map((w) => <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>)}</SelectContent></Select></div>)}
        {missing.length > 0 && <p className="text-xs text-muted-foreground">Informe quem faz cada adicional antes de iniciar.</p>}
      </>}
      <LavaJatoWhatsAppCheckbox
        checked={enviarWhatsapp}
        onCheckedChange={setEnviarWhatsapp}
        disabled={actions.iniciar.isPending}
        description="Avisa o cliente que a lavagem começou. Desmarque para não enviar."
      />
      <DialogFooter><Button variant="outline" onClick={onClose}>Voltar</Button><Button disabled={!employeeId || missing.length > 0 || actions.iniciar.isPending} onClick={async () => {
        if (!order) return;
        try { await actions.iniciar.mutateAsync({ order, employeeId, addonExecutors: addons, notifyWhatsapp: enviarWhatsapp }); onClose(); } catch { /* mutation reports the error */ }
      }}>{actions.iniciar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}Confirmar início</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
