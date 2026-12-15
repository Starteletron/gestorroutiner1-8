import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus, Save, Loader2, Calculator, Info, FileUp, FileDown, Droplets } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { EmployeeExportDialog } from "./EmployeeExportDialog";
import { PayrollPaymentSheet } from "./PayrollPaymentSheet";
import { fetchLavaJatoMonthOrders, useCompanyHasLavaJato } from "@/hooks/useLavaJatoPayroll";
import { diariaDays, diariaTotal, kpiValue, lavaJatoPayByEmployee, payrollTotal } from "@/lib/payroll-rules";


interface PayrollTabProps {
  companyId: string;
}

export function PayrollTab({ companyId }: PayrollTabProps) {
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = usePersistentFilter("PayrollTab:search", "");
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().substring(0, 7)); // YYYY-MM
  const [isSaving, setIsSaving] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [editedEntries, setEditedEntries] = useState<Record<string, any>>({});
  const [isPulling, setIsPulling] = useState(false);
  const [paymentEmployee, setPaymentEmployee] = useState<{ id: string; nome: string } | null>(null);
  const { data: hasLavaJato = false } = useCompanyHasLavaJato(companyId);


  // Fetch employees to initialize payroll if needed
  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["employees-payroll", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, nome, cargo, departamento, salario_base, cpf, codigo_folha, is_seller, tem_diaria, valor_diaria, diaria_presenca_modo, transport_allowance, food_allowance")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data;
    },
  });

  // Fetch existing payroll entries for month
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

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  // Linha ainda não salva: parte do cadastro do funcionário (salário e benefícios).
  const defaultEntry = (employeeId: string) => {
    const emp = employees.find(e => e.id === employeeId);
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
      vale_transporte: Number(emp?.transport_allowance) || 0,
      vale_alimentacao: Number(emp?.food_allowance) || 0,
      diaria_dias: 0,
      diaria_total: 0,
      total: 0
    };
    return { ...entry, total: payrollTotal(entry) };
  };

  const handleInputChange = (employeeId: string, field: string, value: any) => {
    setEditedEntries(prev => {
      const entry = prev[employeeId] || payrollEntries.find(e => e.employee_id === employeeId) || defaultEntry(employeeId);
      const updatedEntry = { ...entry, [field]: value };
      if (field === 'diaria_dias') {
        updatedEntry.diaria_dias = Math.max(0, Math.floor(Number(value) || 0));
        updatedEntry.diaria_total = diariaTotal(updatedEntry.diaria_dias, employees.find(e => e.id === employeeId)?.valor_diaria);
      }
      updatedEntry.kpi_valor = kpiValue(updatedEntry);
      updatedEntry.total = payrollTotal(updatedEntry);
      return { ...prev, [employeeId]: updatedEntry };
    });
  };

  // Traz para o mês as comissões das lavagens concluídas e os dias de diária de quem trabalha no Lava-Jato.
  const handlePullLavaJato = async () => {
    setIsPulling(true);
    try {
      const pay = lavaJatoPayByEmployee(await fetchLavaJatoMonthOrders(companyId, selectedMonth));
      let count = 0;
      let total = 0;
      employees.forEach(emp => {
        const p = pay.get(emp.id);
        const autoDiaria = emp.tem_diaria && emp.diaria_presenca_modo !== 'manual';
        if (!p && !emp.is_seller && !autoDiaria) return;
        handleInputChange(emp.id, 'comissao', p?.comissao ?? 0);
        if (autoDiaria) {
          handleInputChange(emp.id, 'diaria_dias', diariaDays(p?.porDia));
        }
        count++;
        total += p?.comissao ?? 0;
      });
      if (count === 0) toast.info("Nenhum funcionário com comissão do Lava-Jato neste mês.");
      else toast.success(`Comissões do Lava-Jato trazidas para ${count} funcionário(s): ${formatCurrency(total)}. Confira e clique em Salvar.`);
    } catch (error: any) {
      toast.error("Não foi possível buscar as comissões do Lava-Jato: " + (error?.message || "tente novamente"));
    } finally {
      setIsPulling(false);
    }
  };

  const handleApplyKPIFormula = () => {
    const totalEntries = employees.length;
    let count = 0;
    
    employees.forEach(emp => {
      const isSales = emp.departamento?.toLowerCase().includes('venda') || emp.cargo?.toLowerCase().includes('vendedor');
      
      handleInputChange(emp.id, 'kpi_porcentagem_alvo', isSales ? 50 : 30);
      handleInputChange(emp.id, 'vale_transporte', isSales ? 0 : 350);
      handleInputChange(emp.id, 'vale_alimentacao', 400);
      count++;
    });
    
    toast.info(`Fórmulas padrão aplicadas a ${count} colaboradores.`);
  };

  const handleExportTemplate = () => {
    // Note: Standard XLSX library has limited styling in the community version.
    // For full styling, libraries like exceljs are needed. 
    // We will keep XLSX for compatibility but focus on the structure.

    const templateData = employees.map(emp => ({
      'CÓDIGO': emp.codigo_folha || '',
      'CPF': emp.cpf || '',
      'COLABORADOR': emp.nome,
      'DEPARTAMENTO': emp.departamento || 'Geral',
      'SALÁRIO FIXO': emp.salario_base || 0,
      'KPI META %': 30,
      'KPI ALCANÇADO %': 0,
      'COMISSÃO': 0,
      'DESCONTO': 0,
      'DESCONTO DESCRIÇÃO': '',
      'VALE TRANSPORTE': emp.departamento?.toLowerCase().includes('venda') ? 0 : 350,
      'VALE ALIMENTAÇÃO': 400
    }));

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Folha de Salários");
    
    // Set column widths
    const maxWidths = [
      { wch: 10 }, // Código
      { wch: 15 }, // CPF
      { wch: 30 }, // Nome
      { wch: 20 }, // Dept
      { wch: 15 }, // Salario
      { wch: 12 }, // Meta
      { wch: 15 }, // Alcancado
      { wch: 12 }, // Comissao
      { wch: 12 }, // Desconto
      { wch: 25 }, // Descricao
      { wch: 15 }, // VT
      { wch: 15 }  // VA
    ];
    ws['!cols'] = maxWidths;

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
          // Prioritize finding employee by Código, then CPF, then Name
          const emp = employees.find(e => 
            (row['CÓDIGO'] && String(e.codigo_folha) === String(row['CÓDIGO'])) ||
            (row['CPF'] && e.cpf === String(row['CPF'])) || 
            (row['COLABORADOR'] && e.nome.toLowerCase() === String(row['COLABORADOR']).toLowerCase())
          );

          if (emp) {
            handleInputChange(emp.id, 'salario_fixo', row['SALÁRIO FIXO'] ?? emp.salario_base ?? 0);
            handleInputChange(emp.id, 'kpi_porcentagem_alvo', row['KPI META %'] ?? 30);
            handleInputChange(emp.id, 'kpi_alcancado', row['KPI ALCANÇADO %'] ?? 0);
            handleInputChange(emp.id, 'comissao', row['COMISSÃO'] ?? 0);
            handleInputChange(emp.id, 'desconto', row['DESCONTO'] ?? 0);
            handleInputChange(emp.id, 'desconto_descricao', row['DESCONTO DESCRIÇÃO'] ?? '');
            handleInputChange(emp.id, 'vale_transporte', row['VALE TRANSPORTE'] ?? 0);
            handleInputChange(emp.id, 'vale_alimentacao', row['VALE ALIMENTAÇÃO'] ?? 400);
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
          const { error } = await supabase
            .from("payroll_entries")
            .update(entry)
            .eq("id", entry.id);
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("payroll_entries")
            .insert([entry]);
          if (error) throw error;
        }
      }
      toast.success("Folha de salários salva com sucesso!");
      setEditedEntries({});
      queryClient.invalidateQueries({ queryKey: ["payroll-entries"] });
      queryClient.invalidateQueries({ queryKey: ["payroll-payment-detail"] });
    } catch (error: any) {
      toast.error("Erro ao salvar folha: " + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredEmployees = employees.filter(emp => 
    emp.nome.toLowerCase().includes(search.toLowerCase()) ||
    emp.departamento?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between gap-4 items-end">
        <div className="flex gap-4 flex-1">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground uppercase">Mês de Referência</label>
            <Input 
              type="month" 
              value={selectedMonth} 
              onChange={(e) => { if (!e.target.value) return; setSelectedMonth(e.target.value); setEditedEntries({}); }}
              className={cn("w-48", isDark && "bg-white/5 border-white/10 text-white")}
            />
          </div>
          <div className="space-y-1 flex-1 max-w-sm">
            <label className="text-xs font-medium text-muted-foreground uppercase">Buscar</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filtrar por nome ou departamento..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn("pl-9", isDark && "bg-white/5 border-white/10 text-white")}
              />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleImportSheet} 
            className="hidden" 
            accept=".xlsx, .xls" 
          />
          <Button variant="outline" onClick={() => fileInputRef.current?.click()} title="Importar planilha">
            <FileUp className="h-4 w-4 mr-2" />
            Importar
          </Button>
          <Button variant="outline" onClick={handleExportTemplate} title="Exportar modelo Excel">
            <FileDown className="h-4 w-4 mr-2" />
            Modelo
          </Button>
          <Button variant="outline" onClick={() => setExportDialogOpen(true)} title="Exportação Personalizada">
            <FileDown className="h-4 w-4 mr-2" />
            Exportar Dados
          </Button>

          {hasLavaJato && (
            <Button variant="outline" onClick={handlePullLavaJato} disabled={isPulling} className="gap-2" title="Preenche a comissão e as diárias com as lavagens concluídas no mês">
              {isPulling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Droplets className="h-4 w-4" />}
              Puxar comissões do Lava-Jato
            </Button>
          )}
          <Button variant="outline" onClick={handleApplyKPIFormula} className="gap-2">
            <Calculator className="h-4 w-4" />
            Fórmulas
          </Button>
          <Button onClick={handleSave} disabled={isSaving || Object.keys(editedEntries).length === 0} className="btn-gold">
            {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar
          </Button>
        </div>
      </div>

      <Card className={cn("overflow-hidden", isDark ? "bg-[#0d1a2d] border-white/10" : "bg-white border-slate-200")}>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader className={cn(isDark ? "bg-white/5" : "bg-muted/50")}>
              <TableRow className={cn(isDark && "border-white/10")}>
                <TableHead className={cn("min-w-[80px]", isDark && "text-white/70")}>CÓD.</TableHead>
                <TableHead className={cn("min-w-[150px]", isDark && "text-white/70")}>DEP / COLABORADOR</TableHead>
                <TableHead className={cn("min-w-[100px]", isDark && "text-white/70")}>SALÁRIO FIXO</TableHead>
                <TableHead colSpan={3} className={cn("text-center border-x", isDark ? "border-white/10 text-white/70" : "")}>KPI - {selectedMonth}</TableHead>
                <TableHead className={cn("min-w-[100px]", isDark && "text-white/70")}>COMISSÃO</TableHead>
                <TableHead colSpan={2} className={cn("text-center border-x", isDark ? "border-white/10 text-white/70" : "")}>DIÁRIAS</TableHead>
                <TableHead className={cn("min-w-[100px]", isDark && "text-white/70")}>DESCONTO</TableHead>
                <TableHead colSpan={2} className={cn("text-center border-x", isDark ? "border-white/10 text-white/70" : "")}>BENEFÍCIOS GERAIS</TableHead>
                <TableHead className={cn("min-w-[120px] font-bold text-primary", isDark && "text-blue-400")}>TOTAL</TableHead>
              </TableRow>
              <TableRow className={cn("text-[10px] uppercase", isDark ? "text-white/40 bg-white/[0.02] border-white/10" : "text-muted-foreground bg-muted/30")}>
                <TableHead></TableHead>
                <TableHead></TableHead>
                <TableHead></TableHead>
                <TableHead className="text-center">META %</TableHead>
                <TableHead className="text-center">ALCANÇADO %</TableHead>
                <TableHead className={cn("text-center border-r", isDark && "border-white/10")}>VALOR (R$)</TableHead>
                <TableHead></TableHead>
                <TableHead className="text-center">DIAS</TableHead>
                <TableHead className={cn("text-center border-r", isDark && "border-white/10")}>VALOR (R$)</TableHead>
                <TableHead></TableHead>
                <TableHead className="text-center">VALE TRANS.</TableHead>
                <TableHead className={cn("text-center border-r", isDark && "border-white/10")}>ALIMENTAÇÃO</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEmployees.map((emp) => {
                const dbEntry = payrollEntries.find(e => e.employee_id === emp.id);
                const editedEntry = editedEntries[emp.id];
                const entry = editedEntry || dbEntry || defaultEntry(emp.id);

                return (
                  <TableRow key={emp.id} className={cn(isDark ? "hover:bg-white/5 border-white/10" : "hover:bg-muted/20")}>
                    <TableCell>
                      <span className={cn("text-xs font-mono", isDark ? "text-white/60" : "text-muted-foreground")}>
                        {emp.codigo_folha || "-"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className={cn("text-[10px] font-bold uppercase tracking-tighter", isDark ? "text-blue-400" : "text-primary")}>{emp.departamento || "Geral"}</span>
                        <button type="button" className={cn("font-medium text-sm whitespace-nowrap text-left underline decoration-dotted underline-offset-4 hover:text-primary", isDark && "text-white")} title="Ver pagamentos e saldo do funcionário" onClick={() => setPaymentEmployee({ id: emp.id, nome: emp.nome })}>{emp.nome}</button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Input 
                        type="number" 
                        value={entry.salario_fixo} 
                        onChange={(e) => handleInputChange(emp.id, 'salario_fixo', e.target.value)}
                        className={cn("h-8 w-24 text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                      />
                    </TableCell>
                    {/* KPI Columns */}
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Input 
                          type="number" 
                          value={entry.kpi_porcentagem_alvo} 
                          onChange={(e) => handleInputChange(emp.id, 'kpi_porcentagem_alvo', e.target.value)}
                          className={cn("h-8 w-16 text-sm text-center", isDark && "bg-white/5 border-white/10 text-white")}
                        />
                        <span className="text-xs text-muted-foreground">%</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-blue-500 font-medium">
                        <Input 
                          type="number" 
                          value={entry.kpi_alcancado} 
                          onChange={(e) => handleInputChange(emp.id, 'kpi_alcancado', e.target.value)}
                          className={cn("h-8 w-16 text-sm text-center font-bold", isDark ? "bg-blue-500/10 border-blue-500/20 text-blue-400" : "")}
                        />
                        <span className="text-xs">%</span>
                      </div>
                    </TableCell>
                    <TableCell className={cn("border-r bg-muted/5", isDark && "border-white/10 bg-white/[0.01]")}>
                      <span className={cn("text-sm font-semibold", isDark ? "text-white/80" : "")}>{formatCurrency(entry.kpi_valor)}</span>
                    </TableCell>
                    
                    <TableCell>
                      <Input 
                        type="number" 
                        value={entry.comissao} 
                        onChange={(e) => handleInputChange(emp.id, 'comissao', e.target.value)}
                        className={cn("h-8 w-24 text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                        placeholder="0,00"
                        aria-label={`Comissão de ${emp.nome}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        step="1"
                        value={entry.diaria_dias ?? 0}
                        onChange={(e) => handleInputChange(emp.id, 'diaria_dias', e.target.value)}
                        className={cn("h-8 w-16 text-sm text-center", isDark && "bg-white/5 border-white/10 text-white")}
                        aria-label={`Dias de diária de ${emp.nome}`}
                        title={emp.tem_diaria ? `Diária de ${formatCurrency(Number(emp.valor_diaria) || 0)}` : "Funcionário sem diária no cadastro"}
                      />
                    </TableCell>
                    <TableCell className={cn("border-r bg-muted/5", isDark && "border-white/10 bg-white/[0.01]")}>
                      <span className={cn("text-sm font-semibold", isDark ? "text-white/80" : "")}>{formatCurrency(entry.diaria_total ?? 0)}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Input 
                          type="number" 
                          value={entry.desconto} 
                          onChange={(e) => handleInputChange(emp.id, 'desconto', e.target.value)}
                          className={cn("h-8 w-20 text-sm text-destructive", isDark ? "bg-red-500/5 border-red-500/20" : "")}
                          placeholder="0,00"
                        />
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-6 w-6">
                                <Info className="h-3 w-3 text-muted-foreground" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className={cn(isDark && "bg-[#162440] border-white/10")}>
                              <div className="space-y-1">
                                <p className="text-xs font-semibold">Motivo do Desconto</p>
                                <Input 
                                  className={cn("h-7 text-[10px] w-32", isDark && "bg-white/5 border-white/10 text-white")} 
                                  value={entry.desconto_descricao || ""} 
                                  onChange={(e) => handleInputChange(emp.id, 'desconto_descricao', e.target.value)}
                                  placeholder="Ex: Atrasos"
                                />
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </TableCell>
                    
                    {/* Benefits */}
                    <TableCell>
                      <Input 
                        type="number" 
                        value={entry.vale_transporte} 
                        onChange={(e) => handleInputChange(emp.id, 'vale_transporte', e.target.value)}
                        className={cn("h-8 w-20 text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                      />
                    </TableCell>
                    <TableCell className={cn("border-r", isDark && "border-white/10")}>
                      <Input 
                        type="number" 
                        value={entry.vale_alimentacao} 
                        onChange={(e) => handleInputChange(emp.id, 'vale_alimentacao', e.target.value)}
                        className={cn("h-8 w-20 text-sm", isDark && "bg-white/5 border-white/10 text-white")}
                      />
                    </TableCell>
                    
                    <TableCell className={cn(isDark ? "bg-blue-500/10" : "bg-primary/5")}>
                      <span data-testid={`payroll-total-${emp.id}`} className={cn("text-sm font-bold", isDark ? "text-blue-400" : "text-primary")}>{formatCurrency(entry.total)}</span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {paymentEmployee && <PayrollPaymentSheet key={`${companyId}-${paymentEmployee.id}`} companyId={companyId} employee={paymentEmployee} month={selectedMonth} dirty={!!editedEntries[paymentEmployee.id]} onClose={() => setPaymentEmployee(null)} />}

      <EmployeeExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        employees={employees}
      />
    </div>

  );
}
