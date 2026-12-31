import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Save, Loader2, FileUp, FileDown, Droplets, Plus, CheckCircle2, Clock, XCircle, Wallet } from "lucide-react";
import { salaryPaymentSummary } from "@/lib/payroll-payments";
import { cn } from "@/lib/utils";
import { EmployeeExportDialog } from "./EmployeeExportDialog";
import { PayrollPaymentSheet } from "./PayrollPaymentSheet";
import { PayrollTable, type PayrollTableEmployee } from "./payroll/PayrollTable";
import type { PayrollPaymentRow } from "./payroll/types";
import { useCompanyHasLavaJato, useLavaJatoMonthPay } from "@/hooks/useLavaJatoPayroll";
import { diariaDays, diariaTotal, kpiValue, payrollTotal } from "@/lib/payroll-rules";

interface PayrollTabProps {
  companyId: string;
}

export function PayrollTab({ companyId }: PayrollTabProps) {
  const { isDark } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = usePersistentFilter("PayrollTab:search", "");
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7));
  const [isSaving, setIsSaving] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [editedEntries, setEditedEntries] = useState<Record<string, any>>({});
  const [paymentEmployee, setPaymentEmployee] = useState<PayrollTableEmployee | null>(null);
  const { data: hasLavaJato = false } = useCompanyHasLavaJato(companyId);
  const { data: lavaPay, isLoading: loadingLavaPay } = useLavaJatoMonthPay(companyId, selectedMonth, hasLavaJato);

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees-payroll", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data;
    },
  });

  const { data: payrollEntries = [], isLoading: loadingPayroll } = useQuery({
    queryKey: ["payroll-entries", companyId, selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_entries")
        .select("*")
        .eq("company_id", companyId)
        .eq("ano_mes", selectedMonth);
      if (error) throw error;
      return data;
    },
  });

  const entryIds = useMemo(() => payrollEntries.map((e: any) => e.id).filter(Boolean), [payrollEntries]);

  const { data: monthPayments = [] } = useQuery({
    queryKey: ["payroll-month-payments", companyId, selectedMonth, entryIds.join(",")],
    enabled: entryIds.length > 0,
    queryFn: async () => {
      const rows: PayrollPaymentRow[] = [];
      for (let i = 0; i < entryIds.length; i += 100) {
        const chunk = entryIds.slice(i, i + 100);
        const { data, error } = await supabase
          .from("company_financial_transactions")
          .select("id,payroll_entry_id,valor,status,data_pagamento,forma_pagamento,observacao")
          .eq("company_id", companyId)
          .in("payroll_entry_id", chunk)
          .eq("status", "pago");
        if (error) throw error;
        rows.push(...((data || []) as unknown as PayrollPaymentRow[]));
      }
      return rows;
    },
  });

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);

  // Meta de KPI cadastrada no colaborador (coluna criada pela migration 20270125000000)
  const kpiMetaOf = (emp: any) => Number(emp?.kpi_meta_percent) || 0;

  const defaultEntry = (employeeId: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    const entry = {
      employee_id: employeeId,
      company_id: companyId,
      ano_mes: selectedMonth,
      salario_fixo: Number(emp?.salario_base) || 0,
      kpi_porcentagem_alvo: kpiMetaOf(emp),
      kpi_alcancado: 0,
      kpi_valor: 0,
      comissao: 0,
      desconto: 0,
      desconto_descricao: "",
      vale_transporte: Number(emp?.transport_allowance) || 0,
      vale_alimentacao: Number(emp?.food_allowance) || 0,
      diaria_dias: 0,
      diaria_total: 0,
      total: 0,
    };
    return { ...entry, total: payrollTotal(entry) };
  };

  const handleInputChange = (employeeId: string, field: string, value: any) => {
    setEditedEntries((prev) => {
      const entry =
        prev[employeeId] ||
        payrollEntries.find((e: any) => e.employee_id === employeeId) ||
        defaultEntry(employeeId);
      const updatedEntry = { ...entry, [field]: value };
      if (field === "diaria_dias") {
        updatedEntry.diaria_dias = Math.max(0, Math.floor(Number(value) || 0));
        updatedEntry.diaria_total = diariaTotal(
          updatedEntry.diaria_dias,
          employees.find((e) => e.id === employeeId)?.valor_diaria,
        );
      }
      updatedEntry.kpi_valor = kpiValue(updatedEntry);
      updatedEntry.total = payrollTotal(updatedEntry);
      return { ...prev, [employeeId]: updatedEntry };
    });
  };

  // Preenche comissões e diárias do Lava-Jato automaticamente ao abrir o mês,
  // sem sobrescrever o que já foi lançado/salvo ou editado manualmente.
  useEffect(() => {
    if (!hasLavaJato || !lavaPay || !employees.length) return;
    setEditedEntries((prev) => {
      let next: Record<string, any> | null = null;
      employees.forEach((emp) => {
        const p = lavaPay.get(emp.id);
        const autoDiaria = !!emp.tem_diaria && emp.diaria_presenca_modo !== "manual";
        if (!p && !autoDiaria) return;
        if (prev[emp.id]) return; // já editado manualmente nesta sessão
        const dbEntry = payrollEntries.find((e: any) => e.employee_id === emp.id);
        if (dbEntry && Number(dbEntry.comissao) > 0) return; // comissão já lançada e salva
        const base = dbEntry || defaultEntry(emp.id);
        const updated: any = { ...base };
        if (p) updated.comissao = p.comissao;
        if (autoDiaria) {
          updated.diaria_dias = diariaDays(p?.porDia);
          updated.diaria_total = diariaTotal(updated.diaria_dias, emp.valor_diaria);
        }
        updated.kpi_valor = kpiValue(updated);
        updated.total = payrollTotal(updated);
        if (
          Number(updated.comissao) === Number(base.comissao ?? 0) &&
          Number(updated.diaria_dias) === Number(base.diaria_dias ?? 0)
        )
          return;
        if (!next) next = { ...prev };
        next[emp.id] = updated;
      });
      return next || prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLavaJato, lavaPay, employees, payrollEntries, selectedMonth]);

  // Benefícios, salário e meta de KPI vêm sempre do cadastro do colaborador.
  // Se o cadastro não tiver o valor, a folha permanece zerada (nunca preenche valor fixo).
  useEffect(() => {
    if (!employees.length) return;
    setEditedEntries((prev) => {
      let next: Record<string, any> | null = null;
      employees.forEach((emp) => {
        if (prev[emp.id]) return; // já editado manualmente nesta sessão
        const dbEntry = payrollEntries.find((e: any) => e.employee_id === emp.id);
        const base = dbEntry || defaultEntry(emp.id);
        const vt = Number(emp.transport_allowance) || 0;
        const va = Number(emp.food_allowance) || 0;
        const salario = Number(emp.salario_base) || 0;
        const kpiMeta = kpiMetaOf(emp);
        const updated: any = { ...base };
        let changed = false;
        if (Number(base.vale_transporte || 0) === 0 && vt > 0) {
          updated.vale_transporte = vt;
          changed = true;
        }
        if (Number(base.vale_alimentacao || 0) === 0 && va > 0) {
          updated.vale_alimentacao = va;
          changed = true;
        }
        if (Number(base.salario_fixo || 0) === 0 && salario > 0) {
          updated.salario_fixo = salario;
          changed = true;
        }
        if (Number(base.kpi_porcentagem_alvo || 0) === 0 && kpiMeta > 0) {
          updated.kpi_porcentagem_alvo = kpiMeta;
          changed = true;
        }
        if (!changed) return;
        updated.kpi_valor = kpiValue(updated);
        updated.total = payrollTotal(updated);
        if (!next) next = { ...prev };
        next[emp.id] = updated;
      });
      return next || prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employees, payrollEntries, selectedMonth]);

  const handleExportTemplate = () => {
    const templateData = employees.map((emp) => ({
      CÓDIGO: emp.codigo_folha || "",
      CPF: emp.cpf || "",
      COLABORADOR: emp.nome,
      DEPARTAMENTO: emp.departamento || "Geral",
      "SALÁRIO FIXO": Number(emp.salario_base) || 0,
      "KPI META %": kpiMetaOf(emp),
      "KPI ALCANÇADO %": 0,
      COMISSÃO: 0,
      DESCONTO: 0,
      "DESCONTO DESCRIÇÃO": "",
      "VALE TRANSPORTE": Number(emp.transport_allowance) || 0,
      "VALE ALIMENTAÇÃO": Number(emp.food_allowance) || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Folha de Salários");
    ws["!cols"] = [
      { wch: 10 },
      { wch: 15 },
      { wch: 30 },
      { wch: 20 },
      { wch: 15 },
      { wch: 12 },
      { wch: 15 },
      { wch: 12 },
      { wch: 12 },
      { wch: 25 },
      { wch: 15 },
      { wch: 15 },
    ];
    XLSX.writeFile(wb, `modelo_folha_salarial_${selectedMonth}.xlsx`);
    toast.success("Modelo exportado com sucesso!");
  };

  const handleImportSheet = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);
        let importedCount = 0;
        data.forEach((row: any) => {
          const emp = employees.find(
            (e) =>
              (row["CÓDIGO"] && String(e.codigo_folha) === String(row["CÓDIGO"])) ||
              (row["CPF"] && e.cpf === String(row["CPF"])) ||
              (row["COLABORADOR"] &&
                e.nome.toLowerCase() === String(row["COLABORADOR"]).toLowerCase()),
          );
          if (emp) {
            handleInputChange(
              emp.id,
              "salario_fixo",
              row["SALÁRIO FIXO"] ?? (Number(emp.salario_base) || 0),
            );
            handleInputChange(
              emp.id,
              "kpi_porcentagem_alvo",
              row["KPI META %"] ?? kpiMetaOf(emp),
            );
            handleInputChange(emp.id, "kpi_alcancado", row["KPI ALCANÇADO %"] ?? 0);
            handleInputChange(emp.id, "comissao", row["COMISSÃO"] ?? 0);
            handleInputChange(emp.id, "desconto", row["DESCONTO"] ?? 0);
            handleInputChange(emp.id, "desconto_descricao", row["DESCONTO DESCRIÇÃO"] ?? "");
            handleInputChange(
              emp.id,
              "vale_transporte",
              row["VALE TRANSPORTE"] ?? (Number(emp.transport_allowance) || 0),
            );
            handleInputChange(
              emp.id,
              "vale_alimentacao",
              row["VALE ALIMENTAÇÃO"] ?? (Number(emp.food_allowance) || 0),
            );
            importedCount++;
          }
        });
        toast.success(`${importedCount} registros importados da planilha.`);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } catch (error) {
        toast.error("Erro ao ler planilha. Verifique o formato.");
        console.error(error);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleSave = async () => {
    const entriesToSave = Object.values(editedEntries);
    if (entriesToSave.length === 0) return;
    setIsSaving(true);
    try {
      for (const entry of entriesToSave) {
        if (entry.id) {
          const { error } = await supabase.from("payroll_entries").update(entry).eq("id", entry.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("payroll_entries").insert([entry]);
          if (error) throw error;
        }
      }
      toast.success("Folha de salários salva com sucesso!");
      setEditedEntries({});
      queryClient.invalidateQueries({ queryKey: ["payroll-entries"] });
      queryClient.invalidateQueries({ queryKey: ["payroll-payment-detail"] });
      queryClient.invalidateQueries({ queryKey: ["payroll-month-payments"] });
    } catch (error: any) {
      toast.error("Erro ao salvar folha: " + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredEmployees = employees.filter(
    (emp) =>
      emp.nome.toLowerCase().includes(search.toLowerCase()) ||
      emp.departamento?.toLowerCase().includes(search.toLowerCase()),
  );

  const entriesByEmployee = useMemo(() => {
    const map: Record<string, any> = {};
    filteredEmployees.forEach((emp) => {
      const dbEntry = payrollEntries.find((e: any) => e.employee_id === emp.id);
      map[emp.id] = editedEntries[emp.id] || dbEntry || defaultEntry(emp.id);
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredEmployees, payrollEntries, editedEntries, employees, selectedMonth]);

  const isLoading = loadingEmployees || loadingPayroll;

  const stats = useMemo(() => {
    let total = 0;
    let quitados = 0;
    let parciais = 0;
    let pendentes = 0;
    filteredEmployees.forEach((emp) => {
      const entry = entriesByEmployee[emp.id];
      if (!entry) return;
      const totalEntry = Number(entry.total) || 0;
      total += totalEntry;
      const summary = entry.id
        ? salaryPaymentSummary(entry.id, totalEntry, monthPayments)
        : { status: "Pendente" };
      if (summary.status === "Quitado") quitados++;
      else if (summary.status === "Parcial") parciais++;
      else pendentes++;
    });
    return { total, quitados, parciais, pendentes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredEmployees, entriesByEmployee, monthPayments]);

  const handleNewLaunch = () => {
    if (!employees.length) {
      toast.info("Cadastre um colaborador antes de iniciar um lançamento.");
      return;
    }
    setEditedEntries((prev) => {
      const next = { ...prev };
      employees.forEach((emp) => {
        if (next[emp.id]) return;
        const dbEntry = payrollEntries.find((e: any) => e.employee_id === emp.id);
        if (dbEntry) return;
        next[emp.id] = defaultEntry(emp.id);
      });
      return next;
    });
    toast.info("Lançamentos do mês iniciados com os valores padrão do cadastro. Revise e clique em Salvar.");
  };

  return (
    <div className="space-y-4">
      {/* ===== Filtros e ações ===== */}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col md:flex-row gap-3 md:gap-3 flex-1">
          <div className="space-y-1 md:w-44">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
              Mês de referência
            </label>
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (!e.target.value) return;
                setSelectedMonth(e.target.value);
                setEditedEntries({});
              }}
              className={cn(
                "w-full h-11 md:h-10 rounded-xl md:rounded-lg",
                isDark && "bg-white/5 border-white/10 text-white",
              )}
            />
          </div>
          <div className="space-y-1 flex-1 md:max-w-sm">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
              Buscar
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filtrar por nome ou departamento..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(
                  "pl-9 h-11 md:h-10 rounded-xl md:rounded-lg",
                  isDark && "bg-white/5 border-white/10 text-white",
                )}
              />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:flex md:flex-wrap md:justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => setExportDialogOpen(true)}
            title="Exportar dados da folha"
            className="h-11 md:h-10 rounded-xl md:rounded-lg"
          >
            <FileDown className="h-4 w-4 mr-2" />
            Exportar
          </Button>
          <Button
            onClick={handleNewLaunch}
            className="h-11 md:h-10 rounded-xl md:rounded-lg"
          >
            <Plus className="h-4 w-4 mr-2" />
            Novo lançamento
          </Button>
        </div>
      </div>

      {/* ===== Indicadores financeiros ===== */}
      <div className="grid grid-cols-3 gap-2 md:grid-cols-4 md:gap-3">
        <div
          className={cn(
            "col-span-3 md:col-span-1 rounded-xl border p-3 flex items-center gap-3",
            isDark ? "border-blue-500/20 bg-blue-500/10" : "border-blue-100 bg-blue-50",
          )}
        >
          <div
            className={cn(
              "h-9 w-9 shrink-0 rounded-lg flex items-center justify-center",
              isDark ? "bg-blue-500/20 text-blue-300" : "bg-blue-100 text-blue-700",
            )}
          >
            <Wallet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className={cn("text-[11px] font-medium", isDark ? "text-white/60" : "text-slate-500")}>
              Total da folha
            </p>
            <p
              className={cn(
                "text-lg font-bold tabular-nums leading-tight",
                isDark ? "text-blue-400" : "text-blue-700",
              )}
            >
              {formatCurrency(stats.total)}
            </p>
          </div>
        </div>
        {[
          {
            label: "Quitados",
            value: stats.quitados,
            icon: CheckCircle2,
            cls: isDark
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
              : "border-emerald-100 bg-emerald-50 text-emerald-700",
            iconCls: isDark ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-100 text-emerald-700",
          },
          {
            label: "Parciais",
            value: stats.parciais,
            icon: Clock,
            cls: isDark
              ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
              : "border-amber-100 bg-amber-50 text-amber-700",
            iconCls: isDark ? "bg-amber-500/20 text-amber-300" : "bg-amber-100 text-amber-700",
          },
          {
            label: "Pendentes",
            value: stats.pendentes,
            icon: XCircle,
            cls: isDark
              ? "border-red-500/20 bg-red-500/10 text-red-400"
              : "border-red-100 bg-red-50 text-red-700",
            iconCls: isDark ? "bg-red-500/20 text-red-300" : "bg-red-100 text-red-700",
          },
        ].map((card) => (
          <div
            key={card.label}
            className={cn("rounded-xl border p-2.5 md:p-3 flex items-center gap-2 md:gap-3", card.cls)}
          >
            <div
              className={cn(
                "h-8 w-8 md:h-9 md:w-9 shrink-0 rounded-lg flex items-center justify-center",
                card.iconCls,
              )}
            >
              <card.icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p
                className={cn(
                  "text-[10px] md:text-[11px] font-medium truncate",
                  isDark ? "text-white/60" : "text-slate-500",
                )}
              >
                {card.label}
              </p>
              <p className="text-base md:text-lg font-bold tabular-nums leading-tight">
                {card.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* ===== Ações secundárias ===== */}
      <div className="grid grid-cols-2 md:flex md:flex-wrap md:justify-end gap-2">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleImportSheet}
          className="hidden"
          accept=".xlsx, .xls"
        />
        <Button
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          title="Importar planilha"
          className="h-10 rounded-xl md:rounded-lg"
        >
          <FileUp className="h-4 w-4 mr-2" />
          Importar
        </Button>
        <Button
          variant="outline"
          onClick={handleExportTemplate}
          title="Exportar modelo Excel"
          className="h-10 rounded-xl md:rounded-lg"
        >
          <FileDown className="h-4 w-4 mr-2" />
          Modelo
        </Button>
        {hasLavaJato && (
          <div
            className={cn(
              "col-span-2 md:col-span-1 h-10 px-3 rounded-xl md:rounded-lg border flex items-center justify-center gap-2 text-xs font-medium",
              isDark
                ? "border-blue-500/20 bg-blue-500/10 text-blue-300"
                : "border-blue-100 bg-blue-50 text-blue-700",
            )}
            title="A comissão e as diárias são preenchidas sozinhas com as lavagens concluídas no mês"
          >
            {loadingLavaPay ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Droplets className="h-4 w-4" />
            )}
            Comissões do Lava-Jato automáticas
          </div>
        )}
        <Button
          onClick={handleSave}
          disabled={isSaving || Object.keys(editedEntries).length === 0}
          className="btn-gold col-span-2 md:col-span-1 h-10 rounded-xl md:rounded-lg"
        >
          {isSaving ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          Salvar
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando folha de salários...
        </div>
      ) : (
        <PayrollTable
          employees={filteredEmployees as unknown as PayrollTableEmployee[]}
          entriesByEmployee={entriesByEmployee}
          payments={monthPayments}
          isDark={isDark}
          companyId={companyId}
          selectedMonth={selectedMonth}
          onInputChange={handleInputChange}
          onOpenEmployee={(emp) => setPaymentEmployee(emp)}
        />
      )}

      {paymentEmployee && (
        <PayrollPaymentSheet
          key={`${companyId}-${paymentEmployee.id}`}
          companyId={companyId}
          employee={paymentEmployee}
          month={selectedMonth}
          dirty={!!editedEntries[paymentEmployee.id]}
          onClose={() => setPaymentEmployee(null)}
        />
      )}

      <EmployeeExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        employees={employees}
      />
    </div>
  );
}
