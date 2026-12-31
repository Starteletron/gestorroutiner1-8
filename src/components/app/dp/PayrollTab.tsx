import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Save, Loader2, Calculator, FileUp, FileDown, Droplets } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmployeeExportDialog } from "./EmployeeExportDialog";
import { PayrollPaymentSheet } from "./PayrollPaymentSheet";
import { PayrollTable, type PayrollTableEmployee } from "./payroll/PayrollTable";
import type { PayrollPaymentRow } from "./payroll/types";
import { fetchLavaJatoMonthOrders, useCompanyHasLavaJato } from "@/hooks/useLavaJatoPayroll";
import { diariaDays, diariaTotal, kpiValue, lavaJatoPayByEmployee, payrollTotal } from "@/lib/payroll-rules";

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
  const [isPulling, setIsPulling] = useState(false);
  const [paymentEmployee, setPaymentEmployee] = useState<PayrollTableEmployee | null>(null);
  const { data: hasLavaJato = false } = useCompanyHasLavaJato(companyId);

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees-payroll", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select(
          "id, nome, cargo, departamento, status, salario_base, cpf, codigo_folha, is_seller, tem_diaria, valor_diaria, diaria_presenca_modo, transport_allowance, food_allowance",
        )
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

  const defaultEntry = (employeeId: string) => {
    const emp = employees.find((e) => e.id === employeeId);
    const entry = {
      employee_id: employeeId,
      company_id: companyId,
      ano_mes: selectedMonth,
      salario_fixo: Number(emp?.salario_base) || 0,
      kpi_porcentagem_alvo: 30,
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

  const handlePullLavaJato = async () => {
    setIsPulling(true);
    try {
      const pay = lavaJatoPayByEmployee(await fetchLavaJatoMonthOrders(companyId, selectedMonth));
      let count = 0;
      let total = 0;
      employees.forEach((emp) => {
        const p = pay.get(emp.id);
        const autoDiaria = emp.tem_diaria && emp.diaria_presenca_modo !== "manual";
        if (!p && !emp.is_seller && !autoDiaria) return;
        handleInputChange(emp.id, "comissao", p?.comissao ?? 0);
        if (autoDiaria) {
          handleInputChange(emp.id, "diaria_dias", diariaDays(p?.porDia));
        }
        count++;
        total += p?.comissao ?? 0;
      });
      if (count === 0) toast.info("Nenhum funcionário com comissão do Lava-Jato neste mês.");
      else
        toast.success(
          `Comissões do Lava-Jato trazidas para ${count} funcionário(s): ${formatCurrency(total)}. Confira e clique em Salvar.`,
        );
    } catch (error: any) {
      toast.error(
        "Não foi possível buscar as comissões do Lava-Jato: " + (error?.message || "tente novamente"),
      );
    } finally {
      setIsPulling(false);
    }
  };

  const handleApplyKPIFormula = () => {
    let count = 0;
    employees.forEach((emp) => {
      const isSales =
        emp.departamento?.toLowerCase().includes("venda") ||
        emp.cargo?.toLowerCase().includes("vendedor");
      handleInputChange(emp.id, "kpi_porcentagem_alvo", isSales ? 50 : 30);
      handleInputChange(emp.id, "vale_transporte", isSales ? 0 : 350);
      handleInputChange(emp.id, "vale_alimentacao", 400);
      count++;
    });
    toast.info(`Fórmulas padrão aplicadas a ${count} colaboradores.`);
  };

  const handleExportTemplate = () => {
    const templateData = employees.map((emp) => ({
      CÓDIGO: emp.codigo_folha || "",
      CPF: emp.cpf || "",
      COLABORADOR: emp.nome,
      DEPARTAMENTO: emp.departamento || "Geral",
      "SALÁRIO FIXO": emp.salario_base || 0,
      "KPI META %": 30,
      "KPI ALCANÇADO %": 0,
      COMISSÃO: 0,
      DESCONTO: 0,
      "DESCONTO DESCRIÇÃO": "",
      "VALE TRANSPORTE": emp.departamento?.toLowerCase().includes("venda") ? 0 : 350,
      "VALE ALIMENTAÇÃO": 400,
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
            handleInputChange(emp.id, "salario_fixo", row["SALÁRIO FIXO"] ?? emp.salario_base ?? 0);
            handleInputChange(emp.id, "kpi_porcentagem_alvo", row["KPI META %"] ?? 30);
            handleInputChange(emp.id, "kpi_alcancado", row["KPI ALCANÇADO %"] ?? 0);
            handleInputChange(emp.id, "comissao", row["COMISSÃO"] ?? 0);
            handleInputChange(emp.id, "desconto", row["DESCONTO"] ?? 0);
            handleInputChange(emp.id, "desconto_descricao", row["DESCONTO DESCRIÇÃO"] ?? "");
            handleInputChange(emp.id, "vale_transporte", row["VALE TRANSPORTE"] ?? 0);
            handleInputChange(emp.id, "vale_alimentacao", row["VALE ALIMENTAÇÃO"] ?? 400);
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:justify-between lg:items-end">
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 flex-1">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground uppercase">
              Mês de Referência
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
                "w-full sm:w-48 h-11 sm:h-10 rounded-xl sm:rounded-md",
                isDark && "bg-white/5 border-white/10 text-white",
              )}
            />
          </div>
          <div className="space-y-1 flex-1 sm:max-w-sm">
            <label className="text-xs font-medium text-muted-foreground uppercase">Buscar</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filtrar por nome ou departamento..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(
                  "pl-9 h-11 sm:h-10 rounded-xl sm:rounded-md",
                  isDark && "bg-white/5 border-white/10 text-white",
                )}
              />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-end gap-2">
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
            className="h-11 sm:h-10 rounded-xl sm:rounded-md"
          >
            <FileUp className="h-4 w-4 mr-2" />
            Importar
          </Button>
          <Button
            variant="outline"
            onClick={handleExportTemplate}
            title="Exportar modelo Excel"
            className="h-11 sm:h-10 rounded-xl sm:rounded-md"
          >
            <FileDown className="h-4 w-4 mr-2" />
            Modelo
          </Button>
          <Button
            variant="outline"
            onClick={() => setExportDialogOpen(true)}
            title="Exportação Personalizada"
            className="h-11 sm:h-10 rounded-xl sm:rounded-md"
          >
            <FileDown className="h-4 w-4 mr-2" />
            Exportar Dados
          </Button>
          {hasLavaJato && (
            <Button
              variant="outline"
              onClick={handlePullLavaJato}
              disabled={isPulling}
              className="gap-2 col-span-2 h-11 sm:h-10 rounded-xl sm:rounded-md"
              title="Preenche a comissão e as diárias com as lavagens concluídas no mês"
            >
              {isPulling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Droplets className="h-4 w-4" />}
              Puxar comissões do Lava-Jato
            </Button>
          )}
          <Button
            variant="outline"
            onClick={handleApplyKPIFormula}
            className="gap-2 h-11 sm:h-10 rounded-xl sm:rounded-md"
          >
            <Calculator className="h-4 w-4" />
            Fórmulas
          </Button>
          <Button
            onClick={handleSave}
            disabled={isSaving || Object.keys(editedEntries).length === 0}
            className="btn-gold col-span-2 sm:col-span-1 h-11 sm:h-10 rounded-xl sm:rounded-md"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar
          </Button>
        </div>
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
