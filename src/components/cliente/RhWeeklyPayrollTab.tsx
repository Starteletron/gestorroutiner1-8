import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useRhWeeklyPayrollData } from "@/hooks/useRhWeeklyPayroll";
import {
  buildWeeklyPayroll,
  formatBRL,
  shiftWeek,
  summarizePayroll,
  weekLabel,
  weekRange,
  type RhPayrollRow,
} from "@/lib/rh-payroll";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Loader2,
  CheckCircle2,
  Wallet,
  Droplets,
  ShoppingBag,
  Search,
  Users,
  Banknote,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface RhWeeklyPayrollTabProps {
  companyId: string;
}

const PAYMENT_METHODS = [
  { value: "pix", label: "PIX" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "transferencia", label: "Transferência" },
  { value: "cartao", label: "Cartão" },
  { value: "outro", label: "Outro" },
];

const TYPE_LABEL: Record<string, string> = {
  lavador: "Lavador",
  vendedor: "Vendedor",
  outro: "Outro",
};

export function RhWeeklyPayrollTab({ companyId }: RhWeeklyPayrollTabProps) {
  const { isDark, theme } = useClientThemeClasses();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [anchor, setAnchor] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"todos" | "lavador" | "vendedor">("todos");
  const [statusFilter, setStatusFilter] = useState<"todos" | "pendente" | "pago">("todos");
  const [payingRow, setPayingRow] = useState<RhPayrollRow | null>(null);
  const [payMethod, setPayMethod] = useState("pix");
  const [payNotes, setPayNotes] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkMethod, setBulkMethod] = useState("pix");

  const { start, end, startKey, endKey } = useMemo(() => weekRange(anchor), [anchor]);
  const { employees, salespeople, sales, lavaOrders, payments, isLoading } = useRhWeeklyPayrollData(
    companyId,
    startKey,
    endKey
  );

  const rows = useMemo(
    () => buildWeeklyPayroll({ employees, salespeople, sales, lavaOrders, payments }),
    [employees, salespeople, sales, lavaOrders, payments]
  );

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (typeFilter !== "todos" && r.type !== typeFilter) return false;
        if (statusFilter !== "todos" && r.status !== statusFilter) return false;
        if (search && !r.name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      }),
    [rows, typeFilter, statusFilter, search]
  );

  const summary = useMemo(() => summarizePayroll(rows), [rows]);
  const pendingRows = useMemo(() => rows.filter((r) => r.status === "pendente" && r.total > 0), [rows]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["rh-weekly-payments", companyId, startKey] });

  const savePayment = useMutation({
    mutationFn: async (payload: {
      row: RhPayrollRow;
      status: "pendente" | "pago";
      method?: string | null;
      notes?: string | null;
      extra?: number;
      discount?: number;
      diariaDays?: number;
    }) => {
      const { row } = payload;
      const diariaDays = payload.diariaDays ?? row.diariaDays;
      const diariaAmount = Math.round(diariaDays * row.diariaValue * 100) / 100;
      const extra = payload.extra ?? row.extra;
      const discount = payload.discount ?? row.discount;
      const total = Math.round((row.commission + diariaAmount + extra - discount) * 100) / 100;
      const record = {
        company_id: companyId,
        employee_id: row.employeeId,
        beneficiary_key: row.key,
        beneficiary_name: row.name,
        beneficiary_type: row.type,
        week_start: startKey,
        week_end: endKey,
        commission_amount: row.commission,
        diaria_days: diariaDays,
        diaria_amount: diariaAmount,
        extra_amount: extra,
        discount_amount: discount,
        total_amount: total,
        status: payload.status,
        paid_at: payload.status === "pago" ? new Date().toISOString() : null,
        paid_by: payload.status === "pago" ? user?.id || null : null,
        payment_method: payload.status === "pago" ? payload.method || null : null,
        notes: payload.notes ?? row.notes ?? null,
        created_by: user?.id || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await (supabase as any)
        .from("rh_weekly_payments")
        .upsert(record, { onConflict: "company_id,beneficiary_key,week_start" });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["rh-weekly-payments"] });
    },
  });

  const handleConfirmPay = async () => {
    if (!payingRow) return;
    try {
      await savePayment.mutateAsync({
        row: payingRow,
        status: "pago",
        method: payMethod,
        notes: payNotes || null,
      });
      toast.success(`${payingRow.name} marcado como pago (${formatBRL(payingRow.total)}).`);
      setPayingRow(null);
      setPayNotes("");
    } catch (e: any) {
      toast.error("Erro ao registrar pagamento: " + (e?.message || "tente novamente"));
    }
  };

  const handleReopen = async (row: RhPayrollRow) => {
    try {
      await savePayment.mutateAsync({ row, status: "pendente" });
      toast.success(`Pagamento de ${row.name} reaberto.`);
    } catch (e: any) {
      toast.error("Erro ao reabrir: " + (e?.message || "tente novamente"));
    }
  };

  const handleBulkPay = async () => {
    try {
      for (const row of pendingRows) {
        await savePayment.mutateAsync({ row, status: "pago", method: bulkMethod });
      }
      toast.success(`${pendingRows.length} pagamento(s) registrado(s).`);
      setBulkOpen(false);
    } catch (e: any) {
      toast.error("Erro ao pagar em lote: " + (e?.message || "tente novamente"));
    }
  };

  const handleAdjust = async (row: RhPayrollRow, field: "extra" | "discount" | "diariaDays", value: number) => {
    try {
      await savePayment.mutateAsync({
        row,
        status: row.status,
        method: row.paymentMethod,
        notes: row.notes,
        extra: field === "extra" ? value : row.extra,
        discount: field === "discount" ? value : row.discount,
        diariaDays: field === "diariaDays" ? value : row.diariaDays,
      });
    } catch (e: any) {
      toast.error("Erro ao salvar ajuste: " + (e?.message || "tente novamente"));
    }
  };

  const kpiCards = [
    {
      label: "Total da semana",
      value: summary.total,
      icon: Wallet,
      color: isDark ? "text-blue-400" : "text-primary",
    },
    {
      label: "Comissões",
      value: summary.commission,
      icon: ShoppingBag,
      color: isDark ? "text-violet-400" : "text-violet-600",
    },
    {
      label: "Diárias",
      value: summary.diaria,
      icon: Droplets,
      color: isDark ? "text-sky-400" : "text-sky-600",
    },
    {
      label: "Pago",
      value: summary.paid,
      icon: CheckCircle2,
      color: isDark ? "text-emerald-400" : "text-emerald-600",
    },
    {
      label: "Pendente",
      value: summary.pending,
      icon: Clock,
      color: isDark ? "text-amber-400" : "text-amber-600",
    },
  ];

  return (
    <div className="space-y-4">
      {/* Navegação de semana */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setAnchor((d) => shiftWeek(d, -1))}
            aria-label="Semana anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div
            className={cn(
              "flex items-center gap-2 px-4 h-10 rounded-md border",
              isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-white"
            )}
          >
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <span className={cn("text-sm font-semibold whitespace-nowrap", isDark ? "text-white" : "text-slate-900")}>
              {weekLabel(start, end)}
            </span>
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setAnchor((d) => shiftWeek(d, 1))}
            aria-label="Próxima semana"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setAnchor(new Date())}>
            Semana atual
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar pessoa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={cn("pl-9 w-48", isDark && "bg-white/5 border-white/10 text-white")}
            />
          </div>
          <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
            <SelectTrigger className={cn("w-36", isDark && "bg-white/5 border-white/10 text-white")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="lavador">Lavadores</SelectItem>
              <SelectItem value="vendedor">Vendedores</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
            <SelectTrigger className={cn("w-36", isDark && "bg-white/5 border-white/10 text-white")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              <SelectItem value="pendente">Pendentes</SelectItem>
              <SelectItem value="pago">Pagos</SelectItem>
            </SelectContent>
          </Select>
          <Button
            onClick={() => setBulkOpen(true)}
            disabled={pendingRows.length === 0 || savePayment.isPending}
            className="gap-2"
          >
            <Banknote className="h-4 w-4" />
            Pagar pendentes ({pendingRows.length})
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {kpiCards.map((k) => (
          <Card key={k.label} className={cn(isDark ? "bg-white/[0.03] border-white/10" : "bg-white border-slate-200")}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-1">
                <span className={cn("text-[11px] uppercase tracking-wide", theme.textSecondary)}>{k.label}</span>
                <k.icon className={cn("h-4 w-4", k.color)} />
              </div>
              <p className={cn("text-lg font-bold", isDark ? "text-white" : "text-slate-900")}>
                {formatBRL(k.value)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabela */}
      <Card className={cn("overflow-hidden", isDark ? "bg-[#050505] border-white/10" : "bg-white border-slate-200")}>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Users className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm">Nenhuma comissão ou diária nesta semana</p>
              <p className="text-xs mt-1">Selecione outra semana ou confira se há vendas/lavagens concluídas.</p>
            </div>
          ) : (
            <Table>
              <TableHeader className={cn(isDark ? "bg-white/5" : "bg-muted/50")}>
                <TableRow className={cn(isDark && "border-white/10")}>
                  <TableHead className={cn("min-w-[200px]", isDark && "text-white/70")}>PESSOA</TableHead>
                  <TableHead className={cn("min-w-[130px] text-right", isDark && "text-white/70")}>COMISSÃO</TableHead>
                  <TableHead className={cn("min-w-[90px] text-center", isDark && "text-white/70")}>DIAS</TableHead>
                  <TableHead className={cn("min-w-[110px] text-right", isDark && "text-white/70")}>DIÁRIA</TableHead>
                  <TableHead className={cn("min-w-[100px] text-right", isDark && "text-white/70")}>EXTRA</TableHead>
                  <TableHead className={cn("min-w-[100px] text-right", isDark && "text-white/70")}>DESCONTO</TableHead>
                  <TableHead className={cn("min-w-[120px] text-right", isDark && "text-white/70")}>TOTAL</TableHead>
                  <TableHead className={cn("min-w-[110px] text-center", isDark && "text-white/70")}>STATUS</TableHead>
                  <TableHead className={cn("min-w-[130px] text-right", isDark && "text-white/70")}>AÇÃO</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.key} className={cn(isDark ? "hover:bg-white/5 border-white/10" : "hover:bg-muted/20")}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className={cn("font-medium text-sm", isDark ? "text-white" : "text-slate-900")}>
                          {row.name}
                        </span>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 h-4",
                              row.type === "lavador"
                                ? "border-sky-500/40 text-sky-500"
                                : "border-violet-500/40 text-violet-500"
                            )}
                          >
                            {TYPE_LABEL[row.type] || row.type}
                          </Badge>
                          <span className={cn("text-[10px]", theme.textMuted)}>{row.commissionDetail}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right text-sm font-medium">
                      {formatBRL(row.commission)}
                    </TableCell>
                    <TableCell className="text-center">
                      {row.autoDiaria ? (
                        <span className="text-sm font-medium">{row.diariaDays}</span>
                      ) : (
                        <Input
                          type="number"
                          min={0}
                          step={1}
                          defaultValue={row.diariaDays}
                          onBlur={(e) => {
                            const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (v !== row.diariaDays) handleAdjust(row, "diariaDays", v);
                          }}
                          className={cn("h-8 w-16 mx-auto text-center text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                          aria-label={`Dias de diária de ${row.name}`}
                        />
                      )}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {formatBRL(row.diariaAmount)}
                      {row.diariaValue > 0 && (
                        <div className={cn("text-[10px]", theme.textMuted)}>
                          {formatBRL(row.diariaValue)}/dia
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        defaultValue={row.extra}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== row.extra) handleAdjust(row, "extra", v);
                        }}
                        className={cn("h-8 w-20 ml-auto text-right text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                        aria-label={`Valor extra de ${row.name}`}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        defaultValue={row.discount}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          if (v !== row.discount) handleAdjust(row, "discount", v);
                        }}
                        className={cn("h-8 w-20 ml-auto text-right text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                        aria-label={`Desconto de ${row.name}`}
                      />
                    </TableCell>
                    <TableCell className={cn("text-right text-sm font-bold", isDark ? "text-blue-400" : "text-primary")}>
                      {formatBRL(row.total)}
                    </TableCell>
                    <TableCell className="text-center">
                      {row.status === "pago" ? (
                        <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30 gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Pago
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-500/40 text-amber-500 gap-1">
                          <Clock className="h-3 w-3" /> Pendente
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {row.status === "pago" ? (
                        <Button variant="ghost" size="sm" onClick={() => handleReopen(row)} disabled={savePayment.isPending}>
                          Reabrir
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayingRow(row);
                            setPayMethod("pix");
                            setPayNotes(row.notes || "");
                          }}
                          disabled={savePayment.isPending}
                        >
                          Pagar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Dialog pagamento individual */}
      <Dialog open={!!payingRow} onOpenChange={(o) => !o && setPayingRow(null)}>
        <DialogContent className={cn(isDark && "bg-[#0a0a0a] border-white/10")}>
          <DialogHeader>
            <DialogTitle>Registrar pagamento</DialogTitle>
          </DialogHeader>
          {payingRow && (
            <div className="space-y-4">
              <div className={cn("rounded-lg border p-3 space-y-1", isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50")}>
                <p className="font-semibold text-sm">{payingRow.name}</p>
                <p className={cn("text-xs", theme.textSecondary)}>
                  {weekLabel(start, end)} · {TYPE_LABEL[payingRow.type] || payingRow.type}
                </p>
                <div className="flex justify-between text-xs pt-1">
                  <span>Comissão</span>
                  <span>{formatBRL(payingRow.commission)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span>Diária ({payingRow.diariaDays} dia{payingRow.diariaDays !== 1 ? "s" : ""})</span>
                  <span>{formatBRL(payingRow.diariaAmount)}</span>
                </div>
                {payingRow.extra > 0 && (
                  <div className="flex justify-between text-xs">
                    <span>Extra</span>
                    <span>{formatBRL(payingRow.extra)}</span>
                  </div>
                )}
                {payingRow.discount > 0 && (
                  <div className="flex justify-between text-xs text-red-500">
                    <span>Desconto</span>
                    <span>-{formatBRL(payingRow.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1 border-t mt-1">
                  <span>Total a pagar</span>
                  <span>{formatBRL(payingRow.total)}</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Forma de pagamento</Label>
                <Select value={payMethod} onValueChange={setPayMethod}>
                  <SelectTrigger className={cn(isDark && "bg-white/5 border-white/10 text-white")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Observação (opcional)</Label>
                <Input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Ex: pago em dinheiro na sexta"
                  className={cn(isDark && "bg-white/5 border-white/10 text-white")}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayingRow(null)}>Cancelar</Button>
            <Button onClick={handleConfirmPay} disabled={savePayment.isPending} className="gap-2">
              {savePayment.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog pagamento em lote */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className={cn(isDark && "bg-[#0a0a0a] border-white/10")}>
          <DialogHeader>
            <DialogTitle>Pagar todos os pendentes</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className={cn("text-sm", theme.textSecondary)}>
              {pendingRows.length} pessoa(s) com total de{" "}
              <strong>{formatBRL(pendingRows.reduce((s, r) => s + r.total, 0))}</strong> serão marcadas como pagas na semana{" "}
              {weekLabel(start, end)}.
            </p>
            <div className="space-y-1.5">
              <Label>Forma de pagamento</Label>
              <Select value={bulkMethod} onValueChange={setBulkMethod}>
                <SelectTrigger className={cn(isDark && "bg-white/5 border-white/10 text-white")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkOpen(false)}>Cancelar</Button>
            <Button onClick={handleBulkPay} disabled={savePayment.isPending} className="gap-2">
              {savePayment.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar {pendingRows.length} pagamento(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default RhWeeklyPayrollTab;
