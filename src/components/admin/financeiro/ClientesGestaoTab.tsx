import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { CustomerIrregularitiesPanel } from "@/components/cliente/CustomerIrregularitiesPanel";
import { useCustomerIrregularities } from "@/hooks/useCustomerIrregularities";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, parseISO, isBefore, differenceInDays, addMonths } from "date-fns";
import { useTenant } from "@/contexts/TenantContext";
import { ptBR } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Users,
  CheckCircle,
  AlertTriangle,
  Clock,
  Plus,
  Edit,
  Eye,
  Receipt,
  Search,
  Filter,
  Calendar,
  Mail,
  Phone,
  Building2,
  Banknote,
  History,
  RefreshCw,
  MessageSquare,
  FileText,
  CreditCard,
  Send,
  Bell,
  Check,
  X,
  DollarSign,
  CalendarDays,
  Percent,
  AlertCircle,
  MessageCircle,
} from "lucide-react";

interface ClientesGestaoTabProps {
  selectedMonth: string;
}

interface Company {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  status: string;
  valor_plano: number | null;
  dia_vencimento_honorario: number | null;
  email: string | null;
  telefone: string | null;
  plano_nome: string | null;
  observacoes: string | null;
}

interface Income {
  id: string;
  company_id: string | null;
  descricao: string;
  categoria: string;
  valor: number;
  data_vencimento: string;
  data_recebimento: string | null;
  status: string;
  referencia: string | null;
}

type InvoiceGroup = {
  key: string;
  referencia: string;
  descricao: string;
  valor: number;
  data_vencimento: string;
  data_recebimento: string | null;
  status: "recebido" | "pendente";
  ids: string[];
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const getInitials = (name: string) => {
  return name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
};

const getAvatarColor = (name: string) => {
  const colors = [
    "bg-purple-500",
    "bg-blue-500",
    "bg-green-500",
    "bg-orange-500",
    "bg-pink-500",
    "bg-indigo-500",
    "bg-teal-500",
    "bg-red-500",
  ];
  const index = name.charCodeAt(0) % colors.length;
  return colors[index];
};

export default function ClientesGestaoTab({ selectedMonth }: ClientesGestaoTabProps) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = usePersistentFilter("ClientesGestaoTab:searchTerm", "");
  const [filterStatus, setFilterStatus] = usePersistentFilter<string>("ClientesGestaoTab:filterStatus", "all");
  const [selectedClient, setSelectedClient] = useState<any | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isRenewOpen, setIsRenewOpen] = useState(false);
  const [isNotifyOpen, setIsNotifyOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isNewChargeOpen, setIsNewChargeOpen] = useState(false);

  // Form states
  const [editForm, setEditForm] = useState({
    valor_plano: "",
    dia_vencimento_honorario: "",
    plano_nome: "",
    observacoes: "",
    email: "",
    telefone: "",
    // Novos campos
    usuario: "",
    senha: "",
    data_aniversario: "",
    mensagem_aniversario: "",
    vencimento_fixo: false,
    valor_desconto: "",
    tipo_desconto: "nenhum" as "nenhum" | "uma_vez" | "recorrente" | "por_meses",
    personalizar_cobrancas: false,
    nao_enviar_lembretes: false,
    lembrete_5_dias: true,
    lembrete_3_dias: true,
    lembrete_dia: true,
    lembrete_1_dia_apos: true,
    lembrete_20_dias: false,
  });

  const [renewForm, setRenewForm] = useState({
    nova_data: "",
    status_fatura: "pendente",
    mensagem: "",
  });

  const [chargeForm, setChargeForm] = useState({
    company_id: "",
    descricao: "",
    valor: "",
    data_vencimento: "",
    referencia: selectedMonth,
  });

  const competenciaDate = parseISO(`${selectedMonth}-01`);
  const startDate = format(startOfMonth(competenciaDate), "yyyy-MM-dd");
  const endDate = format(endOfMonth(competenciaDate), "yyyy-MM-dd");

  // Buscar empresas
  const { data: companies = [], refetch: refetchCompanies } = useQuery({
    queryKey: ["companies-gestao-full"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, status, valor_plano, dia_vencimento_honorario, email, telefone, plano_nome, observacoes")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data as Company[];
    },
  });

  // Buscar receitas do mês
  const { data: income = [] } = useQuery({
    queryKey: ["accounting-income-clients", selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_income")
        .select("*")
        .gte("data_vencimento", startDate)
        .lte("data_vencimento", endDate)
        .order("data_vencimento");
      if (error) throw error;
      return data as Income[];
    },
  });

  // Buscar histórico de receitas
  const { data: incomeHistory = [] } = useQuery({
    queryKey: ["accounting-income-history-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("accounting_income")
        .select("*")
        .order("data_vencimento", { ascending: false });
      if (error) throw error;
      return data as Income[];
    },
  });

  // Mutations
  const updateCompany = useMutation({
    mutationFn: async (data: Partial<Company> & { id: string }) => {
      const { id, ...updates } = data;
      const { error } = await supabase.from("companies").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      refetchCompanies();
      setIsEditOpen(false);
      toast.success("Cliente atualizado com sucesso!");
    },
  });

  const updateIncomeStatus = useMutation({
    mutationFn: async ({
      id,
      status,
      data_recebimento,
    }: {
      id: string;
      status: string;
      data_recebimento?: string;
    }) => {
      const { error } = await supabase
        .from("accounting_income")
        .update({ status, data_recebimento: data_recebimento || null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      // Invalidar todas as queries relacionadas a receitas para atualizar dashboard e listas
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income", selectedMonth] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income-clients"] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income-history-all"] });
      queryClient.invalidateQueries({ queryKey: ["historical-income"] });
      toast.success("Status atualizado!");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível atualizar o status");
    },
  });

  // Ação rápida: marcar TODAS as cobranças pendentes do cliente no mês como recebidas
  // (evita a sensação de "não atualizou" quando existem cobranças duplicadas no mês)
  const markClientMonthAsPaid = useMutation({
    mutationFn: async ({ ids }: { ids: string[] }) => {
      if (!ids.length) return;
      const { error } = await supabase
        .from("accounting_income")
        .update({ status: "recebido", data_recebimento: format(new Date(), "yyyy-MM-dd") })
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income", selectedMonth] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income-clients", selectedMonth] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income-history-all"] });
      queryClient.invalidateQueries({ queryKey: ["historical-income"] });
      toast.success("Cobrança(s) marcada(s) como paga(s)!");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Não foi possível marcar como pago");
    },
  });

  const addChargeMutation = useMutation({
    mutationFn: async (data: typeof chargeForm) => {
      // Evitar duplicidade (honorários) por mês/cliente
      if (data.company_id && data.referencia) {
        const { data: existing } = await supabase
          .from("accounting_income")
          .select("id")
          .eq("company_id", data.company_id)
          .eq("referencia", data.referencia)
          .eq("categoria", "honorarios")
          .limit(1);

        if (existing && existing.length > 0) {
          throw new Error("Já existe cobrança de honorários para este mês.");
        }
      }

      const { error } = await supabase.from("accounting_income").insert({
        company_id: data.company_id || null,
        descricao: data.descricao,
        categoria: "honorarios",
        valor: parseFloat(data.valor),
        data_vencimento: data.data_vencimento,
        referencia: data.referencia || null,
        status: "pendente",
        tenant_id: tenant?.id || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income-clients"] });
      setIsNewChargeOpen(false);
      toast.success("Cobrança gerada com sucesso!");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao gerar cobrança");
    },
  });

  // Geração automática de cobranças ao carregar o mês
  const { data: autoGenerated } = useQuery({
    queryKey: ["auto-generate-charges", selectedMonth, companies.length],
    queryFn: async () => {
      if (companies.length === 0) return { generated: 0 };

      // Verificar quais empresas já têm cobrança para este mês
      const companiesWithPlan = companies.filter((c) => c.valor_plano && c.dia_vencimento_honorario);
      
      if (companiesWithPlan.length === 0) return { generated: 0 };

      // Buscar cobranças existentes para o mês
      const { data: existingCharges } = await supabase
        .from("accounting_income")
        .select("company_id")
        .eq("referencia", selectedMonth)
        .eq("categoria", "honorarios");

      const existingCompanyIds = new Set((existingCharges || []).map((c) => c.company_id));

      // Filtrar empresas que ainda não têm cobrança
      const companiesToCharge = companiesWithPlan.filter((c) => !existingCompanyIds.has(c.id));

      if (companiesToCharge.length === 0) return { generated: 0 };

      const charges = companiesToCharge.map((c) => {
        const dueDay = c.dia_vencimento_honorario!;
        const dueDate = new Date(competenciaDate.getFullYear(), competenciaDate.getMonth(), dueDay);
        return {
          company_id: c.id,
          descricao: `Honorários ${format(competenciaDate, "MMMM/yyyy", { locale: ptBR })}`,
          categoria: "honorarios",
          valor: c.valor_plano,
          data_vencimento: format(dueDate, "yyyy-MM-dd"),
          referencia: selectedMonth,
          status: "pendente",
          tenant_id: tenant?.id || null,
        };
      });

      const { error } = await supabase.from("accounting_income").insert(charges as any);
      if (error) throw error;

      // Invalidar queries para atualizar a lista
      queryClient.invalidateQueries({ queryKey: ["accounting-income"] });
      queryClient.invalidateQueries({ queryKey: ["accounting-income-clients"] });

      if (charges.length > 0) {
        toast.success(`${charges.length} cobrança(s) gerada(s) automaticamente`);
      }

      return { generated: charges.length };
    },
    enabled: companies.length > 0,
    staleTime: 60000, // Evitar regeneração por 1 minuto
  });

  // Calcular status de pagamento por cliente
  const clientPaymentStatus = useMemo(() => {
    const today = new Date();
    return companies.map((company) => {
      const clientIncome = income.filter((i) => i.company_id === company.id);
      const pendingIncome = clientIncome.filter((i) => i.status === "pendente");
      const paidIncome = clientIncome.filter((i) => i.status === "recebido");
      const overdueIncome = pendingIncome.filter((i) =>
        isBefore(new Date(i.data_vencimento), today)
      );

      const totalExpected = clientIncome.reduce((acc, i) => acc + i.valor, 0);
      const totalPaid = paidIncome.reduce((acc, i) => acc + i.valor, 0);

      // Calcular próximo vencimento e dias
      const nextDue = pendingIncome.sort(
        (a, b) => new Date(a.data_vencimento).getTime() - new Date(b.data_vencimento).getTime()
      )[0];

      let daysRemaining = 0;
      let dueDate = null;
      if (nextDue) {
        dueDate = new Date(nextDue.data_vencimento);
        daysRemaining = differenceInDays(dueDate, today);
      }

      // Histórico
      const historyForClient = incomeHistory.filter((i) => i.company_id === company.id);
      const invoiceCount = historyForClient.length;

      let status: "em_dia" | "pendente" | "vencido" | "sem_cobranca" = "sem_cobranca";
      if (clientIncome.length > 0) {
        if (overdueIncome.length > 0) {
          status = "vencido";
        } else if (pendingIncome.length > 0) {
          status = "pendente";
        } else {
          status = "em_dia";
        }
      }

      return {
        ...company,
        clientIncome,
        pendingIncome,
        paidIncome,
        overdueIncome,
        totalExpected,
        totalPaid,
        daysRemaining,
        dueDate,
        invoiceCount,
        status,
        nextDue,
      };
    });
  }, [companies, income, incomeHistory]);

  // Filtrar clientes — busca em qualquer informação do cliente (nome, fantasia, CNPJ, telefone, e-mail, plano, status, observações...)
  const filteredClients = useMemo(() => {
    const normalize = (value?: string | null) =>
      (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const onlyDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");
    const statusLabels: Record<string, string> = {
      em_dia: "em dia",
      pendente: "pendente",
      vencido: "vencido",
      sem_cobranca: "sem cobranca",
    };
    const tokens = normalize(searchTerm).split(" ").filter(Boolean);

    return clientPaymentStatus.filter((client) => {
      const haystack = normalize([
        client.razao_social,
        client.nome_fantasia,
        client.cnpj,
        client.email,
        client.telefone,
        client.plano_nome,
        client.observacoes,
        statusLabels[client.status] || client.status,
        client.valor_plano != null ? formatCurrency(client.valor_plano) : "",
        client.dia_vencimento_honorario != null ? `dia ${client.dia_vencimento_honorario}` : "",
      ].filter(Boolean).join(" "));
      const digitsHaystack = [onlyDigits(client.cnpj), onlyDigits(client.telefone)].join(" ");

      const matchesSearch = tokens.every((t) => {
        if (haystack.includes(t)) return true;
        const d = onlyDigits(t);
        return d.length >= 2 && /^[\d.\-/()+]+$/.test(t) && digitsHaystack.includes(d);
      });

      const matchesFilter = filterStatus === "all" || client.status === filterStatus;

      return matchesSearch && matchesFilter;
    });
  }, [clientPaymentStatus, searchTerm, filterStatus]);

  // Avisos de irregularidades no cadastro dos clientes (CNPJ/telefone inválidos, duplicidades)
  const { irregularities, isLoading: loadingIrregularities } = useCustomerIrregularities(
    undefined,
    useMemo(
      () =>
        clientPaymentStatus.map((c: any) => ({
          id: c.id,
          nome: c.nome_fantasia || c.razao_social,
          cpf_cnpj: c.cnpj,
          telefone: c.telefone,
          email: c.email,
          ativo: true,
        })),
      [clientPaymentStatus],
    ),
  );
  const handleOpenCustomerById = (customerId: string) => {
    const client = clientPaymentStatus.find((c: any) => c.id === customerId);
    if (client) openEditDialog(client);
  };
  const irregularCustomerIds = useMemo(
    () => new Set(irregularities.map((i) => i.customerId).filter((id): id is string => !!id)),
    [irregularities],
  );

  // Estatísticas
  const stats = useMemo(() => {
    const total = clientPaymentStatus.length;
    const emDia = clientPaymentStatus.filter((c) => c.status === "em_dia").length;
    const pendentes = clientPaymentStatus.filter((c) => c.status === "pendente").length;
    const vencidos = clientPaymentStatus.filter((c) => c.status === "vencido").length;

    const totalExpected = clientPaymentStatus.reduce((acc, c) => acc + c.totalExpected, 0);
    const totalPaid = clientPaymentStatus.reduce((acc, c) => acc + c.totalPaid, 0);

    return {
      total,
      emDia,
      pendentes,
      vencidos,
      totalExpected,
      totalPaid,
      percentPaid: totalExpected > 0 ? (totalPaid / totalExpected) * 100 : 0,
    };
  }, [clientPaymentStatus]);

  const openEditDialog = (client: any) => {
    setSelectedClient(client);
    // Obter configurações do cliente (se existir em observacoes como JSON)
    let clientConfig: any = {};
    try {
      if (client.observacoes && client.observacoes.startsWith("{")) {
        clientConfig = JSON.parse(client.observacoes);
      }
    } catch {}
    
    setEditForm({
      valor_plano: client.valor_plano?.toString() || "",
      dia_vencimento_honorario: client.dia_vencimento_honorario?.toString() || "",
      plano_nome: client.plano_nome || "",
      observacoes: clientConfig.observacao_texto || client.observacoes || "",
      email: client.email || "",
      telefone: client.telefone || "",
      usuario: clientConfig.usuario || "",
      senha: clientConfig.senha || "",
      data_aniversario: clientConfig.data_aniversario || "",
      mensagem_aniversario: clientConfig.mensagem_aniversario || "",
      vencimento_fixo: clientConfig.vencimento_fixo || false,
      valor_desconto: clientConfig.valor_desconto?.toString() || "",
      tipo_desconto: clientConfig.tipo_desconto || "nenhum",
      personalizar_cobrancas: clientConfig.personalizar_cobrancas || false,
      nao_enviar_lembretes: clientConfig.nao_enviar_lembretes || false,
      lembrete_5_dias: clientConfig.lembrete_5_dias ?? true,
      lembrete_3_dias: clientConfig.lembrete_3_dias ?? true,
      lembrete_dia: clientConfig.lembrete_dia ?? true,
      lembrete_1_dia_apos: clientConfig.lembrete_1_dia_apos ?? true,
      lembrete_20_dias: clientConfig.lembrete_20_dias || false,
    });
    setIsEditOpen(true);
  };

  const openRenewDialog = (client: any) => {
    setSelectedClient(client);
    const nextMonth = addMonths(new Date(), 1);
    const dueDay = client.dia_vencimento_honorario || 10;
    const newDate = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), dueDay);
    setRenewForm({
      nova_data: format(newDate, "yyyy-MM-dd"),
      status_fatura: "pendente",
      mensagem: "",
    });
    setIsRenewOpen(true);
  };

  const openNewCharge = (client?: any) => {
    if (client) {
      const dueDay = client.dia_vencimento_honorario || 10;
      const dueDate = new Date(competenciaDate.getFullYear(), competenciaDate.getMonth(), dueDay);
      setChargeForm({
        company_id: client.id,
        descricao: `Honorários ${format(competenciaDate, "MMMM/yyyy", { locale: ptBR })}`,
        valor: client.valor_plano?.toString() || "",
        data_vencimento: format(dueDate, "yyyy-MM-dd"),
        referencia: selectedMonth,
      });
    } else {
      setChargeForm({
        company_id: "",
        descricao: "",
        valor: "",
        data_vencimento: "",
        referencia: selectedMonth,
      });
    }
    setIsNewChargeOpen(true);
  };

  const groupedHistoryForSelectedClient = useMemo<InvoiceGroup[]>(() => {
    if (!selectedClient?.id) return [];

    const items = incomeHistory
      .filter((i) => i.company_id === selectedClient.id)
      .map((i) => ({
        ...i,
        referencia_calc: i.referencia || format(new Date(i.data_vencimento), "yyyy-MM"),
      }));

    const map = new Map<string, InvoiceGroup>();

    for (const item of items) {
      const referencia = (item as any).referencia_calc as string;
      const key = `${referencia}|${item.categoria}|${item.descricao}|${item.valor}`;

      const existing = map.get(key);
      const isPaid = item.status === "recebido";

      if (!existing) {
        map.set(key, {
          key,
          referencia,
          descricao: item.descricao,
          valor: item.valor,
          data_vencimento: item.data_vencimento,
          data_recebimento: item.data_recebimento,
          status: isPaid ? "recebido" : "pendente",
          ids: [item.id],
        });
      } else {
        existing.ids.push(item.id);

        // manter o vencimento mais recente (melhor leitura no histórico)
        if (new Date(item.data_vencimento) > new Date(existing.data_vencimento)) {
          existing.data_vencimento = item.data_vencimento;
        }

        if (item.data_recebimento) {
          if (!existing.data_recebimento || new Date(item.data_recebimento) > new Date(existing.data_recebimento)) {
            existing.data_recebimento = item.data_recebimento;
          }
        }

        if (isPaid) existing.status = "recebido";
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.data_vencimento).getTime() - new Date(a.data_vencimento).getTime()
    );
  }, [incomeHistory, selectedClient?.id]);

  const openHistoryDialog = (client: any) => {
    setSelectedClient(client);
    setIsHistoryOpen(true);
  };

  const openNotifyDialog = (client: any) => {
    setSelectedClient(client);
    setIsNotifyOpen(true);
  };

  const handleSaveEdit = () => {
    if (!selectedClient) return;
    
    // Salvar configurações extras como JSON em observacoes
    const configJson = JSON.stringify({
      usuario: editForm.usuario,
      senha: editForm.senha,
      data_aniversario: editForm.data_aniversario,
      mensagem_aniversario: editForm.mensagem_aniversario,
      vencimento_fixo: editForm.vencimento_fixo,
      valor_desconto: editForm.valor_desconto ? parseFloat(editForm.valor_desconto) : null,
      tipo_desconto: editForm.tipo_desconto,
      personalizar_cobrancas: editForm.personalizar_cobrancas,
      nao_enviar_lembretes: editForm.nao_enviar_lembretes,
      lembrete_5_dias: editForm.lembrete_5_dias,
      lembrete_3_dias: editForm.lembrete_3_dias,
      lembrete_dia: editForm.lembrete_dia,
      lembrete_1_dia_apos: editForm.lembrete_1_dia_apos,
      lembrete_20_dias: editForm.lembrete_20_dias,
      observacao_texto: editForm.observacoes,
    });
    
    updateCompany.mutate({
      id: selectedClient.id,
      valor_plano: editForm.valor_plano ? parseFloat(editForm.valor_plano) : null,
      dia_vencimento_honorario: editForm.dia_vencimento_honorario
        ? parseInt(editForm.dia_vencimento_honorario)
        : null,
      plano_nome: editForm.plano_nome || null,
      observacoes: configJson,
      email: editForm.email || null,
      telefone: editForm.telefone || null,
    });
  };

  const handleRenew = () => {
    if (!selectedClient) return;
    addChargeMutation.mutate({
      company_id: selectedClient.id,
      descricao: `Honorários ${format(new Date(renewForm.nova_data), "MMMM/yyyy", { locale: ptBR })}`,
      valor: selectedClient.valor_plano?.toString() || "0",
      data_vencimento: renewForm.nova_data,
      referencia: format(new Date(renewForm.nova_data), "yyyy-MM"),
    });
    setIsRenewOpen(false);
  };

  const getStatusBadge = (status: string, daysRemaining: number) => {
    switch (status) {
      case "em_dia":
        return (
          <Badge className="bg-green-100 text-green-700 hover:bg-green-100 font-medium">
            EM DIA
          </Badge>
        );
      case "pendente":
        return (
          <Badge className="bg-yellow-100 text-yellow-700 hover:bg-yellow-100 font-medium">
            PENDENTE
          </Badge>
        );
      case "vencido":
        return (
          <Badge className="bg-red-100 text-red-700 hover:bg-red-100 font-medium">
            VENCIDA
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="font-medium">
            SEM COBRANÇA
          </Badge>
        );
    }
  };

  const getDaysRemainingBadge = (days: number, status: string) => {
    if (status === "sem_cobranca" || status === "em_dia") return null;

    if (days < 0) {
      return (
        <Badge variant="outline" className="border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-400 gap-1 font-medium">
          <AlertCircle className="h-3 w-3" />
          {Math.abs(days)}d atraso
        </Badge>
      );
    } else if (days === 0) {
      return (
        <Badge variant="outline" className="border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/50 dark:text-orange-400 gap-1 font-medium">
          <Clock className="h-3 w-3" />
          Hoje
        </Badge>
      );
    } else if (days <= 5) {
      return (
        <Badge variant="outline" className="border-yellow-300 bg-yellow-50 text-yellow-700 dark:border-yellow-800 dark:bg-yellow-950/50 dark:text-yellow-400 gap-1 font-medium">
          <Clock className="h-3 w-3" />
          {days}d
        </Badge>
      );
    } else {
      return (
        <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400 gap-1 font-medium">
          <CalendarDays className="h-3 w-3" />
          {days}d
        </Badge>
      );
    }
  };

  return (
    <TooltipProvider>
      <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
        {/* Estatísticas */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-blue-200 dark:border-blue-900">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Clientes</p>
                  <p className="text-2xl font-bold text-blue-600">{stats.total}</p>
                </div>
                <Users className="h-8 w-8 text-blue-500/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-200 dark:border-green-900">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Em Dia</p>
                  <p className="text-2xl font-bold text-green-600">{stats.emDia}</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-yellow-500/10 to-yellow-600/5 border-yellow-200 dark:border-yellow-900">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Pendentes</p>
                  <p className="text-2xl font-bold text-yellow-600">{stats.pendentes}</p>
                </div>
                <Clock className="h-8 w-8 text-yellow-500/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-red-500/10 to-red-600/5 border-red-200 dark:border-red-900">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Vencidos</p>
                  <p className="text-2xl font-bold text-red-600">{stats.vencidos}</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-500/50" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-purple-200 dark:border-purple-900">
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Recebido</p>
                  <p className="text-lg font-bold text-purple-600">
                    {formatCurrency(stats.totalPaid)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    de {formatCurrency(stats.totalExpected)}
                  </p>
                </div>
                <Banknote className="h-8 w-8 text-purple-500/50" />
              </div>
              <Progress value={stats.percentPaid} className="mt-2 h-2" />
            </CardContent>
          </Card>
        </div>

        {/* Avisos de irregularidades no cadastro */}
        <CustomerIrregularitiesPanel
          irregularities={irregularities}
          isLoading={loadingIrregularities}
          onOpenCustomer={handleOpenCustomerById}
        />

        {/* Ações e Filtros */}
        <div className="flex flex-col gap-4 justify-between w-full min-w-0">
          <div className="flex flex-col sm:flex-row flex-1 gap-2 w-full min-w-0">
            <div className="relative flex-1 w-full min-w-0 sm:max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                type="search"
                placeholder="Buscar cliente por nome, CPF/CNPJ ou telefone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-9 w-full min-w-0"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-muted text-muted-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-full sm:w-[150px]">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filtrar" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="em_dia">Em dia</SelectItem>
                <SelectItem value="pendente">Pendentes</SelectItem>
                <SelectItem value="vencido">Vencidos</SelectItem>
                <SelectItem value="sem_cobranca">Sem cobrança</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2">
            <Button onClick={() => openNewCharge()}>
              <Plus className="h-4 w-4 mr-2" />
              Nova Cobrança
            </Button>
          </div>
        </div>

        {searchTerm && (
          <p className="text-sm text-muted-foreground">
            Mostrando {filteredClients.length} de {clientPaymentStatus.length} cliente(s) para "{searchTerm}"
          </p>
        )}

        {/* Tabela de Clientes */}
        <Card>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-10">
                    <Checkbox />
                  </TableHead>
                  <TableHead>CLIENTE</TableHead>
                  <TableHead className="text-center">PLANO</TableHead>
                  <TableHead className="text-center">VENCIMENTO</TableHead>
                  <TableHead className="text-center">DIAS RESTANTES</TableHead>
                  <TableHead className="text-center">STATUS</TableHead>
                  <TableHead className="text-center">FATURAS</TableHead>
                  <TableHead className="text-right">AÇÕES</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClients.map((client) => (
                  <TableRow
                    key={client.id}
                    className={client.status === "vencido" ? "bg-red-50/30 dark:bg-red-950/10" : ""}
                  >
                    <TableCell>
                      <Checkbox />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className={`h-10 w-10 ${getAvatarColor(client.razao_social)}`}>
                          <AvatarFallback className="text-white font-medium text-sm">
                            {getInitials(client.razao_social)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium flex items-center gap-1.5">
                            {client.razao_social}
                            {irregularCustomerIds.has(client.id) && (
                              <span title="Este cliente possui avisos de irregularidade no cadastro">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                              </span>
                            )}
                          </p>
                          {client.telefone && (
                            <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                              <Phone className="h-3 w-3 mr-1" />
                              {client.telefone}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      {client.valor_plano ? (
                        <div>
                          <p className="font-medium">Mensal : {formatCurrency(client.valor_plano)}</p>
                          {client.plano_nome && (
                            <p className="text-xs text-primary">{client.plano_nome}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {client.dueDate ? (
                        <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100">
                          {format(client.dueDate, "dd/MM/yyyy HH:mm")}
                        </Badge>
                      ) : client.dia_vencimento_honorario ? (
                        <span className="text-muted-foreground">Dia {client.dia_vencimento_honorario}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-center">
                      {getDaysRemainingBadge(client.daysRemaining, client.status)}
                    </TableCell>
                    <TableCell className="text-center">
                      {getStatusBadge(client.status, client.daysRemaining)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1"
                        onClick={() => openHistoryDialog(client)}
                      >
                        <FileText className="h-4 w-4" />
                        <span>{client.invoiceCount}</span>
                      </Button>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditDialog(client)}
                            >
                              <Edit className="h-4 w-4 text-blue-600" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Editar cliente</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openRenewDialog(client)}
                            >
                              <RefreshCw className="h-4 w-4 text-green-600" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Renovar</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openNotifyDialog(client)}
                            >
                              <MessageSquare className="h-4 w-4 text-purple-600" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Notificar</TooltipContent>
                        </Tooltip>

                        {client.pendingIncome.length > 0 && (
                          <div className="flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/20 px-1 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-900/50">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                                  onClick={() =>
                                    markClientMonthAsPaid.mutate({
                                      ids: client.pendingIncome.map((i: any) => i.id),
                                    })
                                  }
                                >
                                  <DollarSign className="h-4 w-4 text-emerald-600" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Marcar como pago</TooltipContent>
                            </Tooltip>
                            
                            {client.telefone && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-green-600 hover:bg-green-100 dark:hover:bg-green-900/40"
                                    onClick={() => {
                                      const phone = client.telefone.replace(/\D/g, "");
                                      const nome = client.nome_fantasia || client.razao_social;
                                      const valor = formatCurrency(client.totalExpected - client.totalPaid);
                                      const msg = `Olá ${nome}, você ainda não pagou essa dívida: Honorários no valor de ${valor}.`;
                                      window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(msg)}`, "_blank");
                                    }}
                                  >
                                    <MessageCircle className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Cobrar via WhatsApp</TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        )}

                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredClients.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      {searchTerm
                        ? `Nenhum cliente encontrado para "${searchTerm}"`
                        : "Nenhum cliente encontrado"}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        {/* Dialog Editar Cliente */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-primary" />
                Editar cliente: {selectedClient?.razao_social}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-6 py-4">
              {/* Informações do Cliente */}
              <div>
                <h4 className="font-medium text-primary mb-3">Informações do Cliente</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Nome</Label>
                    <Input
                      value={selectedClient?.razao_social || ""}
                      disabled
                      className="bg-muted"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>WhatsApp</Label>
                    <Input
                      value={editForm.telefone}
                      onChange={(e) => setEditForm({ ...editForm, telefone: e.target.value })}
                      placeholder="5500000000000"
                    />
                  </div>
                </div>
                <div className="space-y-2 mt-4">
                  <Label>Email (Opcional)</Label>
                  <Input
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    placeholder="email@exemplo.com"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="space-y-2">
                    <Label>Usuário (Opcional)</Label>
                    <Input
                      value={editForm.usuario}
                      onChange={(e) => setEditForm({ ...editForm, usuario: e.target.value })}
                      placeholder="usuario_sistema"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Senha (Opcional)</Label>
                    <Input
                      type="password"
                      value={editForm.senha}
                      onChange={(e) => setEditForm({ ...editForm, senha: e.target.value })}
                      placeholder="••••••"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="space-y-2">
                    <Label>Data de Aniversário</Label>
                    <Input
                      type="date"
                      value={editForm.data_aniversario}
                      onChange={(e) => setEditForm({ ...editForm, data_aniversario: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Mensagem de Aniversário</Label>
                    <Select
                      value={editForm.mensagem_aniversario}
                      onValueChange={(v) => setEditForm({ ...editForm, mensagem_aniversario: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="padrao">Mensagem Padrão</SelectItem>
                        <SelectItem value="personalizada">Personalizada</SelectItem>
                        <SelectItem value="nenhuma">Nenhuma</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Informações de Cobrança */}
              <div>
                <h4 className="font-medium text-primary mb-3">Informações de Cobrança</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Produto</Label>
                    <Select
                      value={editForm.plano_nome || "contabilidade"}
                      onValueChange={(v) => setEditForm({ ...editForm, plano_nome: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="contabilidade">Contabilidade</SelectItem>
                        <SelectItem value="fiscal">Fiscal</SelectItem>
                        <SelectItem value="dp">Departamento Pessoal</SelectItem>
                        <SelectItem value="completo">Pacote Completo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Plano</Label>
                    <div className="flex gap-2">
                      <Select defaultValue="mensal">
                        <SelectTrigger className="w-24">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mensal">Mensal</SelectItem>
                          <SelectItem value="trimestral">Trimestral</SelectItem>
                          <SelectItem value="anual">Anual</SelectItem>
                        </SelectContent>
                      </Select>
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">R$</span>
                        <Input
                          type="number"
                          value={editForm.valor_plano}
                          onChange={(e) => setEditForm({ ...editForm, valor_plano: e.target.value })}
                          placeholder="0,00"
                          className="pl-10"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="space-y-2">
                    <Label>Dia de Vencimento</Label>
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={editForm.dia_vencimento_honorario}
                      onChange={(e) =>
                        setEditForm({ ...editForm, dia_vencimento_honorario: e.target.value })
                      }
                      placeholder="10"
                    />
                  </div>
                  <div className="flex items-end gap-2 pb-2">
                    <div className="flex items-center space-x-2">
                      <Switch 
                        id="vencimento-fixo" 
                        checked={editForm.vencimento_fixo}
                        onCheckedChange={(checked) => setEditForm({ ...editForm, vencimento_fixo: checked })}
                      />
                      <div>
                        <Label htmlFor="vencimento-fixo" className="text-sm">
                          Vencimento Fixo
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          Marque para esse cliente ter um dia fixo de vencimento todos os meses
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Configurações de Desconto */}
              <div>
                <h4 className="font-medium text-primary mb-3">Configurações de Desconto</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Valor do Desconto (R$)</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">R$</span>
                      <Input
                        type="number"
                        value={editForm.valor_desconto}
                        onChange={(e) => setEditForm({ ...editForm, valor_desconto: e.target.value })}
                        placeholder="0.00"
                        className="pl-10"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Tipo de Desconto</Label>
                    <Select
                      value={editForm.tipo_desconto}
                      onValueChange={(v: any) => setEditForm({ ...editForm, tipo_desconto: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nenhum">Nenhum</SelectItem>
                        <SelectItem value="uma_vez">Apenas uma vez</SelectItem>
                        <SelectItem value="recorrente">Recorrente</SelectItem>
                        <SelectItem value="por_meses">Por Meses</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="text-xs text-muted-foreground space-y-1">
                      <p><strong>Recorrente:</strong> Aplicado em todas as cobranças</p>
                      <p><strong>Por Meses:</strong> Aplicado por um período específico</p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Personalização de Cobranças */}
              <div>
                <h4 className="font-medium text-primary mb-3">Personalização de Cobranças</h4>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <Switch 
                      id="personalizar-cobrancas"
                      checked={editForm.personalizar_cobrancas}
                      onCheckedChange={(checked) => setEditForm({ ...editForm, personalizar_cobrancas: checked })}
                    />
                    <Label htmlFor="personalizar-cobrancas">Personalize as cobranças</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Switch 
                      id="nao-enviar-lembretes"
                      checked={editForm.nao_enviar_lembretes}
                      onCheckedChange={(checked) => setEditForm({ ...editForm, nao_enviar_lembretes: checked })}
                    />
                    <Label htmlFor="nao-enviar-lembretes" className="text-sm">
                      Não enviar lembretes hoje para esse cliente
                    </Label>
                  </div>
                </div>
                
                {editForm.personalizar_cobrancas && (
                  <div className="grid grid-cols-2 gap-4 p-4 border rounded-lg bg-muted/30">
                    <div className="flex items-start space-x-3">
                      <Switch 
                        id="lembrete-5-dias"
                        checked={editForm.lembrete_5_dias}
                        onCheckedChange={(checked) => setEditForm({ ...editForm, lembrete_5_dias: checked })}
                      />
                      <div>
                        <Label htmlFor="lembrete-5-dias" className="text-sm font-medium">Lembrete 5 dias antes do vencimento</Label>
                        <p className="text-xs text-muted-foreground">5 dias antes de vencer</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <Switch 
                        id="lembrete-3-dias"
                        checked={editForm.lembrete_3_dias}
                        onCheckedChange={(checked) => setEditForm({ ...editForm, lembrete_3_dias: checked })}
                      />
                      <div>
                        <Label htmlFor="lembrete-3-dias" className="text-sm font-medium">Lembrete 3 dias antes do vencimento</Label>
                        <p className="text-xs text-muted-foreground">3 dias antes de vencer</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <Switch 
                        id="lembrete-dia"
                        checked={editForm.lembrete_dia}
                        onCheckedChange={(checked) => setEditForm({ ...editForm, lembrete_dia: checked })}
                      />
                      <div>
                        <Label htmlFor="lembrete-dia" className="text-sm font-medium">Lembrete no dia do vencimento</Label>
                        <p className="text-xs text-muted-foreground">dia do vencimento</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3">
                      <Switch 
                        id="lembrete-1-dia-apos"
                        checked={editForm.lembrete_1_dia_apos}
                        onCheckedChange={(checked) => setEditForm({ ...editForm, lembrete_1_dia_apos: checked })}
                      />
                      <div>
                        <Label htmlFor="lembrete-1-dia-apos" className="text-sm font-medium">Lembrete 1 dia após o vencimento</Label>
                        <p className="text-xs text-muted-foreground">um dia depois de vencido</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-3 col-span-2">
                      <Switch 
                        id="lembrete-20-dias"
                        checked={editForm.lembrete_20_dias}
                        onCheckedChange={(checked) => setEditForm({ ...editForm, lembrete_20_dias: checked })}
                      />
                      <div>
                        <Label htmlFor="lembrete-20-dias" className="text-sm font-medium">Lembrete 20 dias antes do vencimento</Label>
                        <p className="text-xs text-muted-foreground">AVISO DE PRAZO DE IMPOSTO DE RENDA</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <Separator />

              {/* Observação */}
              <div>
                <h4 className="font-medium text-primary mb-3">Observação</h4>
                <Textarea
                  value={editForm.observacoes}
                  onChange={(e) => setEditForm({ ...editForm, observacoes: e.target.value })}
                  placeholder="Observações sobre o cliente..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>
                Cancelar
              </Button>
              <Button
                onClick={handleSaveEdit}
                disabled={updateCompany.isPending}
                className="bg-primary"
              >
                SALVAR
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog Renovar */}
        <Dialog open={isRenewOpen} onOpenChange={setIsRenewOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5" />
                Renovar cliente: {selectedClient?.razao_social}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-6 py-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-primary" />
                  Plano do Cliente
                </Label>
                <div className="p-3 border rounded-lg bg-muted/50">
                  Mensal - {selectedClient?.valor_plano ? formatCurrency(selectedClient.valor_plano) : "Não definido"}
                </div>
              </div>

              <div className="p-4 border-2 border-cyan-200 bg-cyan-50 dark:bg-cyan-950/30 rounded-lg">
                <p className="text-xs text-cyan-600 font-medium">DATA CALCULADA</p>
                <p className="text-cyan-700 font-medium">
                  {renewForm.nova_data
                    ? format(new Date(renewForm.nova_data), "dd/MM/yyyy HH:mm")
                    : "—"}
                </p>
              </div>

              <div className="space-y-4 p-4 border rounded-lg">
                <div className="flex items-center gap-2 text-primary font-medium">
                  <CalendarDays className="h-4 w-4" />
                  Data de Renovação
                </div>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Data Atual</p>
                    <p className="font-medium">
                      {selectedClient?.dueDate
                        ? format(selectedClient.dueDate, "dd/MM/yyyy HH:mm")
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Próxima</p>
                    <p className="font-medium text-primary">
                      {renewForm.nova_data
                        ? format(new Date(renewForm.nova_data), "dd/MM/yyyy HH:mm")
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Valor</p>
                    <p className="font-medium text-green-600">
                      {selectedClient?.valor_plano
                        ? formatCurrency(selectedClient.valor_plano)
                        : "—"}
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">
                    Nova data (Opcional) - Se não informar, será calculada automaticamente baseada no plano
                  </Label>
                  <Input
                    type="date"
                    value={renewForm.nova_data}
                    onChange={(e) => setRenewForm({ ...renewForm, nova_data: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-4 p-4 border rounded-lg">
                <div className="flex items-center gap-2 text-primary font-medium">
                  <Bell className="h-4 w-4" />
                  Configurações
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Mensagem (opcional)</Label>
                    <Select
                      value={renewForm.mensagem}
                      onValueChange={(v) => setRenewForm({ ...renewForm, mensagem: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="padrao">Mensagem padrão</SelectItem>
                        <SelectItem value="personalizada">Personalizada</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Status da Fatura</Label>
                    <Select
                      value={renewForm.status_fatura}
                      onValueChange={(v) => setRenewForm({ ...renewForm, status_fatura: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pendente">Pendente</SelectItem>
                        <SelectItem value="pago">Pago</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsRenewOpen(false)}>
                Cancelar
              </Button>
              <Button
                onClick={handleRenew}
                disabled={addChargeMutation.isPending}
                className="bg-primary"
              >
                SIM, RENOVAR
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog Notificar */}
        <Dialog open={isNotifyOpen} onOpenChange={setIsNotifyOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Notificar cliente: {selectedClient?.razao_social}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col items-center py-6">
              <div className="w-16 h-16 rounded-full bg-purple-100 flex items-center justify-center mb-4">
                <MessageSquare className="h-8 w-8 text-purple-600" />
              </div>
              <p className="font-medium text-lg">Notificar Cliente</p>
            </div>
            <div className="space-y-4">
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma mensagem" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lembrete">Lembrete de pagamento</SelectItem>
                  <SelectItem value="vencimento">Aviso de vencimento</SelectItem>
                  <SelectItem value="atraso">Cobrança de atraso</SelectItem>
                  <SelectItem value="agradecimento">Agradecimento</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={() => setIsNotifyOpen(false)}>
                Cancelar
              </Button>
              <Button className="bg-primary" onClick={() => {
                toast.success("Notificação enviada!");
                setIsNotifyOpen(false);
              }}>
                SIM, ENVIAR
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Dialog Histórico */}
        <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                Histórico de Faturas: {selectedClient?.razao_social}
              </DialogTitle>
            </DialogHeader>
            <ScrollArea className="max-h-[400px]">
              <div className="space-y-2 pr-4">
                {groupedHistoryForSelectedClient.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                    >
                      <div>
                        <p className="font-medium">{item.descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          Venc: {format(new Date(item.data_vencimento), "dd/MM/yyyy")}
                          {item.data_recebimento && (
                            <> • Pago: {format(new Date(item.data_recebimento), "dd/MM/yyyy")}</>
                          )}
                        </p>
                      </div>
                      <div className="text-right flex items-center gap-3">
                        <div>
                          <p className="font-bold">{formatCurrency(item.valor)}</p>
                          {item.status === "recebido" ? (
                            <Badge className="bg-green-100 text-green-700">PAGO</Badge>
                          ) : (
                            <Badge variant="outline">PENDENTE</Badge>
                          )}
                        </div>
                          <div className="flex gap-1">
                            {item.status === "pendente" && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  markClientMonthAsPaid.mutate({
                                    ids: item.ids,
                                  })
                                }
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                            )}
                            {item.status === "pendente" && selectedClient?.telefone && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-green-600 border-green-200"
                                onClick={() => {
                                  const phone = selectedClient.telefone.replace(/\D/g, "");
                                  const nome = selectedClient.nome_fantasia || selectedClient.razao_social;
                                  const valor = formatCurrency(item.valor);
                                  const msg = `Olá ${nome}, você ainda não pagou essa dívida: ${item.descricao} no valor de ${valor}.`;
                                  window.open(`https://wa.me/55${phone}?text=${encodeURIComponent(msg)}`, "_blank");
                                }}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                      </div>
                    </div>
                  ))}
                {groupedHistoryForSelectedClient.length === 0 && (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhuma fatura registrada
                  </p>
                )}
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>

        {/* Dialog Nova Cobrança */}
        <Dialog open={isNewChargeOpen} onOpenChange={setIsNewChargeOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nova Cobrança</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label>Cliente</Label>
                <Select
                  value={chargeForm.company_id}
                  onValueChange={(v) => {
                    const company = companies.find((c) => c.id === v);
                    setChargeForm({
                      ...chargeForm,
                      company_id: v,
                      valor: company?.valor_plano?.toString() || chargeForm.valor,
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um cliente" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.razao_social}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Descrição</Label>
                <Input
                  value={chargeForm.descricao}
                  onChange={(e) => setChargeForm({ ...chargeForm, descricao: e.target.value })}
                  placeholder="Ex: Honorários Janeiro/2026"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label>Valor (R$)</Label>
                  <Input
                    type="number"
                    value={chargeForm.valor}
                    onChange={(e) => setChargeForm({ ...chargeForm, valor: e.target.value })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Vencimento</Label>
                  <Input
                    type="date"
                    value={chargeForm.data_vencimento}
                    onChange={(e) =>
                      setChargeForm({ ...chargeForm, data_vencimento: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsNewChargeOpen(false)}>
                Cancelar
              </Button>
              <Button
                onClick={() => addChargeMutation.mutate(chargeForm)}
                disabled={
                  !chargeForm.company_id ||
                  !chargeForm.descricao ||
                  !chargeForm.valor ||
                  !chargeForm.data_vencimento ||
                  addChargeMutation.isPending
                }
              >
                Gerar Cobrança
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
