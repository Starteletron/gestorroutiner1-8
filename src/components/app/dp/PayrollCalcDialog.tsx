import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface PayrollCalcDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  payrolls: any[];
}

// INSS 2024 brackets (employee contribution)
const INSS_BRACKETS = [
  { limit: 1412.00, rate: 0.075 },
  { limit: 2666.68, rate: 0.09 },
  { limit: 4000.03, rate: 0.12 },
  { limit: 7786.02, rate: 0.14 },
];

const FGTS_RATE = 0.08; // 8%
const INSS_PATRONAL_RATE = 0.20; // 20%

function calcINSS(salario: number): number {
  let inss = 0;
  let prev = 0;
  for (const bracket of INSS_BRACKETS) {
    if (salario <= prev) break;
    const base = Math.min(salario, bracket.limit) - prev;
    if (base > 0) inss += base * bracket.rate;
    prev = bracket.limit;
  }
  return Math.round(inss * 100) / 100;
}

function calcFGTS(salario: number): number {
  return Math.round(salario * FGTS_RATE * 100) / 100;
}

function calcINSSPatronal(salario: number): number {
  return Math.round(salario * INSS_PATRONAL_RATE * 100) / 100;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

function isLucroReal(regime: string | null | undefined): boolean {
  if (!regime) return false;
  const normalized = regime.toLowerCase().replace(/[^a-z]/g, "");
  return normalized.includes("lucroreal");
}

export function PayrollCalcDialog({ open, onOpenChange, companyId, payrolls }: PayrollCalcDialogProps) {
  const latestPayroll = payrolls?.[0];

  // Fetch company regime tributário
  const { data: company } = useQuery({
    queryKey: ["company-regime", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("regime_tributario")
        .eq("id", companyId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId && open,
  });

  const showPatronal = isLucroReal(company?.regime_tributario);

  const { data: payrollItems = [], isLoading: loadingItems } = useQuery({
    queryKey: ["payroll-items-calc", latestPayroll?.id],
    queryFn: async () => {
      if (!latestPayroll) return [];
      const { data, error } = await supabase
        .from("payroll_items")
        .select("*, employee:employee_id(nome)")
        .eq("payroll_id", latestPayroll.id);
      if (error) throw error;
      return data || [];
    },
    enabled: !!latestPayroll?.id && open,
  });

  const { data: employees = [], isLoading: loadingEmployees } = useQuery({
    queryKey: ["company-employees-calc", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao")
        .eq("company_id", companyId)
        .eq("status", "ativo");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId && open,
  });

  const calculations = useMemo(() => {
    if (payrollItems.length > 0) {
      return payrollItems.map((item: any) => {
        const salario = Number(item.salario_base) || 0;
        const inssEmpregado = calcINSS(salario);
        const fgts = calcFGTS(salario);
        const inssPatronal = showPatronal ? calcINSSPatronal(salario) : 0;
        return {
          id: item.id,
          nome: item.employee?.nome || "Colaborador",
          salario_base: salario,
          inss_empregado: inssEmpregado,
          fgts,
          inss_patronal: inssPatronal,
          total_encargos: fgts + inssPatronal,
          salario_liquido: salario - inssEmpregado - Number(item.desconto_irrf || 0),
        };
      });
    }
    return [];
  }, [payrollItems, showPatronal]);

  const totals = useMemo(() => {
    return calculations.reduce(
      (acc, c) => ({
        salario_base: acc.salario_base + c.salario_base,
        inss_empregado: acc.inss_empregado + c.inss_empregado,
        fgts: acc.fgts + c.fgts,
        inss_patronal: acc.inss_patronal + c.inss_patronal,
        total_encargos: acc.total_encargos + c.total_encargos,
      }),
      { salario_base: 0, inss_empregado: 0, fgts: 0, inss_patronal: 0, total_encargos: 0 }
    );
  }, [calculations]);

  const isLoading = loadingItems || loadingEmployees;

  const regimeLabel = company?.regime_tributario || "Não definido";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Cálculo de Encargos Trabalhistas
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Info className="h-4 w-4 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>Cálculos baseados nas tabelas vigentes:</p>
                  <p className="mt-1">• <strong>INSS (Empregado)</strong>: Faixas progressivas de 7,5% a 14%</p>
                  <p>• <strong>FGTS</strong>: 8% sobre salário bruto</p>
                  {showPatronal && <p>• <strong>INSS Patronal</strong>: 20% sobre salário bruto (Lucro Real)</p>}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </DialogTitle>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant={showPatronal ? "default" : "secondary"} className="text-xs">
              Regime: {regimeLabel}
            </Badge>
            {showPatronal && (
              <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">
                20% Patronal aplicado
              </Badge>
            )}
            {!showPatronal && (
              <span className="text-xs text-muted-foreground">
                INSS Patronal (20%) só se aplica ao Lucro Real
              </span>
            )}
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : calculations.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p>Nenhum item de folha encontrado para calcular.</p>
            <p className="text-sm mt-1">Adicione colaboradores à folha de pagamento para ver os cálculos.</p>
          </div>
        ) : (
          <>
            {/* Summary Cards */}
            <div className={`grid gap-3 grid-cols-2 ${showPatronal ? "md:grid-cols-4" : "md:grid-cols-3"} mb-4`}>
              <Card>
                <CardContent className="p-3">
                  <p className="text-xs text-muted-foreground">Total Salários</p>
                  <p className="text-lg font-bold">{formatCurrency(totals.salario_base)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3">
                  <p className="text-xs text-muted-foreground">INSS (Empregado)</p>
                  <p className="text-lg font-bold text-red-600">{formatCurrency(totals.inss_empregado)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3">
                  <p className="text-xs text-muted-foreground">FGTS (8%)</p>
                  <p className="text-lg font-bold text-blue-600">{formatCurrency(totals.fgts)}</p>
                </CardContent>
              </Card>
              {showPatronal && (
                <Card>
                  <CardContent className="p-3">
                    <p className="text-xs text-muted-foreground">INSS Patronal (20%)</p>
                    <p className="text-lg font-bold text-orange-600">{formatCurrency(totals.inss_patronal)}</p>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Detail Table */}
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Colaborador</TableHead>
                      <TableHead className="text-right">Salário Base</TableHead>
                      <TableHead className="text-right">
                        <span className="flex items-center justify-end gap-1">
                          INSS
                          <Badge variant="outline" className="text-[10px] px-1 py-0">Empregado</Badge>
                        </span>
                      </TableHead>
                      <TableHead className="text-right">
                        <span className="flex items-center justify-end gap-1">
                          FGTS
                          <Badge variant="outline" className="text-[10px] px-1 py-0">8%</Badge>
                        </span>
                      </TableHead>
                      {showPatronal && (
                        <TableHead className="text-right">
                          <span className="flex items-center justify-end gap-1">
                            INSS Patronal
                            <Badge variant="outline" className="text-[10px] px-1 py-0">20%</Badge>
                          </span>
                        </TableHead>
                      )}
                      <TableHead className="text-right">Total Encargos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {calculations.map((calc) => (
                      <TableRow key={calc.id}>
                        <TableCell className="font-medium">{calc.nome}</TableCell>
                        <TableCell className="text-right">{formatCurrency(calc.salario_base)}</TableCell>
                        <TableCell className="text-right text-red-600">{formatCurrency(calc.inss_empregado)}</TableCell>
                        <TableCell className="text-right text-blue-600">{formatCurrency(calc.fgts)}</TableCell>
                        {showPatronal && (
                          <TableCell className="text-right text-orange-600">{formatCurrency(calc.inss_patronal)}</TableCell>
                        )}
                        <TableCell className="text-right font-medium">{formatCurrency(calc.total_encargos)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/50 font-bold">
                      <TableCell>TOTAL</TableCell>
                      <TableCell className="text-right">{formatCurrency(totals.salario_base)}</TableCell>
                      <TableCell className="text-right text-red-600">{formatCurrency(totals.inss_empregado)}</TableCell>
                      <TableCell className="text-right text-blue-600">{formatCurrency(totals.fgts)}</TableCell>
                      {showPatronal && (
                        <TableCell className="text-right text-orange-600">{formatCurrency(totals.inss_patronal)}</TableCell>
                      )}
                      <TableCell className="text-right">{formatCurrency(totals.total_encargos)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <p className="text-xs text-muted-foreground text-center mt-2">
              * Valores calculados com base nas faixas do INSS 2024 e alíquotas vigentes. Os valores são estimativas e podem variar conforme situação individual.
              {!showPatronal && " O INSS Patronal (20%) não foi incluído pois a empresa não é do Lucro Real."}
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
