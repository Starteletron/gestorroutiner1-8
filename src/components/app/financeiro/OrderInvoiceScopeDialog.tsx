import React, { useMemo, useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  IssuerCompany,
  OrderInvoiceAllocation,
  OrderInvoiceScope,
} from "@/hooks/useOrderInvoiceScope";

export interface ScopeCandidateItem {
  id: string;
  nome: string;
  quantidade: number;
  total: number;
  source_company_id?: string | null;
  source_company_name?: string | null;
}

const money = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Seleção de empresa emitente e dos itens que entram na nota.
 * Permite faturar em partes quando o pedido mistura matriz e filial.
 */
export default function OrderInvoiceScopeDialog({
  open,
  onOpenChange,
  items,
  allocations,
  companies,
  defaultIssuerId,
  onConfirm,
  confirmLabel = "Continuar",
  itemIssues = {},
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  items: ScopeCandidateItem[];
  allocations: OrderInvoiceAllocation[];
  companies: IssuerCompany[];
  defaultIssuerId: string;
  onConfirm: (scope: OrderInvoiceScope) => void;
  confirmLabel?: string;
  /** Pendências de cadastro fiscal por item (ex.: { itemId: ["NCM"] }). */
  itemIssues?: Record<string, string[]>;
}) {

  const invoicedByItem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of allocations) {
      map[a.item_id] = (map[a.item_id] || 0) + Number(a.quantity || 0);
    }
    return map;
  }, [allocations]);

  const rows = useMemo(
    () =>
      items.map((it) => {
        const total = Number(it.quantidade || 0);
        const invoiced = Number(invoicedByItem[it.id] || 0);
        const pending = Math.max(0, total - invoiced);
        const unit = total > 0 ? Number(it.total || 0) / total : 0;
        return { ...it, total_qty: total, invoiced, pending, unit };
      }),
    [items, invoicedByItem],
  );

  const [issuerId, setIssuerId] = useState(defaultIssuerId);
  const [selected, setSelected] = useState<Record<string, number>>({});

  /** Marca somente os itens pendentes da emitente; sem origem, mantém o fluxo legado. */
  const selectionForIssuer = (id: string) => {
    const init: Record<string, number> = {};
    const hasOrigins = rows.some((r) => r.pending > 0 && Boolean(r.source_company_id));
    for (const r of rows) {
      if (r.pending <= 0) continue;
      if (hasOrigins && r.source_company_id !== id) continue;
      init[r.id] = r.pending;
    }
    return init;
  };

  useEffect(() => {
    if (!open) return;
    setIssuerId(defaultIssuerId);
    setSelected(selectionForIssuer(defaultIssuerId));
  }, [open, defaultIssuerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeIssuer = (id: string) => {
    setIssuerId(id);
    setSelected(selectionForIssuer(id));
  };

  const filterByIssuer = () => setSelected(selectionForIssuer(issuerId));


  const selectedTotal = rows.reduce((s, r) => {
    const q = selected[r.id] ?? 0;
    return s + q * r.unit;
  }, 0);
  const selectedCount = rows.filter((r) => (selected[r.id] ?? 0) > 0).length;
  const hasOriginCompanies = rows.some((r) => !!r.source_company_id);

  const confirm = () => {
    const issuer = companies.find((c) => c.id === issuerId);
    onConfirm({
      issuerCompanyId: issuerId,
      issuerCompanyName: issuer?.nome || "",
      items: rows
        .filter((r) => (selected[r.id] ?? 0) > 0)
        .map((r) => ({
          item_id: r.id,
          quantity: Number(selected[r.id]),
          amount: Number((Number(selected[r.id]) * r.unit).toFixed(2)),
        })),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>O que entra nesta nota?</DialogTitle>
          <DialogDescription>
            Escolha a empresa que vai emitir e os itens que serão faturados agora. O que
            ficar de fora continua no pedido, aguardando outra nota.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-2">
            <Label>Empresa emitente</Label>
            <div className="flex gap-2">
              <Select value={issuerId} onValueChange={changeIssuer}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a empresa" />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome} {c.is_matriz ? "(Matriz)" : "(Filial)"}
                      {c.cnpj ? ` · ${c.cnpj}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {hasOriginCompanies && (
                <Button type="button" variant="outline" onClick={filterByIssuer}>
                  Marcar só os itens desta empresa
                </Button>
              )}
            </div>
          </div>

          <div className="border rounded-md divide-y max-h-[45vh] overflow-y-auto">
            {rows.map((r) => {
              const checked = (selected[r.id] ?? 0) > 0;
              const belongsToAnotherIssuer = Boolean(r.source_company_id) && r.source_company_id !== issuerId;
              const disabled = r.pending <= 0 || belongsToAnotherIssuer;
              return (
                <div
                  key={r.id}
                  className="flex items-center gap-3 p-3 text-sm"
                >
                  <Checkbox
                    checked={checked}
                    disabled={disabled}
                    onCheckedChange={(v) =>
                      setSelected((s) => {
                        const next = { ...s };
                        if (v) next[r.id] = r.pending;
                        else delete next[r.id];
                        return next;
                      })
                    }
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{r.nome}</div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                      <span>Pedido: {r.total_qty}</span>
                      <span>Já faturado: {r.invoiced}</span>
                      <span>Falta: {r.pending}</span>
                      {r.source_company_name && (
                        <Badge variant="outline" className="text-[10px]">
                          {r.source_company_name}
                        </Badge>
                      )}
                      {(itemIssues[r.id]?.length ?? 0) > 0 && (
                        <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-500/40">
                          Cadastro incompleto: {itemIssues[r.id].join(", ")}
                        </Badge>
                      )}
                      {disabled && (
                        <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-500/40">
                          {r.pending <= 0 ? "Faturado" : "Outra empresa"}
                        </Badge>
                      )}

                    </div>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    max={r.pending}
                    step="any"
                    className="w-24"
                    disabled={disabled || !checked}
                    value={selected[r.id] ?? 0}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(r.pending, Number(e.target.value) || 0));
                      setSelected((s) => ({ ...s, [r.id]: v }));
                    }}
                  />
                  <div className="w-28 text-right tabular-nums">
                    {money((selected[r.id] ?? 0) * r.unit)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              {selectedCount} item(ns) selecionado(s)
            </span>
            <span className="font-semibold">Total desta nota: {money(selectedTotal)}</span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={confirm} disabled={selectedCount === 0 || !issuerId}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
