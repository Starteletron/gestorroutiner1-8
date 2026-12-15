import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Warehouse, AlertTriangle, Check, Briefcase, Loader2, Ban } from "lucide-react";
import { ModelSelector } from "./ModelSelector";

type SnStatus = "disponivel" | "uso_interno" | "avariado" | "indisponivel" | "expedido";

const STATUS_OPTIONS: { value: SnStatus; label: string; description: string; icon: any; color: string }[] = [
  { value: "disponivel", label: "Disponível", description: "Pode ser usado na expedição", icon: Check, color: "text-emerald-500" },
  { value: "uso_interno", label: "Para uso interno", description: "Separado – não expedir", icon: Briefcase, color: "text-blue-500" },
  { value: "avariado", label: "Avaria", description: "Com defeito – não expedir", icon: AlertTriangle, color: "text-orange-500" },
  { value: "indisponivel", label: "Indisponível", description: "Bloqueado – não expedir", icon: Ban, color: "text-muted-foreground" },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedIds: string[];
  companyId: string;
  branches: any[];
  warehouses: any[];
  isDark: boolean;
  theme: any;
  onSuccess: () => void;
}

export function BulkEditSerialsDialog({
  open,
  onOpenChange,
  selectedIds,
  companyId,
  branches,
  warehouses,
  isDark,
  theme,
  onSuccess,
}: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [changes, setChanges] = useState({
    status: { active: false, value: "disponivel" as SnStatus },
    motivo: { active: false, value: "" },
    source_branch_id: { active: false, value: "" },
    warehouse_id: { active: false, value: "" },
    product: { active: false, productId: "", productName: "" },
    observacoes: { active: false, value: "", mode: "replace" as "replace" | "append" },
  });

  const editBulk = useMutation({
    mutationFn: async () => {
      const payload: any = { updated_at: new Date().toISOString() };
      
      if (changes.status.active) {
        payload.status = changes.status.value;
        if (changes.status.value !== "disponivel" && changes.motivo.active) {
          payload.motivo = changes.motivo.value;
        } else if (changes.status.value === "disponivel") {
          payload.motivo = null;
        }
      }

      if (changes.source_branch_id.active) {
        payload.source_branch_id = changes.source_branch_id.value === "__matriz__" ? companyId : changes.source_branch_id.value;
      }
      
      if (changes.warehouse_id.active) {
        payload.warehouse_id = changes.warehouse_id.value === "__none__" ? null : changes.warehouse_id.value;
      }

      if (changes.product.active) {
        payload.product_id = changes.product.productId || null;
        payload.product_name = changes.product.productName;
      }

      if (changes.observacoes.active && changes.observacoes.mode === "replace") {
        payload.observacoes = changes.observacoes.value || null;
      }

      // Se for append, precisamos tratar individualmente ou via RPC. 
      // Para simplificar esta primeira versão, vamos focar no replace ou campos simples.
      // Caso seja append, o ideal seria um RPC.
      
      const BATCH_SIZE = 100;
      for (let i = 0; i < selectedIds.length; i += BATCH_SIZE) {
        const chunk = selectedIds.slice(i, i + BATCH_SIZE);
        const { error } = await supabase
          .from("standalone_serials")
          .update(payload)
          .in("id", chunk);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: "Edição em lote concluída", description: `${selectedIds.length} registros atualizados.` });
      qc.invalidateQueries({ queryKey: ["standalone-serials", companyId] });
      onSuccess();
      onOpenChange(false);
    },
    onError: (e: any) => toast({ title: "Erro na edição em lote", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-2xl", isDark && "bg-[#0b1730] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle>Editar {selectedIds.length} SN(s) em Lote</DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4 max-h-[70vh] overflow-y-auto px-1">
          {/* Status Section */}
          <div className="space-y-3 p-3 rounded-lg border border-white/5 bg-white/5">
            <div className="flex items-center justify-between">
              <Label className="font-semibold flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-500" /> Alterar Status
              </Label>
              <Switch 
                checked={changes.status.active} 
                onCheckedChange={(v) => setChanges(c => ({ ...c, status: { ...c.status, active: v } }))} 
              />
            </div>
            {changes.status.active && (
              <div className="space-y-4 pt-2 border-t border-white/5">
                <RadioGroup
                  value={changes.status.value}
                  onValueChange={(v) => setChanges(c => ({ ...c, status: { ...c.status, value: v as SnStatus } }))}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      className={cn(
                        "flex items-start gap-2 p-3 border rounded-md cursor-pointer transition",
                        changes.status.value === opt.value
                          ? "border-primary bg-primary/5"
                          : "border-white/10 hover:border-white/20"
                      )}
                    >
                      <RadioGroupItem value={opt.value} className="mt-1" />
                      <div className="flex-1">
                        <div className="flex items-center gap-1.5">
                          <opt.icon className={cn("h-4 w-4", opt.color)} />
                          <span className="text-sm font-medium">{opt.label}</span>
                        </div>
                      </div>
                    </label>
                  ))}
                </RadioGroup>
                
                {changes.status.value !== "disponivel" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs">Motivo da alteração</Label>
                      <Switch 
                        checked={changes.motivo.active} 
                        onCheckedChange={(v) => setChanges(c => ({ ...c, motivo: { ...c.motivo, active: v } }))} 
                      />
                    </div>
                    {changes.motivo.active && (
                      <Input 
                        value={changes.motivo.value}
                        onChange={(e) => setChanges(c => ({ ...c, motivo: { ...c.motivo, value: e.target.value } }))}
                        placeholder="Descreva o motivo..."
                        className="bg-black/20 border-white/10"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unit & Warehouse Section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-3 p-3 rounded-lg border border-white/5 bg-white/5">
              <div className="flex items-center justify-between">
                <Label className="font-semibold flex items-center gap-2">
                  <Warehouse className="h-4 w-4 text-blue-500" /> Unidade
                </Label>
                <Switch 
                  checked={changes.source_branch_id.active} 
                  onCheckedChange={(v) => setChanges(c => ({ ...c, source_branch_id: { ...c.source_branch_id, active: v } }))} 
                />
              </div>
              {changes.source_branch_id.active && (
                <Select
                  value={changes.source_branch_id.value}
                  onValueChange={(v) => setChanges(c => ({ ...c, source_branch_id: { ...c.source_branch_id, value: v } }))}
                >
                  <SelectTrigger className="bg-black/20 border-white/10">
                    <SelectValue placeholder="Selecione a unidade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__matriz__">Matriz</SelectItem>
                    {branches.map((b: any) => (
                      <SelectItem key={b.id} value={b.id}>{b.nome_fantasia || b.razao_social}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-3 p-3 rounded-lg border border-white/5 bg-white/5">
              <div className="flex items-center justify-between">
                <Label className="font-semibold flex items-center gap-2">
                  <Warehouse className="h-4 w-4 text-purple-500" /> Armazém
                </Label>
                <Switch 
                  checked={changes.warehouse_id.active} 
                  onCheckedChange={(v) => setChanges(c => ({ ...c, warehouse_id: { ...c.warehouse_id, active: v } }))} 
                />
              </div>
              {changes.warehouse_id.active && (
                <Select
                  value={changes.warehouse_id.value}
                  onValueChange={(v) => setChanges(c => ({ ...c, warehouse_id: { ...c.warehouse_id, value: v } }))}
                >
                  <SelectTrigger className="bg-black/20 border-white/10">
                    <SelectValue placeholder="Selecione o armazém" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Nenhum</SelectItem>
                    {warehouses.map((w: any) => (
                      <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* Product Section */}
          <div className="space-y-3 p-3 rounded-lg border border-white/5 bg-white/5">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Modelo/Produto</Label>
              <Switch 
                checked={changes.product.active} 
                onCheckedChange={(v) => setChanges(c => ({ ...c, product: { ...c.product, active: v } }))} 
              />
            </div>
            {changes.product.active && (
              <div className="space-y-3 pt-2 border-t border-white/5">
                <div className="space-y-1.5">
                  <Label className="text-xs">Vincular a um Modelo</Label>
                  <ModelSelector
                    companyId={companyId}
                    value={changes.product.productId}
                    onChange={(id, name) => setChanges(c => ({ ...c, product: { ...c.product, productId: id, productName: name || c.product.productName } }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Nome do Produto (Identificação)</Label>
                  <Input 
                    value={changes.product.productName}
                    onChange={(e) => setChanges(c => ({ ...c, product: { ...c.product, productName: e.target.value } }))}
                    placeholder="Nome do produto..."
                    className="bg-black/20 border-white/10"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Observations Section */}
          <div className="space-y-3 p-3 rounded-lg border border-white/5 bg-white/5">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">Observações</Label>
              <Switch 
                checked={changes.observacoes.active} 
                onCheckedChange={(v) => setChanges(c => ({ ...c, observacoes: { ...c.observacoes, active: v } }))} 
              />
            </div>
            {changes.observacoes.active && (
              <div className="space-y-3 pt-2 border-t border-white/5">
                <Textarea 
                  value={changes.observacoes.value}
                  onChange={(e) => setChanges(c => ({ ...c, observacoes: { ...c.observacoes, value: e.target.value } }))}
                  placeholder="Novas observações..."
                  className="bg-black/20 border-white/10 min-h-[80px]"
                />
                <p className="text-[10px] text-slate-400 italic">
                  * A alteração em lote de observações irá substituir o texto atual.
                </p>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button 
            onClick={() => editBulk.mutate()} 
            disabled={editBulk.isPending || !Object.values(changes).some(v => v.active)}
            className="bg-primary hover:bg-primary/90 text-white"
          >
            {editBulk.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Aplicar Alterações em {selectedIds.length} Itens
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
