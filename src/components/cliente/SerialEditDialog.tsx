import { useEffect, useState, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, AlertTriangle, Briefcase, ImagePlus, X, Loader2, Warehouse, Ban } from "lucide-react";

type SerialStatus = "disponivel" | "avariado" | "uso_interno" | "indisponivel";

interface Props {
  open: boolean;
  onClose: () => void;
  serial: { id: string; serial_number: string; status: string; warehouse_id?: string | null } | null;
  productId: string;
  companyId: string;
}

const STATUS_OPTIONS: { value: SerialStatus; label: string; description: string; icon: any; color: string }[] = [
  { value: "disponivel", label: "Disponível", description: "Pronto para venda/uso", icon: Check, color: "text-emerald-500" },
  { value: "avariado", label: "Avaria", description: "Produto com defeito", icon: AlertTriangle, color: "text-orange-500" },
  { value: "uso_interno", label: "Para uso interno", description: "Separado para uso interno", icon: Briefcase, color: "text-blue-500" },
  { value: "indisponivel", label: "Indisponível", description: "Bloqueado para venda e uso", icon: Ban, color: "text-muted-foreground" },
];

export default function SerialEditDialog({ open, onClose, serial, productId, companyId }: Props) {
  const { user } = useAuth();
  const { theme, isDark } = useClientThemeClasses();
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const initialStatus: SerialStatus =
    serial?.status === "avariado" || serial?.status === "uso_interno" || serial?.status === "indisponivel"
      ? (serial.status as SerialStatus)
      : "disponivel";

  const [status, setStatus] = useState<SerialStatus>(initialStatus);
  const [warehouseId, setWarehouseId] = useState<string>(serial?.warehouse_id ?? "");
  const [motivo, setMotivo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  // Load warehouses of this company
  const { data: warehouses = [] } = useQuery({
    queryKey: ["serial-warehouses", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("warehouses")
        .select("id, nome, ativo")
        .eq("company_id", companyId)
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  // Load existing damage record
  const { data: damage } = useQuery({
    queryKey: ["serial-damage", serial?.id],
    queryFn: async () => {
      if (!serial?.id) return null;
      const { data } = await (supabase.from("product_damages" as any)
        .select("*").eq("serial_number_id", serial.id).maybeSingle() as any);
      return data;
    },
    enabled: !!serial?.id && open,
  });

  // Load existing internal-use record
  const { data: internalUse } = useQuery({
    queryKey: ["serial-internal-use", serial?.id],
    queryFn: async () => {
      if (!serial?.id) return null;
      const { data } = await (supabase.from("product_internal_uses" as any)
        .select("*").eq("serial_number_id", serial.id).maybeSingle() as any);
      return data;
    },
    enabled: !!serial?.id && open,
  });

  useEffect(() => {
    if (!open || !serial) return;
    setStatus(initialStatus);
    setWarehouseId(serial.warehouse_id ?? "");
    if (serial.status === "avariado" && damage) {
      setMotivo(damage.motivo || "");
      setDescricao(damage.descricao || "");
      setObservacoes(damage.observacoes || "");
      setFotos(damage.fotos || []);
    } else if (serial.status === "uso_interno" && internalUse) {
      setMotivo(internalUse.motivo || "");
      setDescricao(internalUse.descricao || "");
      setObservacoes(internalUse.observacoes || "");
      setFotos(internalUse.fotos || []);
    } else {
      setMotivo("");
      setDescricao("");
      setObservacoes("");
      setFotos([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, serial?.id, damage?.id, internalUse?.id]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !companyId) return;
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const path = `${companyId}/${productId}/${serial?.id}/${Date.now()}-${file.name}`;
        const { error } = await supabase.storage.from("damage-photos").upload(path, file);
        if (error) throw error;
        const { data: urlData } = supabase.storage.from("damage-photos").getPublicUrl(path);
        urls.push(urlData.publicUrl);
      }
      setFotos((prev) => [...prev, ...urls]);
    } catch (err: any) {
      toast({ title: "Erro no upload", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!serial) throw new Error("SN não selecionado");
      if (status !== "disponivel" && !motivo.trim()) throw new Error("Informe o motivo");

      // Update SN status
      const { error: snErr } = await supabase
        .from("product_serial_numbers")
        .update({ status, warehouse_id: warehouseId || null, updated_at: new Date().toISOString() } as any)
        .eq("id", serial.id);
      if (snErr) throw snErr;

      // Adjust product stock_quantity when the serial moves in/out of stock
      const countsAsStock = (s: string) => s === "disponivel" || s === "em_kit";
      const oldCounts = countsAsStock(serial.status);
      const newCounts = countsAsStock(status);
      if (oldCounts !== newCounts) {
        const delta = newCounts ? 1 : -1;
        const { data: prodData } = await supabase
          .from("products")
          .select("stock_quantity")
          .eq("id", productId)
          .single();
        const currentStock = Number(prodData?.stock_quantity || 0);
        const { error: prodErr } = await supabase
          .from("products")
          .update({ stock_quantity: Math.max(0, currentStock + delta) })
          .eq("id", productId);
        if (prodErr) throw prodErr;
      }

      // Clean previous records for this SN to keep one source of truth
      await (supabase.from("product_damages" as any).delete().eq("serial_number_id", serial.id) as any);
      await (supabase.from("product_internal_uses" as any).delete().eq("serial_number_id", serial.id) as any);

      if (status === "avariado") {
        const { error } = await (supabase.from("product_damages" as any).insert({
          company_id: companyId,
          product_id: productId,
          serial_number_id: serial.id,
          motivo: motivo.trim(),
          descricao: descricao.trim() || null,
          observacoes: observacoes.trim() || null,
          fotos,
          quantidade: 1,
          status: "pendente",
          created_by: user?.id || null,
        }) as any);
        if (error) throw error;
      } else if (status === "uso_interno") {
        const { error } = await (supabase.from("product_internal_uses" as any).insert({
          company_id: companyId,
          product_id: productId,
          serial_number_id: serial.id,
          motivo: motivo.trim(),
          descricao: descricao.trim() || null,
          observacoes: observacoes.trim() || null,
          fotos,
          quantidade: 1,
          status: "em_uso",
          created_by: user?.id || null,
        }) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast({ title: "SN atualizado" });
      qc.invalidateQueries({ queryKey: ["product-serials-edit"] });
      qc.invalidateQueries({ queryKey: ["product-damages"] });
      qc.invalidateQueries({ queryKey: ["product-internal-uses"] });
      qc.invalidateQueries({ queryKey: ["warehouse-damages"] });
      qc.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      onClose();
    },
    onError: (e: any) => toast({ title: "Erro ao salvar", description: e.message, variant: "destructive" }),
  });

  if (!serial) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("max-w-2xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#0b1730] border-white/10 text-white")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Editar SN <span className="font-mono text-sm opacity-70">{serial.serial_number}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label className="text-xs uppercase tracking-wide opacity-70">Status</Label>
            <RadioGroup value={status} onValueChange={(v) => setStatus(v as SerialStatus)} className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
              {STATUS_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  htmlFor={`s-${opt.value}`}
                  className={cn(
                    "flex items-start gap-2 p-3 border rounded-md cursor-pointer transition",
                    status === opt.value
                      ? (isDark ? "border-white/40 bg-white/5" : "border-primary bg-primary/5")
                      : (isDark ? "border-white/10 hover:border-white/20" : "border-border hover:border-foreground/30")
                  )}
                >
                  <RadioGroupItem id={`s-${opt.value}`} value={opt.value} className="mt-1" />
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5">
                      <opt.icon className={cn("h-4 w-4", opt.color)} />
                      <span className="text-sm font-medium">{opt.label}</span>
                    </div>
                    <p className="text-[11px] opacity-60 mt-0.5">{opt.description}</p>
                  </div>
                </label>
              ))}
            </RadioGroup>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wide opacity-70 flex items-center gap-1.5">
              <Warehouse className="h-3.5 w-3.5" /> Armazém
            </Label>
            <Select
              value={warehouseId || "__none__"}
              onValueChange={(v) => setWarehouseId(v === "__none__" ? "" : v)}
            >
              <SelectTrigger className={cn(isDark && "bg-[#111111] border-white/10 text-white")}>
                <SelectValue placeholder="Selecione um armazém" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Não vinculado</SelectItem>
                {warehouses.map((w: any) => (
                  <SelectItem key={w.id} value={w.id}>{w.nome}</SelectItem>
                ))}
                {warehouses.length === 0 && (
                  <div className="px-2 py-1.5 text-xs opacity-60">Nenhum armazém cadastrado</div>
                )}
              </SelectContent>
            </Select>
            <p className="text-[11px] opacity-60">Indica em qual armazém este SN está fisicamente localizado.</p>
          </div>


          {status !== "disponivel" && (
            <>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {status === "avariado" ? "Motivo da avaria *" : status === "indisponivel" ? "Motivo da indisponibilidade *" : "Motivo do uso interno *"}
                </Label>
                <Input
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder={status === "avariado" ? "Ex: tela quebrada" : status === "indisponivel" ? "Ex: aguardando conferência" : "Ex: uso da equipe de demonstração"}
                  className={cn(isDark && "bg-[#111111] border-white/10 text-white")}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  {status === "avariado" ? "Partes avariadas" : "O que é este produto"}
                </Label>
                <Textarea
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder={status === "avariado" ? "Ex: tela, carcaça lateral..." : "Ex: notebook usado pelo time comercial"}
                  rows={2}
                  className={cn(isDark && "bg-[#111111] border-white/10 text-white")}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Observações adicionais</Label>
                <Textarea
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  rows={2}
                  className={cn(isDark && "bg-[#111111] border-white/10 text-white")}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Fotos</Label>
                  <span className="text-[10px] opacity-60">{fotos.length} foto(s)</span>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className={cn("w-full", isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}
                >
                  {uploading ? <Loader2 className="h-3 w-3 mr-2 animate-spin" /> : <ImagePlus className="h-3 w-3 mr-2" />}
                  {uploading ? "Enviando..." : "Adicionar fotos"}
                </Button>
                {fotos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {fotos.map((url, i) => (
                      <div key={i} className="relative group">
                        <img src={url} alt={`foto ${i + 1}`} className="h-16 w-16 object-cover rounded border border-white/10" />
                        <button
                          type="button"
                          onClick={() => setFotos((prev) => prev.filter((_, idx) => idx !== i))}
                          className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full h-4 w-4 flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} className={cn(isDark && "bg-white/5 border-white/15 text-white hover:bg-white/10")}>
            Cancelar
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || uploading}>
            {save.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
