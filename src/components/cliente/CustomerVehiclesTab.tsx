import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Car, Plus, Trash2, Pencil, X, Check } from "lucide-react";
import { normalizePlaca, formatPlaca } from "@/hooks/useLavaJato";

export const TIPOS_VEICULO = ["carro", "moto", "caminhonete", "van", "caminhão"];

export interface VehicleDraft {
  id?: string;
  placa: string;
  marca: string;
  modelo: string;
  cor: string;
  ano: string;
  tipo: string;
}

const emptyDraft = (): VehicleDraft => ({ placa: "", marca: "", modelo: "", cor: "", ano: "", tipo: "carro" });

export const isPlacaValida = (p: string) => {
  const n = normalizePlaca(p);
  return /^[A-Z]{3}[0-9]{4}$/.test(n) || /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(n);
};

interface Props {
  companyId?: string;
  /** Cliente já existente — CRUD direto no banco. */
  customerId?: string | null;
  /** Cliente novo — lista mantida em memória até o salvamento. */
  pendingVehicles?: VehicleDraft[];
  onPendingChange?: (list: VehicleDraft[]) => void;
}

export default function CustomerVehiclesTab({ companyId, customerId, pendingVehicles = [], onPendingChange }: Props) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<VehicleDraft>(emptyDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: saved = [] } = useQuery({
    queryKey: ["customer-vehicles", companyId, customerId],
    enabled: !!companyId && !!customerId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("lavajato_vehicles")
        .select("*")
        .eq("company_id", companyId)
        .eq("customer_id", customerId)
        .order("placa");
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const list: VehicleDraft[] = customerId
    ? saved.map((v) => ({
        id: v.id,
        placa: v.placa,
        marca: v.marca || "",
        modelo: v.modelo || "",
        cor: v.cor || "",
        ano: v.ano ? String(v.ano) : "",
        tipo: v.tipo || "carro",
      }))
    : pendingVehicles;

  const reset = () => {
    setDraft(emptyDraft());
    setEditingId(null);
  };

  const handleSave = async () => {
    const placa = normalizePlaca(draft.placa);
    if (!isPlacaValida(placa)) return toast.error("Placa inválida. Use o formato ABC1234 ou ABC1D23.");

    const duplicadaLocal = list.some(
      (v) => normalizePlaca(v.placa) === placa && (editingId ? v.id !== editingId : true),
    );
    if (duplicadaLocal) return toast.error("Este carro já está na lista.");

    if (!customerId) {
      const next = editingId
        ? pendingVehicles.map((v) => (v.id === editingId ? { ...draft, id: editingId, placa: formatPlaca(placa) } : v))
        : [...pendingVehicles, { ...draft, id: `tmp-${Date.now()}`, placa: formatPlaca(placa) }];
      onPendingChange?.(next);
      reset();
      return;
    }

    setSaving(true);
    try {
      const { data: existing, error: checkError } = await (supabase as any)
        .from("lavajato_vehicles")
        .select("id, customer_id")
        .eq("company_id", companyId)
        .ilike("placa", formatPlaca(placa));
      if (checkError) throw checkError;
      const conflito = (existing || []).find((v: any) => v.id !== editingId);
      if (conflito) throw new Error("Já existe um veículo com esta placa nesta empresa.");

      const payload = {
        company_id: companyId,
        customer_id: customerId,
        placa: formatPlaca(placa),
        marca: draft.marca.trim() || null,
        modelo: draft.modelo.trim() || null,
        cor: draft.cor.trim() || null,
        ano: draft.ano ? Number(draft.ano) : null,
        tipo: draft.tipo || "carro",
      };

      if (editingId) {
        const { error } = await (supabase as any).from("lavajato_vehicles").update(payload).eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from("lavajato_vehicles").insert(payload);
        if (error) throw error;
      }
      qc.invalidateQueries({ queryKey: ["customer-vehicles", companyId, customerId] });
      qc.invalidateQueries({ queryKey: ["lavajato-vehicles", companyId] });
      toast.success(editingId ? "Carro atualizado!" : "Carro adicionado!");
      reset();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar carro");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (v: VehicleDraft) => {
    if (!customerId) {
      onPendingChange?.(pendingVehicles.filter((x) => x.id !== v.id));
      return;
    }
    const { error } = await (supabase as any).from("lavajato_vehicles").delete().eq("id", v.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["customer-vehicles", companyId, customerId] });
    qc.invalidateQueries({ queryKey: ["lavajato-vehicles", companyId] });
    toast.success("Carro removido");
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <p className="text-sm font-semibold flex items-center gap-2">
          <Car className="h-4 w-4 text-primary" /> {editingId ? "Editar carro" : "Adicionar carro"}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Placa *</Label>
            <Input
              value={draft.placa}
              onChange={(e) => setDraft({ ...draft, placa: e.target.value.toUpperCase() })}
              placeholder="ABC1D23"
              className="font-mono tracking-widest"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Marca</Label>
            <Input value={draft.marca} onChange={(e) => setDraft({ ...draft, marca: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Modelo</Label>
            <Input value={draft.modelo} onChange={(e) => setDraft({ ...draft, modelo: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Cor</Label>
            <Input value={draft.cor} onChange={(e) => setDraft({ ...draft, cor: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Ano</Label>
            <Input
              value={draft.ano}
              onChange={(e) => setDraft({ ...draft, ano: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              inputMode="numeric"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={draft.tipo} onValueChange={(v) => setDraft({ ...draft, tipo: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TIPOS_VEICULO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" onClick={handleSave} disabled={saving}>
            {editingId ? <Check className="h-4 w-4 mr-1.5" /> : <Plus className="h-4 w-4 mr-1.5" />}
            {editingId ? "Salvar carro" : "Adicionar"}
          </Button>
          {editingId && (
            <Button type="button" variant="ghost" onClick={reset}>
              <X className="h-4 w-4 mr-1.5" /> Cancelar
            </Button>
          )}
        </div>
      </Card>

      <div className="space-y-2">
        {list.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-6">Nenhum carro cadastrado para este cliente.</p>
        )}
        {list.map((v) => (
          <Card key={v.id} className="p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono font-bold tracking-widest">{formatPlaca(v.placa)}</p>
              <p className="text-xs text-muted-foreground truncate">
                {[v.marca, v.modelo, v.cor, v.ano].filter(Boolean).join(" · ") || v.tipo}
              </p>
            </div>
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setDraft({ ...v, placa: formatPlaca(v.placa) });
                  setEditingId(v.id || null);
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(v)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {!customerId && list.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Os carros serão salvos junto com o cadastro do cliente.
        </p>
      )}
    </div>
  );
}
