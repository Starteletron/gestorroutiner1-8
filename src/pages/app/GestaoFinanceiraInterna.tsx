import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { format, startOfMonth, endOfMonth, parseISO, isBefore, addMonths, subMonths, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertCircle,
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  Key,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  Trash2,
  Building2,
  MessageCircle,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import GerenciadorCertificados from "./GerenciadorCertificados";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip as RTooltip,
  CartesianGrid,
  Legend,
  Cell,
} from "recharts";

const expenseSchema = z.object({
  descricao: z.string().trim().min(1, "Descrição obrigatória").max(200, "Máx. 200 caracteres"),
  categoria: z.string().trim().min(1, "Categoria obrigatória").max(80),
  valor: z.number().positive("Valor deve ser positivo").max(99999999, "Valor inválido"),
  data_vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  fornecedor: z.string().trim().max(150).optional().or(z.literal("")),
  forma_pagamento: z.string().trim().max(40).optional().or(z.literal("")),
  observacao: z.string().trim().max(500).optional().or(z.literal("")),
  recorrente: z.boolean().optional(),
});

const incomeSchema = z.object({
  descricao: z.string().trim().min(1, "Descrição obrigatória").max(200, "Máx. 200 caracteres"),
  categoria: z.string().trim().min(1, "Categoria obrigatória").max(80),
  valor: z.number().positive("Valor deve ser positivo").max(99999999, "Valor inválido"),
  data_vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  forma_pagamento: z.string().trim().max(40).optional().or(z.literal("")),
  observacao: z.string().trim().max(500).optional().or(z.literal("")),
});

const EXPENSE_CATEGORIES = [
  "Aluguel",
  "Energia",
  "Internet/Telefone",
  "Salários",
  "Pró-labore",
  "Adiantamento",
  "Complemento de adiantamento",
  "Software/Assinatura",
  "Marketing",
  "Material de escritório",
  "Impostos",
  "Honorários terceiros",
  "Outros",
];

const INCOME_CATEGORIES = [
  "Serviços avulsos",
  "Consultoria",
  "Recuperação tributária",
  "Venda de ativos",
  "Juros/Investimentos",
  "Outros",
];

const formatBRL = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n || 0);

type Status = "pendente" | "pago" | "vencido";

interface Company {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  valor_plano: number | null;
  dia_vencimento_honorario: number | null;
  status: string;
  plano_nome: string | null;
  telefone: string | null;
  cliente_desde: string | null;
  whatsapp_cobranca_template: string | null;
}

interface Receivable {
  id: string;
  company_id: string;
  valor_devido: number;
  valor_pago: number;
  status: string;
  proxima_cobranca: string | null;
  ultima_cobranca: string | null;
  observacao: string | null;
}

interface Income {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_recebimento: string | null;
  status: string;
  forma_pagamento: string | null;
  observacao: string | null;
}

interface Expense {
  id: string;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_pagamento: string | null;
  status: string;
  fornecedor: string | null;
  forma_pagamento: string | null;
  recorrente: boolean | null;
  observacao: string | null;
}

const statusBadge = (s: Status) => {
  if (s === "pago") return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">Pago</Badge>;
  if (s === "vencido") return <Badge variant="destructive">Vencido</Badge>;
  return <Badge variant="secondary">Pendente</Badge>;
};

export default function GestaoFinanceiraInterna() {
  const { isAdmin, isSuperAdmin, profile } = useAuth();
  const { tenant, hasModule } = useTenant();
  const qc = useQueryClient();

  const [refMonth, setRefMonth] = useState(() => format(new Date(), "yyyy-MM"));
  const [search, setSearch] = usePersistentFilter("GestaoFinanceiraInterna:search", "");
  const [statusFilter, setStatusFilter] = usePersistentFilter<"todos" | Status>("GestaoFinanceiraInterna:statusFilter", "todos");
  const [createOpen, setCreateOpen] = useState(false);
  const [editHonOpen, setEditHonOpen] = useState(false);
  const [createType, setCreateType] = useState<"expense" | "income">("expense");
  const [editingHon, setEditingHon] = useState<HonRow | null>(null);
  
  const [form, setForm] = useState({
    descricao: "",
    categoria: "Outros",
    valor: "",
    data_vencimento: format(new Date(), "yyyy-MM-dd"),
    fornecedor: "",
    forma_pagamento: "",
    observacao: "",
    recorrente: false,
  });

  const [honForm, setHonForm] = useState({
    valor: "",
    dia_vencimento: "",
    plano_nome: "",
    cliente_desde: "",
    whatsapp_template: "",
  });

  // Per-user module permissions (configured in Usuários)
  const userModules = ((profile as any)?.modulos_habilitados as string[] | null) || null;
  const userHasModule = (mod: string) => Array.isArray(userModules) && userModules.includes(mod);

  // SECURITY: Internal office data — restricted to internal users only.
  // External profiles cannot see honorários/despesas regardless of module flags
  // (RLS on accounting_receivables/accounting_expenses also enforces this).
  const isInternal = (profile as any)?.user_type === "internal";
  const hasFinanceModule =
    userHasModule("gestao_financeira") ||
    userHasModule("financeiro") ||
    userHasModule("contabil") ||
    hasModule("gestao_financeira") ||
    hasModule("financeiro") ||
    hasModule("contabil");

  const allowed = isSuperAdmin || isAdmin || (isInternal && hasFinanceModule);

  const refDate = useMemo(() => parseISO(`${refMonth}-01`), [refMonth]);
  const start = format(startOfMonth(refDate), "yyyy-MM-dd");
  const end = format(endOfMonth(refDate), "yyyy-MM-dd");

  // ----- Companies (honorários esperados) -----
  const { data: companies = [] } = useQuery({
    queryKey: ["gfi-companies", tenant?.id],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, valor_plano, dia_vencimento_honorario, status, plano_nome, telefone, cliente_desde, whatsapp_cobranca_template")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return (data || []) as Company[];
    },
  });

  // ----- Receivables (pagamentos do mês) -----
  const { data: receivables = [] } = useQuery({
    queryKey: ["gfi-receivables", refMonth],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_receivables")
        .select("id, company_id, valor_devido, valor_pago, status, proxima_cobranca, ultima_cobranca, observacao")
        .gte("proxima_cobranca", start)
        .lte("proxima_cobranca", end);
      if (error) throw error;
      return (data || []) as Receivable[];
    },
  });

  // ----- Variable expenses (despesas variáveis do mês) -----
  const { data: variableExpenses = [], isLoading: loadingVarExp } = useQuery({
    queryKey: ["gfi-expenses-var", refMonth],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_expenses")
        .select("*")
        .eq("recorrente", false)
        .gte("data_vencimento", start)
        .lte("data_vencimento", end)
        .order("data_vencimento");
      if (error) throw error;
      return (data || []) as Expense[];
    },
  });

  // ----- Fixed expense templates (recurrent — recur every month regardless of original date) -----
  const { data: fixedTemplates = [], isLoading: loadingFixedTpl } = useQuery({
    queryKey: ["gfi-expenses-fixed-templates"],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_expenses")
        .select("*")
        .eq("recorrente", true)
        .order("descricao");
      if (error) throw error;
      return (data || []) as Expense[];
    },
  });

  // ----- Per-month payments for fixed expenses -----
  const { data: fixedPayments = [], isLoading: loadingFixedPay } = useQuery({
    queryKey: ["gfi-fixed-payments", refMonth],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("accounting_expense_monthly_payments")
        .select("*")
        .eq("ano_mes", refMonth);
      if (error) throw error;
      return (data || []) as Array<{
        id: string;
        expense_id: string;
        ano_mes: string;
        pago: boolean;
        data_pagamento: string | null;
      }>;
    },
  });

  // Build fixed expense virtual rows for the current month
  const fixedExpensesMonth: Expense[] = useMemo(() => {
    return fixedTemplates.map((tpl) => {
      const origDate = parseISO(tpl.data_vencimento);
      const dia = Math.min(origDate.getDate(), 28);
      const venc = format(
        new Date(refDate.getFullYear(), refDate.getMonth(), dia),
        "yyyy-MM-dd"
      );
      const pay = fixedPayments.find((p) => p.expense_id === tpl.id);
      return {
        ...tpl,
        data_vencimento: venc,
        data_pagamento: pay?.data_pagamento || null,
        status: pay?.pago ? "pago" : "pendente",
      };
    });
  }, [fixedTemplates, fixedPayments, refDate]);

  const expenses: Expense[] = useMemo(
    () => [...fixedExpensesMonth, ...variableExpenses],
    [fixedExpensesMonth, variableExpenses]
  );
  const loadingExp = loadingVarExp || loadingFixedTpl || loadingFixedPay;


  // ----- Income (receitas eventuais do mês) -----
  const { data: incomes = [], isLoading: loadingInc } = useQuery({
    queryKey: ["gfi-incomes", refMonth],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_income")
        .select("*")
        .gte("data_vencimento", start)
        .lte("data_vencimento", end)
        .order("data_vencimento");
      if (error) throw error;
      return (data || []) as Income[];
    },
  });

  // ----- Build honorários rows -----
  type HonRow = {
    company: Company;
    valor: number;
    venc: string; // ISO date
    status: Status;
    receivableId?: string;
  };

  const today = new Date();
  const honRows: HonRow[] = useMemo(() => {
    return companies
      .filter((c) => {
        if ((c.valor_plano || 0) <= 0) return false;
        
        // Se houver "cliente_desde", só cobrar a partir daquele mês
        if (c.cliente_desde) {
          const desde = parseISO(c.cliente_desde);
          const startOfDesde = startOfMonth(desde);
          if (isBefore(refDate, startOfDesde)) return false;
        }
        
        return true;
      })
      .map((c) => {
        const dia = Math.min(Math.max(c.dia_vencimento_honorario || 10, 1), 28);
        const venc = format(new Date(refDate.getFullYear(), refDate.getMonth(), dia), "yyyy-MM-dd");
        const r = receivables.find((rr) => rr.company_id === c.id);
        let status: Status = "pendente";
        if (r) {
          if (r.status === "pago" || (r.valor_pago && r.valor_pago >= r.valor_devido)) status = "pago";
          else if (isBefore(parseISO(venc), today)) status = "vencido";
        } else if (isBefore(parseISO(venc), today)) {
          status = "vencido";
        }
        return {
          company: c,
          valor: Number(c.valor_plano) || 0,
          venc,
          status,
          receivableId: r?.id,
        };
      });
  }, [companies, receivables, refDate]);

  // Filtros
  const filteredHon = honRows.filter((r) => {
    if (statusFilter !== "todos" && r.status !== statusFilter) return false;
    if (search && !r.company.razao_social.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const filteredInc = incomes.filter((e) => {
    const s: Status =
      e.status === "pago"
        ? "pago"
        : isBefore(parseISO(e.data_vencimento), today)
        ? "vencido"
        : "pendente";
    if (statusFilter !== "todos" && s !== statusFilter) return false;
    if (search && !e.descricao.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const filteredExp = expenses.filter((e) => {
    const s: Status =
      e.status === "pago"
        ? "pago"
        : isBefore(parseISO(e.data_vencimento), today)
        ? "vencido"
        : "pendente";
    if (statusFilter !== "todos" && s !== statusFilter) return false;
    if (search && !e.descricao.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  // KPIs
  const totalHonorarios = honRows.reduce((s, r) => s + r.valor, 0);
  const recebidoHonorarios = honRows.filter((r) => r.status === "pago").reduce((s, r) => s + r.valor, 0);
  const vencidoHonorarios = honRows.filter((r) => r.status === "vencido").reduce((s, r) => s + r.valor, 0);
  
  const totalIncomes = incomes.reduce((s, e) => s + Number(e.valor), 0);
  const recebidoIncomes = incomes.filter((e) => e.status === "pago").reduce((s, e) => s + Number(e.valor), 0);
  const vencidoIncomes = incomes.filter((e) => e.status !== "pago" && isBefore(parseISO(e.data_vencimento), today)).reduce((s, e) => s + Number(e.valor), 0);

  const totalReceber = totalHonorarios + totalIncomes;
  const recebido = recebidoHonorarios + recebidoIncomes;
  const vencidoReceber = vencidoHonorarios + vencidoIncomes;
  const pendenteReceber = Math.max(0, totalReceber - recebido);

  const totalDespesas = expenses.reduce((s, e) => s + Number(e.valor), 0);
  const pagasDespesas = expenses
    .filter((e) => e.status === "pago")
    .reduce((s, e) => s + Number(e.valor), 0);
  const vencidasDespesas = expenses
    .filter((e) => e.status !== "pago" && isBefore(parseISO(e.data_vencimento), today))
    .reduce((s, e) => s + Number(e.valor), 0);
  const pendentesDespesas = totalDespesas - pagasDespesas - vencidasDespesas;

  const lucro = recebido - pagasDespesas;

  // Histórico 6 meses (Trend)
  const { data: trend = [] } = useQuery({
    queryKey: ["gfi-trend", refMonth],
    enabled: allowed,
    queryFn: async () => {
      const months: { month: string; label: string; receber: number; despesas: number; saldo: number }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = subMonths(refDate, i);
        const s = format(startOfMonth(d), "yyyy-MM-dd");
        const e = format(endOfMonth(d), "yyyy-MM-dd");
        
        const [{ data: rec }, { data: exp }, { data: inc }] = await Promise.all([
          supabase
            .from("accounting_receivables")
            .select("valor_pago, valor_devido, status")
            .gte("proxima_cobranca", s)
            .lte("proxima_cobranca", e),
          supabase
            .from("accounting_expenses")
            .select("valor, status")
            .gte("data_vencimento", s)
            .lte("data_vencimento", e),
          supabase
            .from("accounting_income")
            .select("valor, status")
            .gte("data_vencimento", s)
            .lte("data_vencimento", e),
        ]);

        const totalRec = (rec || []).reduce((acc: number, r: any) => acc + Number(r.valor_pago || 0), 0);
        const totalInc = (inc || []).reduce((acc: number, r: any) => acc + (r.status === 'pago' ? Number(r.valor || 0) : 0), 0);
        const totalExp = (exp || []).reduce((acc: number, r: any) => acc + (r.status === 'pago' ? Number(r.valor || 0) : 0), 0);

        months.push({
          month: format(d, "yyyy-MM"),
          label: format(d, "MMM/yy", { locale: ptBR }),
          receber: totalRec + totalInc,
          despesas: totalExp,
          saldo: (totalRec + totalInc) - totalExp,
        });
      }
      return months;
    },
  });

  // Certificates Query
  const { data: certificateList = [], isLoading: loadingCerts } = useQuery({
    queryKey: ["gfi-certificates", tenant?.id],
    enabled: allowed,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, certificado_digital_tipo, certificado_digital_vencimento, status")
        .eq("status", "ativo")
        .not("certificado_digital_vencimento", "is", null)
        .order("razao_social");
      if (error) throw error;
      return data || [];
    },
  });

  // Mutations
  const markReceived = useMutation({
    mutationFn: async (row: HonRow) => {
      const today = format(new Date(), "yyyy-MM-dd");
      if (row.receivableId) {
        const { error } = await supabase
          .from("accounting_receivables")
          .update({ status: "pago", valor_pago: row.valor, ultima_cobranca: today })
          .eq("id", row.receivableId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("accounting_receivables").insert({
          company_id: row.company.id,
          valor_devido: row.valor,
          valor_pago: row.valor,
          status: "pago",
          proxima_cobranca: row.venc,
          ultima_cobranca: today,
          tenant_id: tenant?.id || null,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Honorário marcado como pago");
      qc.invalidateQueries({ queryKey: ["gfi-receivables"] });
      qc.invalidateQueries({ queryKey: ["gfi-trend"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar"),
  });

  const updateHonSettings = useMutation({
    mutationFn: async (vars: { 
      companyId: string; 
      valor: number; 
      venc: number; 
      plano: string;
      desde: string | null;
      whatsapp_template: string | null;
    }) => {
      const { error } = await supabase
        .from("companies")
        .update({
          valor_plano: vars.valor,
          dia_vencimento_honorario: vars.venc,
          plano_nome: vars.plano,
          cliente_desde: vars.desde,
          whatsapp_cobranca_template: vars.whatsapp_template,
        })
        .eq("id", vars.companyId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Configurações atualizadas");
      setEditHonOpen(false);
      qc.invalidateQueries({ queryKey: ["gfi-companies"] });
      qc.invalidateQueries({ queryKey: ["gfi-receivables"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar honorário"),
  });

  const revertReceived = useMutation({
    mutationFn: async (row: HonRow) => {
      if (!row.receivableId) return;
      const { error } = await supabase
        .from("accounting_receivables")
        .update({ status: "pendente", valor_pago: 0 })
        .eq("id", row.receivableId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Honorário revertido");
      qc.invalidateQueries({ queryKey: ["gfi-receivables"] });
      qc.invalidateQueries({ queryKey: ["gfi-trend"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao reverter"),
  });

  const invalidateExpenses = () => {
    qc.invalidateQueries({ queryKey: ["gfi-expenses-var"] });
    qc.invalidateQueries({ queryKey: ["gfi-expenses-fixed-templates"] });
    qc.invalidateQueries({ queryKey: ["gfi-fixed-payments"] });
    qc.invalidateQueries({ queryKey: ["gfi-trend"] });
  };

  const markExpensePaid = useMutation({
    mutationFn: async (id: string) => {
      const tpl = fixedTemplates.find((t) => t.id === id);
      if (tpl) {
        // Fixed: upsert per-month payment
        const { error } = await (supabase as any)
          .from("accounting_expense_monthly_payments")
          .upsert(
            {
              expense_id: id,
              ano_mes: refMonth,
              pago: true,
              data_pagamento: format(new Date(), "yyyy-MM-dd"),
              tenant_id: tenant?.id || null,
            },
            { onConflict: "expense_id,ano_mes" }
          );
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("accounting_expenses")
          .update({ status: "pago", data_pagamento: format(new Date(), "yyyy-MM-dd") })
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Despesa marcada como paga");
      invalidateExpenses();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar"),
  });

  const revertExpensePaid = useMutation({
    mutationFn: async (id: string) => {
      const tpl = fixedTemplates.find((t) => t.id === id);
      if (tpl) {
        const { error } = await (supabase as any)
          .from("accounting_expense_monthly_payments")
          .delete()
          .eq("expense_id", id)
          .eq("ano_mes", refMonth);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("accounting_expenses")
          .update({ status: "pendente", data_pagamento: null })
          .eq("id", id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("Despesa revertida");
      invalidateExpenses();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao reverter"),
  });

  const deleteExpense = useMutation({
    mutationFn: async (id: string) => {
      const tpl = fixedTemplates.find((t) => t.id === id);
      if (tpl) {
        await (supabase as any)
          .from("accounting_expense_monthly_payments")
          .delete()
          .eq("expense_id", id);
      }
      const { error } = await supabase
        .from("accounting_expenses")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Despesa excluída");
      invalidateExpenses();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao excluir"),
  });



  const createExpense = useMutation({
    mutationFn: async () => {
      const parsed = expenseSchema.safeParse({
        descricao: form.descricao,
        categoria: form.categoria,
        valor: Number(form.valor),
        data_vencimento: form.data_vencimento,
        fornecedor: form.fornecedor,
        forma_pagamento: form.forma_pagamento,
        observacao: form.observacao,
        recorrente: form.recorrente,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.errors[0]?.message || "Dados inválidos");
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Não autenticado");
      const { error } = await supabase.from("accounting_expenses").insert({
        descricao: parsed.data.descricao,
        categoria: parsed.data.categoria,
        valor: parsed.data.valor,
        data_vencimento: parsed.data.data_vencimento,
        fornecedor: parsed.data.fornecedor || null,
        forma_pagamento: parsed.data.forma_pagamento || null,
        observacao: parsed.data.observacao || null,
        recorrente: parsed.data.recorrente || false,
        status: "pendente",
        tenant_id: tenant?.id || null,
        created_by: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Despesa criada");
      setCreateOpen(false);
      setForm({
        descricao: "",
        categoria: "Outros",
        valor: "",
        data_vencimento: format(new Date(), "yyyy-MM-dd"),
        fornecedor: "",
        forma_pagamento: "",
        observacao: "",
        recorrente: false,
      });
      invalidateExpenses();

    },
    onError: (e: any) => toast.error(e.message || "Erro ao criar despesa"),
  });

  const markIncomeReceived = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("accounting_income")
        .update({ status: "pago", data_recebimento: format(new Date(), "yyyy-MM-dd") })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Receita marcada como recebida");
      qc.invalidateQueries({ queryKey: ["gfi-incomes"] });
      qc.invalidateQueries({ queryKey: ["gfi-trend"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar"),
  });

  const revertIncomeReceived = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("accounting_income")
        .update({ status: "pendente", data_recebimento: null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Receita revertida");
      qc.invalidateQueries({ queryKey: ["gfi-incomes"] });
      qc.invalidateQueries({ queryKey: ["gfi-trend"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao reverter"),
  });


  const createIncome = useMutation({
    mutationFn: async () => {
      const parsed = incomeSchema.safeParse({
        descricao: form.descricao,
        categoria: form.categoria,
        valor: Number(form.valor),
        data_vencimento: form.data_vencimento,
        forma_pagamento: form.forma_pagamento,
        observacao: form.observacao,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.errors[0]?.message || "Dados inválidos");
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Não autenticado");
      const { error } = await supabase.from("accounting_income").insert({
        descricao: parsed.data.descricao,
        categoria: parsed.data.categoria,
        valor: parsed.data.valor,
        data_vencimento: parsed.data.data_vencimento,
        forma_pagamento: parsed.data.forma_pagamento || null,
        observacao: parsed.data.observacao || null,
        status: "pendente",
        tenant_id: tenant?.id || null,
        created_by: user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Receita criada");
      setCreateOpen(false);
      setForm({
        descricao: "",
        categoria: "Outros",
        valor: "",
        data_vencimento: format(new Date(), "yyyy-MM-dd"),
        fornecedor: "",
        forma_pagamento: "",
        observacao: "",
        recorrente: false,
      });
      qc.invalidateQueries({ queryKey: ["gfi-incomes"] });
      qc.invalidateQueries({ queryKey: ["gfi-trend"] });
    },
    onError: (e: any) => toast.error(e.message || "Erro ao criar receita"),
  });

  if (!allowed) {
    return (
      <div className="p-8">
        <h2 className="text-xl font-semibold">Acesso negado</h2>
        <p className="text-muted-foreground mt-2">
          Você não tem permissão para acessar a Gestão Financeira Interna.
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header flat */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-border pb-5">
        <div />
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setRefMonth(format(subMonths(refDate, 1), "yyyy-MM"))}
            aria-label="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Input
            type="month"
            value={refMonth}
            onChange={(e) => setRefMonth(e.target.value)}
            className="w-[160px]"
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setRefMonth(format(addMonths(refDate, 1), "yyyy-MM"))}
            aria-label="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Tabs defaultValue="lancamentos" className="space-y-6">
        <ReorderableTabsList groupKey="GestaoFinanceiraInterna" className="bg-muted/50 p-1">
          <TabsTrigger value="resumo">Indicadores & Dashboard</TabsTrigger>
          <TabsTrigger value="lancamentos">Lançamentos Financeiros</TabsTrigger>
          <TabsTrigger value="certificados">Certificados Digitais</TabsTrigger>
        </ReorderableTabsList>

        <TabsContent value="resumo" className="space-y-8 animate-in fade-in duration-500">
          {/* KPIs flat (sem cards arredondados) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Kpi
              icon={<Building2 className="h-4 w-4 text-blue-500" />}
              label="Empresas clientes"
              value={String(companies.length)}
              sub={`${honRows.length} com honorário ativo`}
            />
            <Kpi
              icon={<ArrowUpCircle className="h-4 w-4 text-emerald-500" />}
              label="A receber (mês)"
              value={formatBRL(totalReceber)}
              sub={`${honRows.length} clientes ativos`}
            />
            <Kpi
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              label="Recebido"
              value={formatBRL(recebido)}
              sub={`${honRows.filter((r) => r.status === "pago").length} pagamentos`}
              accent="emerald"
            />
            <Kpi
              icon={<AlertCircle className="h-4 w-4 text-red-500" />}
              label="Vencidos a receber"
              value={formatBRL(vencidoReceber)}
              sub={`${honRows.filter((r) => r.status === "vencido").length} em atraso`}
              accent="red"
            />
            <Kpi
              icon={<Clock className="h-4 w-4 text-amber-500" />}
              label="Pendentes a receber"
              value={formatBRL(pendenteReceber)}
              sub={`A receber menos recebidos`}
              accent="amber"
            />
            <Kpi
              icon={<ArrowDownCircle className="h-4 w-4 text-red-500" />}
              label="Despesas (mês)"
              value={formatBRL(totalDespesas)}
              sub={`${expenses.length} lançamentos`}
            />
            <Kpi
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              label="Despesas pagas"
              value={formatBRL(pagasDespesas)}
              accent="emerald"
            />
            <Kpi
              icon={<AlertCircle className="h-4 w-4 text-red-500" />}
              label="Despesas vencidas"
              value={formatBRL(vencidasDespesas)}
              accent="red"
            />
            <Kpi
              icon={lucro >= 0 ? <TrendingUp className="h-4 w-4 text-emerald-500" /> : <TrendingDown className="h-4 w-4 text-red-500" />}
              label="Lucro"
              value={formatBRL(lucro)}
              sub={`Recebidos menos despesas pagas`}
              accent={lucro >= 0 ? "emerald" : "red"}
            />

          </div>

          {/* Trend chart */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <h2 className="text-lg font-semibold">Evolução Financeira (6 meses)</h2>
              <div className="flex gap-4 text-xs font-medium">
                <span className="flex items-center gap-1"><div className="h-2 w-2 bg-emerald-500 rounded-full" /> Receitas</span>
                <span className="flex items-center gap-1"><div className="h-2 w-2 bg-red-500 rounded-full" /> Despesas</span>
                <span className="flex items-center gap-1"><div className="h-2 w-2 bg-primary rounded-full" /> Saldo Líquido</span>
              </div>
            </div>
            <div className="h-[320px] w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis 
                    dataKey="label" 
                    stroke="hsl(var(--muted-foreground))" 
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    stroke="hsl(var(--muted-foreground))" 
                    tickFormatter={(v) => `R$ ${(v / 1000).toFixed(0)}k`} 
                    tick={{ fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RTooltip
                    formatter={(v: number) => formatBRL(v)}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                    }}
                  />
                  <Legend verticalAlign="top" height={36}/>
                  <Bar dataKey="receber" name="Total Recebido" fill="hsl(142 71% 45%)" radius={[4, 4, 0, 0]} barSize={40} />
                  <Bar dataKey="despesas" name="Total Pago" fill="hsl(0 84% 60%)" radius={[4, 4, 0, 0]} barSize={40} />
                  <Line 
                    type="monotone" 
                    dataKey="saldo" 
                    name="Saldo Líquido" 
                    stroke="hsl(var(--primary))" 
                    strokeWidth={3}
                    dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 2, stroke: "hsl(var(--background))" }}
                    activeDot={{ r: 6, strokeWidth: 0 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="lancamentos" className="space-y-4 animate-in fade-in duration-500">
          <Tabs defaultValue="honorarios" className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-border pb-3">
              <ReorderableTabsList groupKey="GestaoFinanceiraInterna_2" className="bg-transparent p-0 h-auto gap-6 border-0">
                <TabsTrigger
                  value="honorarios"
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 py-2"
                >
                  Honorários a receber
                </TabsTrigger>
                <TabsTrigger
                  value="despesas"
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 py-2"
                >
                  Despesas internas
                </TabsTrigger>
                <TabsTrigger
                  value="receitas"
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 py-2"
                >
                  Receitas eventuais
                </TabsTrigger>
              </ReorderableTabsList>
              <div className="flex gap-2 items-center">
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 w-[220px]"
                  />
                </div>
                <Select value={statusFilter} onValueChange={(v: any) => setStatusFilter(v)}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="pendente">Pendentes</SelectItem>
                    <SelectItem value="vencido">Vencidos</SelectItem>
                    <SelectItem value="pago">Pagos</SelectItem>
                  </SelectContent>
                </Select>
                
                <div className="flex items-center gap-1.5 border-l pl-2 ml-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCreateType("expense");
                      setForm((f) => ({ ...f, recorrente: true }));
                      setCreateOpen(true);
                    }}
                    className="gap-1 h-8"
                  >
                    <Plus className="h-3 w-3" /> Despesa Fixa
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCreateType("expense");
                      setForm((f) => ({ ...f, recorrente: false }));
                      setCreateOpen(true);
                    }}
                    className="gap-1 h-8"
                  >
                    <Plus className="h-3 w-3" /> Despesa Var.
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setCreateType("income");
                      setForm((f) => ({ ...f, categoria: "Outros" }));
                      setCreateOpen(true);
                    }}
                    className="gap-1 h-8 bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Plus className="h-3 w-3" /> Nova Receita
                  </Button>
                </div>
              </div>
            </div>

        <TabsContent value="honorarios" className="m-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left border-b border-border">
                <tr className="text-muted-foreground">
                  <th className="py-2.5 px-3 font-medium">Empresa</th>
                  <th className="py-2.5 px-3 font-medium">Plano</th>
                  <th className="py-2.5 px-3 font-medium">Vencimento</th>
                  <th className="py-2.5 px-3 font-medium text-right">Valor</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredHon.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      Nenhum honorário no período/filtro.
                    </td>
                  </tr>
                )}
                {filteredHon.map((row) => (
                  <tr key={row.company.id} className="border-b border-border/60 hover:bg-muted/30">
                    <td className="py-2.5 px-3">
                      <div className="font-medium">{row.company.razao_social}</div>
                      {row.company.nome_fantasia && (
                        <div className="text-xs text-muted-foreground">{row.company.nome_fantasia}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {row.company.plano_nome || "-"}
                    </td>
                    <td className="py-2.5 px-3">
                      {format(parseISO(row.venc), "dd/MM/yyyy", { locale: ptBR })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold">{formatBRL(row.valor)}</td>
                    <td className="py-2.5 px-3">{statusBadge(row.status)}</td>
                    <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 w-8 p-0"
                            onClick={() => {
                              setEditingHon(row);
                              setHonForm({
                                valor: String(row.valor),
                                dia_vencimento: String(row.company.dia_vencimento_honorario || 10),
                                plano_nome: row.company.plano_nome || "",
                                cliente_desde: row.company.cliente_desde || "",
                                whatsapp_template: row.company.whatsapp_cobranca_template || "",
                              });
                              setEditHonOpen(true);
                            }}
                            title="Editar configurações de cobrança"
                          >
                            <Calendar className="h-4 w-4" />
                          </Button>

                          {row.status !== "pago" && row.company.telefone && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-emerald-600 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700 h-8 w-8 p-0"
                              title="Cobrar via WhatsApp"
                              onClick={() => {
                                const phone = row.company.telefone?.replace(/\D/g, "");
                                const name = row.company.nome_fantasia || row.company.razao_social;
                                const value = formatBRL(row.valor);
                                const defaultMsg = `Olá ${name}, você ainda não pagou essa dívida: Honorário mensal no valor de ${value}.`;
                                
                                let msg = row.company.whatsapp_cobranca_template || defaultMsg;
                                // Substituições básicas
                                msg = msg.replace(/\{nome\}/gi, name);
                                msg = msg.replace(/\{valor\}/gi, value);
                                msg = msg.replace(/\{vencimento\}/gi, format(parseISO(row.venc), "dd/MM/yyyy"));

                                const encodedMsg = encodeURIComponent(msg);
                                window.open(`https://wa.me/55${phone}?text=${encodedMsg}`, "_blank");
                              }}
                            >
                              <MessageCircle className="h-4 w-4" />
                            </Button>
                          )}
                        
                        {row.status !== "pago" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => markReceived.mutate(row)}
                            disabled={markReceived.isPending}
                          >
                            Marcar pago
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => revertReceived.mutate(row)}
                            disabled={revertReceived.isPending || !row.receivableId}
                          >
                            Reverter
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              {filteredHon.length > 0 && (
                <tfoot className="border-t border-border">
                  <tr>
                    <td colSpan={3} className="py-3 px-3 text-right text-muted-foreground font-medium">
                      Total filtrado
                    </td>
                    <td className="py-3 px-3 text-right font-bold">
                      {formatBRL(filteredHon.reduce((s, r) => s + r.valor, 0))}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </TabsContent>

        <TabsContent value="despesas" className="m-0">
          <Tabs defaultValue="fixas" className="w-full">
            <ReorderableTabsList groupKey="GestaoFinanceiraInterna_3" className="bg-transparent border-b border-border rounded-none h-auto p-0 gap-4 w-full justify-start px-3 pt-2">
              <TabsTrigger
                value="fixas"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 py-2 text-xs"
              >
                Fixas ({expenses.filter((e) => e.recorrente).length}) · {formatBRL(expenses.filter((e) => e.recorrente).reduce((s, e) => s + Number(e.valor), 0))}
              </TabsTrigger>
              <TabsTrigger
                value="variaveis"
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-1 py-2 text-xs"
              >
                Variáveis ({expenses.filter((e) => !e.recorrente).length}) · {formatBRL(expenses.filter((e) => !e.recorrente).reduce((s, e) => s + Number(e.valor), 0))}
              </TabsTrigger>
            </ReorderableTabsList>

            {(["fixas", "variaveis"] as const).map((sub) => {
              const rows = filteredExp.filter((e) =>
                sub === "fixas" ? !!e.recorrente : !e.recorrente
              );
              return (
                <TabsContent key={sub} value={sub} className="m-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-left border-b border-border">
                        <tr className="text-muted-foreground">
                          <th className="py-2.5 px-3 font-medium">Descrição</th>
                          <th className="py-2.5 px-3 font-medium">Categoria</th>
                          <th className="py-2.5 px-3 font-medium">Fornecedor</th>
                          <th className="py-2.5 px-3 font-medium">Vencimento</th>
                          <th className="py-2.5 px-3 font-medium text-right">Valor</th>
                          <th className="py-2.5 px-3 font-medium">Status</th>
                          <th className="py-2.5 px-3 font-medium text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loadingExp && (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-muted-foreground">
                              Carregando...
                            </td>
                          </tr>
                        )}
                        {!loadingExp && rows.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-muted-foreground">
                              Nenhuma despesa {sub === "fixas" ? "fixa" : "variável"} no período/filtro.
                            </td>
                          </tr>
                        )}
                        {rows.map((e) => {
                          const s: Status =
                            e.status === "pago"
                              ? "pago"
                              : isBefore(parseISO(e.data_vencimento), today)
                              ? "vencido"
                              : "pendente";
                          return (
                            <tr key={e.id} className="border-b border-border/60 hover:bg-muted/30">
                              <td className="py-2.5 px-3 font-medium">{e.descricao}</td>
                              <td className="py-2.5 px-3 text-muted-foreground">{e.categoria}</td>
                              <td className="py-2.5 px-3 text-muted-foreground">{e.fornecedor || "-"}</td>
                              <td className="py-2.5 px-3">
                                {format(parseISO(e.data_vencimento), "dd/MM/yyyy", { locale: ptBR })}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold">{formatBRL(Number(e.valor))}</td>
                              <td className="py-2.5 px-3">{statusBadge(s)}</td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  {s !== "pago" ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => markExpensePaid.mutate(e.id)}
                                      disabled={markExpensePaid.isPending}
                                    >
                                      Marcar paga
                                    </Button>
                                  ) : (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => revertExpensePaid.mutate(e.id)}
                                      disabled={revertExpensePaid.isPending}
                                    >
                                      Reverter
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      if (confirm(`Excluir despesa "${e.descricao}"?`)) {
                                        deleteExpense.mutate(e.id);
                                      }
                                    }}
                                    disabled={deleteExpense.isPending}
                                    title="Excluir despesa"
                                  >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      {rows.length > 0 && (
                        <tfoot className="border-t border-border">
                          <tr>
                            <td colSpan={4} className="py-3 px-3 text-right text-muted-foreground font-medium">
                              Total filtrado ({sub === "fixas" ? "fixas" : "variáveis"})
                            </td>
                            <td className="py-3 px-3 text-right font-bold">
                              {formatBRL(rows.reduce((s, e) => s + Number(e.valor), 0))}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </TabsContent>

        <TabsContent value="receitas" className="m-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left border-b border-border">
                <tr className="text-muted-foreground">
                  <th className="py-2.5 px-3 font-medium">Descrição</th>
                  <th className="py-2.5 px-3 font-medium">Categoria</th>
                  <th className="py-2.5 px-3 font-medium">Vencimento</th>
                  <th className="py-2.5 px-3 font-medium text-right">Valor</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {loadingInc && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      Carregando...
                    </td>
                  </tr>
                )}
                {!loadingInc && filteredInc.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      Nenhuma receita eventual no período/filtro.
                    </td>
                  </tr>
                )}
                {filteredInc.map((e) => {
                  const s: Status =
                    e.status === "pago"
                      ? "pago"
                      : isBefore(parseISO(e.data_vencimento), today)
                      ? "vencido"
                      : "pendente";
                  return (
                    <tr key={e.id} className="border-b border-border/60 hover:bg-muted/30">
                      <td className="py-2.5 px-3 font-medium">{e.descricao}</td>
                      <td className="py-2.5 px-3 text-muted-foreground">{e.categoria}</td>
                      <td className="py-2.5 px-3">
                        {format(parseISO(e.data_vencimento), "dd/MM/yyyy", { locale: ptBR })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">{formatBRL(Number(e.valor))}</td>
                      <td className="py-2.5 px-3">{statusBadge(s)}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {s !== "pago" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => markIncomeReceived.mutate(e.id)}
                              disabled={markIncomeReceived.isPending}
                            >
                              Marcar recebida
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => revertIncomeReceived.mutate(e.id)}
                              disabled={revertIncomeReceived.isPending}
                            >
                              Reverter
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {filteredInc.length > 0 && (
                <tfoot className="border-t border-border">
                  <tr>
                    <td colSpan={3} className="py-3 px-3 text-right text-muted-foreground font-medium">
                      Total filtrado
                    </td>
                    <td className="py-3 px-3 text-right font-bold">
                      {formatBRL(filteredInc.reduce((s, e) => s + Number(e.valor), 0))}
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </TabsContent>
      </Tabs>
    </TabsContent>

    <TabsContent value="certificados" className="space-y-4 animate-in fade-in duration-500">
      <GerenciadorCertificados />
    </TabsContent>
  </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {createType === "expense" ? "Nova despesa interna" : "Nova receita eventual"}
            </DialogTitle>
            <DialogDescription>
              {createType === "expense" 
                ? "Cadastre uma despesa do escritório." 
                : "Cadastre uma receita que surgiu eventualmente (serviço avulso, consultoria, etc)."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid gap-1.5">
              <Label htmlFor="desc">Descrição *</Label>
              <Input
                id="desc"
                maxLength={200}
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                placeholder={createType === "expense" ? "Ex.: Aluguel sala 302" : "Ex.: Consultoria técnica avulsa"}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Categoria *</Label>
                <Select value={form.categoria} onValueChange={(v) => setForm({ ...form, categoria: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(createType === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="valor">Valor (R$) *</Label>
                <Input
                  id="valor"
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.valor}
                  onChange={(e) => setForm({ ...form, valor: e.target.value })}
                  placeholder="0,00"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="venc">Data *</Label>
                <Input
                  id="venc"
                  type="date"
                  value={form.data_vencimento}
                  onChange={(e) => setForm({ ...form, data_vencimento: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="forma">Forma de pagamento</Label>
                <Input
                  id="forma"
                  maxLength={40}
                  value={form.forma_pagamento}
                  onChange={(e) => setForm({ ...form, forma_pagamento: e.target.value })}
                  placeholder="Pix, Boleto..."
                />
              </div>
            </div>
            {createType === "expense" && (
              <div className="grid gap-1.5">
                <Label htmlFor="forn">Fornecedor</Label>
                <Input
                  id="forn"
                  maxLength={150}
                  value={form.fornecedor}
                  onChange={(e) => setForm({ ...form, fornecedor: e.target.value })}
                />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="obs">Observação</Label>
              <Textarea
                id="obs"
                maxLength={500}
                rows={2}
                value={form.observacao}
                onChange={(e) => setForm({ ...form, observacao: e.target.value })}
              />
            </div>
            {createType === "expense" && (
              <div className="grid gap-1.5 border-t border-border pt-3">
                <Label>Tipo de despesa *</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={form.recorrente ? "default" : "outline"}
                    onClick={() => setForm({ ...form, recorrente: true })}
                    className="w-full"
                  >
                    Fixa (recorrente)
                  </Button>
                  <Button
                    type="button"
                    variant={!form.recorrente ? "default" : "outline"}
                    onClick={() => setForm({ ...form, recorrente: false })}
                    className="w-full"
                  >
                    Variável (pontual)
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Fixas se repetem todo mês (aluguel, internet). Variáveis são pontuais (compra avulsa, evento).
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
            <Button 
              onClick={() => createType === "expense" ? createExpense.mutate() : createIncome.mutate()} 
              disabled={createExpense.isPending || createIncome.isPending}
            >
              {(createExpense.isPending || createIncome.isPending) ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editHonOpen} onOpenChange={setEditHonOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Configurar Cobrança</DialogTitle>
            <DialogDescription>
              {editingHon?.company.razao_social}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-1.5">
                <Label>Valor do Plano</Label>
                <Input
                  type="number"
                  value={honForm.valor}
                  onChange={(e) => setHonForm({ ...honForm, valor: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Dia Vencimento</Label>
                <Input
                  type="number"
                  min={1}
                  max={28}
                  value={honForm.dia_vencimento}
                  onChange={(e) => setHonForm({ ...honForm, dia_vencimento: e.target.value })}
                />
              </div>
            </div>
            
            <div className="grid gap-1.5">
              <Label>Nome do Plano</Label>
              <Input
                value={honForm.plano_nome}
                onChange={(e) => setHonForm({ ...honForm, plano_nome: e.target.value })}
              />
            </div>

            <div className="grid gap-1.5">
              <Label>Cobrar a partir de (Cliente desde)</Label>
              <Input
                type="date"
                value={honForm.cliente_desde}
                onChange={(e) => setHonForm({ ...honForm, cliente_desde: e.target.value })}
              />
              <p className="text-[10px] text-muted-foreground uppercase">
                O sistema só gerará cobranças a partir do mês desta data.
              </p>
            </div>

            <div className="grid gap-1.5">
              <Label>Texto WhatsApp Personalizado</Label>
              <Textarea
                rows={4}
                value={honForm.whatsapp_template}
                onChange={(e) => setHonForm({ ...honForm, whatsapp_template: e.target.value })}
                placeholder="Ex: Olá {nome}, seu honorário de {valor} vence dia {vencimento}."
              />
              <div className="flex flex-wrap gap-2 mt-1">
                {["{nome}", "{valor}", "{vencimento}"].map(tag => (
                  <Badge 
                    key={tag} 
                    variant="secondary" 
                    className="cursor-pointer text-[10px]"
                    onClick={() => setHonForm({ ...honForm, whatsapp_template: honForm.whatsapp_template + tag })}
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditHonOpen(false)}>Cancelar</Button>
            <Button 
              onClick={() => {
                if (!editingHon) return;
                updateHonSettings.mutate({
                  companyId: editingHon.company.id,
                  valor: Number(honForm.valor),
                  venc: Number(honForm.dia_vencimento),
                  plano: honForm.plano_nome,
                  desde: honForm.cliente_desde || null,
                  whatsapp_template: honForm.whatsapp_template || null,
                });
              }}
              disabled={updateHonSettings.isPending}
            >
              {updateHonSettings.isPending ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  accent?: "emerald" | "red" | "amber";
}) {
  const accentClass =
    accent === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : accent === "red"
      ? "text-red-600 dark:text-red-400"
      : accent === "amber"
      ? "text-amber-600 dark:text-amber-400"
      : "text-foreground";
      
  return (
    <Card className="border-none shadow-sm bg-muted/20">
      <CardContent className="p-4 flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-xs uppercase tracking-wider text-muted-foreground font-semibold">
          <span>{label}</span>
          {icon}
        </div>
        <div className={`text-xl lg:text-2xl font-bold tracking-tight ${accentClass}`}>{value}</div>
        {sub && <div className="text-[10px] text-muted-foreground font-medium uppercase">{sub}</div>}
      </CardContent>
    </Card>
  );
}
