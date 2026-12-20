import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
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
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { useDecimoColaboradores } from "@/hooks/useDecimoTerceiro";
import {
  moneyToInput,
  parseMoneyInput,
  type DecimoColaboradorRow,
  type DecimoModalidade,
} from "@/lib/decimo-terceiro";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  ano: number;
  modalidade: DecimoModalidade;
}

interface EmployeeLite {
  id: string;
  nome: string;
}

type Draft = Record<string, { p1: string; p2: string; integral: string; situacao: "pendente" | "pago" }>;

/**
 * Controle por colaborador do 13º salário: valores da 1ª/2ª parcela ou integral
 * e situação do pagamento. Os valores são informados pelo escritório (folha),
 * não são calculados pelo sistema.
 */
export function DecimoColaboradoresDialog({ open, onOpenChange, companyId, ano, modalidade }: Props) {
  const { rows, save } = useDecimoColaboradores(companyId, ano);
  const [draft, setDraft] = useState<Draft>({});

  const { data: employees = [] } = useQuery({
    queryKey: ["decimo-employees", companyId],
    enabled: open && !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return (data || []) as EmployeeLite[];
    },
  });

  const rowsByEmployee = useMemo(() => {
    const map = new Map<string, DecimoColaboradorRow>();
    rows.forEach((r) => map.set(r.employee_id, r));
    return map;
  }, [rows]);

  useEffect(() => {
    if (!open) return;
    const next: Draft = {};
    employees.forEach((emp) => {
      const r = rowsByEmployee.get(emp.id);
      next[emp.id] = {
        p1: moneyToInput(r?.valor_primeira_parcela),
        p2: moneyToInput(r?.valor_segunda_parcela),
        integral: moneyToInput(r?.valor_integral),
        situacao: (r?.situacao_pagamento as "pendente" | "pago") || "pendente",
      };
    });
    setDraft(next);
  }, [open, employees, rowsByEmployee]);

  const update = (id: string, field: "p1" | "p2" | "integral" | "situacao", value: string) => {
    setDraft((prev) => {
      const base = prev[id] || { p1: "", p2: "", integral: "", situacao: "pendente" as const };
      const next = { ...base, [field]: value } as Draft[string];
      return { ...prev, [id]: next };
    });
  };

  const handleSave = async () => {
    try {
      for (const emp of employees) {
        const d = draft[emp.id];
        if (!d) continue;
        const payload: Omit<DecimoColaboradorRow, "id"> = {
          company_id: companyId,
          ano,
          employee_id: emp.id,
          valor_primeira_parcela: modalidade === "duas_parcelas" ? parseMoneyInput(d.p1) : null,
          valor_segunda_parcela: modalidade === "duas_parcelas" ? parseMoneyInput(d.p2) : null,
          valor_integral: modalidade === "integral" ? parseMoneyInput(d.integral) : null,
          situacao_pagamento: d.situacao,
        };
        await save.mutateAsync(payload);
      }
      toast.success("Valores do 13º salvos");
      onOpenChange(false);
    } catch {
      /* erro já exibido pelo hook */
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>13º salário — valores por colaborador ({ano})</DialogTitle>
          <DialogDescription>
            Informe os valores da folha do 13º. O sistema não calcula os valores; apenas registra o que o escritório informar.
          </DialogDescription>
        </DialogHeader>

        {employees.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Nenhum colaborador ativo nesta empresa.</p>
        ) : (
          <div className="rounded-lg border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Colaborador</TableHead>
                  {modalidade === "duas_parcelas" ? (
                    <>
                      <TableHead className="w-[130px]">1ª parcela (R$)</TableHead>
                      <TableHead className="w-[130px]">2ª parcela (R$)</TableHead>
                    </>
                  ) : (
                    <TableHead className="w-[140px]">Valor integral (R$)</TableHead>
                  )}
                  <TableHead className="w-[140px]">Pagamento</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((emp) => {
                  const d = draft[emp.id] || { p1: "", p2: "", integral: "", situacao: "pendente" };
                  return (
                    <TableRow key={emp.id}>
                      <TableCell className="font-medium">{emp.nome}</TableCell>
                      {modalidade === "duas_parcelas" ? (
                        <>
                          <TableCell>
                            <Input inputMode="decimal" placeholder="0,00" value={d.p1} onChange={(e) => update(emp.id, "p1", e.target.value)} />
                          </TableCell>
                          <TableCell>
                            <Input inputMode="decimal" placeholder="0,00" value={d.p2} onChange={(e) => update(emp.id, "p2", e.target.value)} />
                          </TableCell>
                        </>
                      ) : (
                        <TableCell>
                          <Input inputMode="decimal" placeholder="0,00" value={d.integral} onChange={(e) => update(emp.id, "integral", e.target.value)} />
                        </TableCell>
                      )}
                      <TableCell>
                        <Select value={d.situacao} onValueChange={(v) => update(emp.id, "situacao", v)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pendente">Pendente</SelectItem>
                            <SelectItem value="pago">Pago</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          <Badge variant="outline" className="mr-auto text-xs">
            {employees.length} colaborador{employees.length !== 1 ? "es" : ""}
          </Badge>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={save.isPending || employees.length === 0}>
            {save.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar valores
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
