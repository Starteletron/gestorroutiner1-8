import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  FileWarning,
  Search,
  Building2,
  Loader2,
  AlertTriangle,
  Filter,
  Plus,
  Pencil,
  Trash2,
  Calendar as CalendarIcon,
  CreditCard,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";

interface Company {
  id: string;
  razao_social: string;
  cnpj: string;
}

interface DPPendency {
  id: string;
  company_id: string;
  tipo: string;
  competencia: string;
  descricao: string;
  valor: number;
  situacao: string;
  observacao: string | null;
  data_vencimento: string | null;
  pode_parcelar: boolean | null;
  link: string | null;
  companies: Company;
  source: 'dp' | 'fiscal';
}

interface FiscalPendency {
  id: string;
  company_id: string;
  tributo: string;
  competencia: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  pode_parcelar: boolean | null;
  orgao: string;
  companies: Company;
}

const TIPOS = [
  { value: "fgts", label: "FGTS", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "inss", label: "INSS", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  { value: "irrf", label: "IRRF", color: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400" },
  { value: "reclamatoria", label: "Reclamatória Trabalhista", color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  { value: "rescisao", label: "Rescisão Pendente", color: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400" },
  { value: "esocial", label: "E-Social", color: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400" },
  { value: "multa", label: "Multa Trabalhista", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "outros", label: "Outros", color: "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400" },
  // Tipos fiscais (somente leitura)
  { value: "simples nacional", label: "Simples Nacional", color: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400" },
  { value: "icms", label: "ICMS", color: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400" },
  { value: "iss", label: "ISS", color: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400" },
  { value: "fiscal", label: "Fiscal", color: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400" },
];

const SITUACOES = [
  { value: "a_vencer", label: "A Vencer", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "em_aberto", label: "Em Aberto", color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  { value: "parcelado", label: "Parcelado", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "em_negociacao", label: "Em Negociação", color: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" },
  { value: "pago", label: "Pago", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  // Situações do fiscal
  { value: "ativa", label: "Ativa", color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  { value: "parcelada", label: "Parcelada", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "quitada", label: "Quitada", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
];

interface DPPendenciasProps {
  embedded?: boolean;
}

const DPPendencias = ({ embedded = false }: DPPendenciasProps) => {
  const { openMedia } = useMediaViewer();
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = usePersistentFilter("DPPendencias:searchTerm", "");
  const [filterTipo, setFilterTipo] = useState<string>("all");
  const [filterSituacao, setFilterSituacao] = useState<string>("all");
  const [expandedCompanyId, setExpandedCompanyId] = useState<string | null>(null);
  
  // Dialog states
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingPendency, setEditingPendency] = useState<DPPendency | null>(null);
  const [pendencyToDelete, setPendencyToDelete] = useState<DPPendency | null>(null);
  const [selectedCompanyForNew, setSelectedCompanyForNew] = useState<Company | null>(null);
  
  // Form states
  const [formCompanyId, setFormCompanyId] = useState("");
  const [formTipo, setFormTipo] = useState("fgts");
  const [formCompetencia, setFormCompetencia] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formValor, setFormValor] = useState("");
  const [formSituacao, setFormSituacao] = useState("em_aberto");
  const [formObservacao, setFormObservacao] = useState("");
  const [formDataVencimento, setFormDataVencimento] = useState<Date | undefined>(undefined);
  const [formPodeParcelar, setFormPodeParcelar] = useState(true);
  const [formLink, setFormLink] = useState("");

  // Fetch companies for the form
  const { data: companies = [] } = useQuery({
    queryKey: ["companies-dp-pendencies", user?.id, isAdmin],
    queryFn: async () => {
      let query = supabase
        .from("companies")
        .select("id, razao_social, cnpj")
        .eq("status", "ativo")
        .order("razao_social");

      if (!isAdmin && user?.id) {
        const { data: responsibles } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("departamento", "dp");

        if (responsibles?.length) {
          query = query.in("id", responsibles.map(r => r.company_id));
        } else {
          return [];
        }
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Company[];
    },
    enabled: !!user?.id,
  });

  // Fetch all pendencies with company info - combining DP and Fiscal pendencies
  const { data: pendencies, isLoading } = useQuery({
    queryKey: ["all-dp-pendencies", user?.id, isAdmin],
    queryFn: async () => {
      // Fetch DP pendencies
      const { data: dpData, error: dpError } = await supabase
        .from("dp_pendencies")
        .select(`
          *,
          companies:company_id (
            id,
            razao_social,
            cnpj
          )
        `)
        .order("created_at", { ascending: false });
      
      if (dpError) throw dpError;

      // Fetch Fiscal pendencies
      const { data: fiscalData, error: fiscalError } = await supabase
        .from("fiscal_pendencies")
        .select(`
          *,
          companies:company_id (
            id,
            razao_social,
            cnpj
          )
        `)
        .order("created_at", { ascending: false });
      
      if (fiscalError) throw fiscalError;

      // Map DP pendencies
      const dpPendencies: DPPendency[] = (dpData || []).map((p: any) => ({
        ...p,
        source: 'dp' as const,
      }));

      // Map Fiscal pendencies to DP format
      const fiscalPendencies: DPPendency[] = (fiscalData || []).map((p: FiscalPendency) => ({
        id: p.id,
        company_id: p.company_id,
        tipo: p.tributo?.toLowerCase() || 'fiscal',
        competencia: p.competencia,
        descricao: `${p.tributo || 'Pendência Fiscal'} - ${p.orgao?.toUpperCase() || 'N/A'}`,
        valor: p.valor,
        situacao: p.situacao,
        observacao: p.observacoes,
        data_vencimento: null,
        pode_parcelar: p.pode_parcelar,
        link: null,
        companies: p.companies,
        source: 'fiscal' as const,
      }));

      return [...dpPendencies, ...fiscalPendencies];
    },
    enabled: !!user?.id,
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: async (formData: Record<string, unknown>) => {
      const { error } = await supabase
        .from("dp_pendencies")
        .insert(formData as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-dp-pendencies"] });
      toast.success("Pendência cadastrada com sucesso");
      resetForm();
      setIsDialogOpen(false);
    },
    onError: (error) => {
      console.error("Error creating pendency:", error);
      toast.error("Erro ao cadastrar pendência");
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const { error } = await supabase
        .from("dp_pendencies")
        .update(data as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-dp-pendencies"] });
      toast.success("Pendência atualizada com sucesso");
      resetForm();
      setIsDialogOpen(false);
    },
    onError: (error) => {
      console.error("Error updating pendency:", error);
      toast.error("Erro ao atualizar pendência");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("dp_pendencies")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-dp-pendencies"] });
      toast.success("Pendência removida com sucesso");
      setIsDeleteDialogOpen(false);
      setPendencyToDelete(null);
    },
    onError: (error) => {
      console.error("Error deleting pendency:", error);
      toast.error("Erro ao remover pendência");
    },
  });

  const resetForm = () => {
    setFormCompanyId("");
    setFormTipo("fgts");
    setFormCompetencia("");
    setFormDescricao("");
    setFormValor("");
    setFormSituacao("em_aberto");
    setFormObservacao("");
    setFormDataVencimento(undefined);
    setFormPodeParcelar(true);
    setFormLink("");
    setEditingPendency(null);
    setSelectedCompanyForNew(null);
  };

  const openCreateDialogForCompany = (company: Company) => {
    resetForm();
    setSelectedCompanyForNew(company);
    setFormCompanyId(company.id);
    setIsDialogOpen(true);
  };

  const openEditDialog = (pendency: DPPendency) => {
    if (pendency.source === 'fiscal') return;
    setEditingPendency(pendency);
    setFormCompanyId(pendency.company_id);
    setFormTipo(pendency.tipo);
    setFormCompetencia(pendency.competencia);
    setFormDescricao(pendency.descricao);
    setFormValor(pendency.valor.toString().replace(".", ","));
    setFormSituacao(pendency.situacao);
    setFormObservacao(pendency.observacao || "");
    setFormDataVencimento(pendency.data_vencimento ? new Date(pendency.data_vencimento) : undefined);
    setFormPodeParcelar(pendency.pode_parcelar !== false);
    setFormLink(pendency.link || "");
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formCompanyId || !formTipo || !formCompetencia || !formDescricao || !formValor) {
      toast.error("Preencha todos os campos obrigatórios");
      return;
    }

    const valorNum = parseFloat(formValor.replace(/\./g, "").replace(",", "."));
    if (isNaN(valorNum) || valorNum <= 0) {
      toast.error("Valor inválido");
      return;
    }

    const data = {
      company_id: formCompanyId,
      tipo: formTipo,
      competencia: formCompetencia,
      descricao: formDescricao,
      valor: valorNum,
      situacao: formSituacao,
      observacao: formObservacao || null,
      data_vencimento: formDataVencimento ? format(formDataVencimento, "yyyy-MM-dd") : null,
      pode_parcelar: formPodeParcelar,
      link: formLink || null,
    };

    if (editingPendency) {
      updateMutation.mutate({ id: editingPendency.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const getTipoConfig = (tipo: string) => {
    return TIPOS.find(t => t.value === tipo) || { label: tipo, color: "bg-gray-100 text-gray-800" };
  };

  const getSituacaoConfig = (situacao: string) => {
    return SITUACOES.find(s => s.value === situacao) || { label: situacao, color: "bg-gray-100 text-gray-800" };
  };

  // Filter pendencies
  const getFilteredPendencies = () => {
    return pendencies?.filter(p => {
      if (filterTipo !== "all" && p.tipo !== filterTipo) return false;
      if (filterSituacao !== "all" && p.situacao !== filterSituacao) return false;
      if (searchTerm) {
        const search = searchTerm.toLowerCase();
        return (
          p.companies?.razao_social?.toLowerCase().includes(search) ||
          p.companies?.cnpj?.includes(search) ||
          p.descricao?.toLowerCase().includes(search)
        );
      }
      return true;
    }) || [];
  };

  const filteredPendencies = getFilteredPendencies();

  // Get pendencies for a specific company
  const getCompanyPendencies = (companyId: string) => {
    return filteredPendencies.filter(p => p.company_id === companyId);
  };

  // Get totals for a company
  const getCompanyTotals = (companyId: string) => {
    const companyPendencies = getCompanyPendencies(companyId).filter(
      p => p.situacao !== "pago" && p.situacao !== "quitada"
    );
    const total = companyPendencies.reduce((sum, p) => sum + (p.valor || 0), 0);
    const parcelavel = companyPendencies.filter(p => p.pode_parcelar !== false).reduce((sum, p) => sum + (p.valor || 0), 0);
    const integral = companyPendencies.filter(p => p.pode_parcelar === false).reduce((sum, p) => sum + (p.valor || 0), 0);
    return { total, parcelavel, integral, count: companyPendencies.length };
  };

  // Calculate global totals
  const activePendencies = filteredPendencies.filter(p => p.situacao !== "pago" && p.situacao !== "quitada");
  const totalValue = activePendencies.reduce((sum, p) => sum + (p.valor || 0), 0);
  const totalParcelavel = activePendencies.filter(p => p.pode_parcelar !== false).reduce((sum, p) => sum + (p.valor || 0), 0);
  const totalIntegral = activePendencies.filter(p => p.pode_parcelar === false).reduce((sum, p) => sum + (p.valor || 0), 0);

  // Get unique companies from filtered pendencies
  const companiesWithPendencies = [...new Map(
    filteredPendencies
      .filter(p => p.companies)
      .map(p => [p.company_id, p.companies])
  ).values()];

  const affectedCompaniesCount = new Set(activePendencies.map(p => p.company_id)).size;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/20">
              <FileWarning className="h-8 w-8 text-amber-600" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Pendências DP</h1>
              <p className="text-muted-foreground">Visão consolidada de pendências trabalhistas</p>
            </div>
          </div>
          <Button onClick={() => {
            resetForm();
            setIsDialogOpen(true);
          }}>
            <Plus className="h-4 w-4 mr-2" />
            Nova Pendência
          </Button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-gradient-to-br from-red-500/10 to-red-600/5 border-red-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-full bg-red-500/20">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total em Pendências</p>
                <p className="text-2xl font-bold text-red-600">{formatCurrency(totalValue)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-500/10 to-green-600/5 border-green-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-full bg-green-500/20">
                <CreditCard className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Débitos Parceláveis</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(totalParcelavel)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-500/10 to-orange-600/5 border-orange-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-full bg-orange-500/20">
                <AlertTriangle className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Débitos Integrais</p>
                <p className="text-2xl font-bold text-orange-600">{formatCurrency(totalIntegral)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-purple-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-full bg-purple-500/20">
                <Building2 className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Empresas Afetadas</p>
                <p className="text-2xl font-bold text-purple-600">{affectedCompaniesCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar empresa ou descrição..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filterTipo} onValueChange={setFilterTipo}>
          <SelectTrigger className="w-[180px]">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {TIPOS.map(t => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterSituacao} onValueChange={setFilterSituacao}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Situação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas situações</SelectItem>
            {SITUACOES.map(s => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Company Cards - Only show companies with pendencies */}
      <div className="space-y-4">
        {companiesWithPendencies.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              <FileWarning className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>{filterTipo !== "all" || filterSituacao !== "all" || searchTerm 
                ? "Nenhuma pendência encontrada com os filtros aplicados." 
                : "Nenhuma empresa com pendências."}</p>
            </CardContent>
          </Card>
        ) : (
          companiesWithPendencies.map(company => {
            const companyPendencies = getCompanyPendencies(company.id);
            const totals = getCompanyTotals(company.id);
            const isExpanded = expandedCompanyId === company.id;
            const hasPendencies = companyPendencies.length > 0;

            return (
              <Collapsible
                key={company.id}
                open={isExpanded}
                onOpenChange={(open) => setExpandedCompanyId(open ? company.id : null)}
              >
                <Card className={!hasPendencies ? "opacity-60" : ""}>
                  <CollapsibleTrigger asChild>
                    <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors py-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Building2 className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <CardTitle className="text-base font-medium">{company.razao_social}</CardTitle>
                            <p className="text-sm text-muted-foreground">{company.cnpj}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          {hasPendencies && (
                            <div className="flex items-center gap-6 text-sm">
                              <div className="text-right hidden sm:block">
                                <p className="text-muted-foreground">Total</p>
                                <p className="font-semibold text-red-600">{formatCurrency(totals.total)}</p>
                              </div>
                              <div className="text-right hidden md:block">
                                <p className="text-muted-foreground">Parcelável</p>
                                <p className="font-semibold text-yellow-600">{formatCurrency(totals.parcelavel)}</p>
                              </div>
                              <div className="text-right hidden lg:block">
                                <p className="text-muted-foreground">Integral</p>
                                <p className="font-semibold">{formatCurrency(totals.integral)}</p>
                              </div>
                              <Badge variant="secondary">{totals.count} ativa(s)</Badge>
                            </div>
                          )}
                          {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                        </div>
                      </div>
                    </CardHeader>
                  </CollapsibleTrigger>

                  <CollapsibleContent>
                    <CardContent className="pt-0">
                      <div className="flex justify-end mb-4">
                        <Button size="sm" onClick={() => openCreateDialogForCompany(company)}>
                          <Plus className="h-4 w-4 mr-2" />
                          Nova Pendência
                        </Button>
                      </div>

                      {companyPendencies.length === 0 ? (
                        <p className="text-center text-muted-foreground py-8">
                          Nenhuma pendência cadastrada para esta empresa.
                        </p>
                      ) : (
                        <div className="rounded-lg border overflow-hidden">
                          <Table>
                            <TableHeader>
                              <TableRow className="bg-muted/50">
                                <TableHead className="font-semibold">Origem</TableHead>
                                <TableHead className="font-semibold">Tipo</TableHead>
                                <TableHead className="font-semibold">Competência</TableHead>
                                <TableHead className="font-semibold">Descrição</TableHead>
                                <TableHead className="font-semibold text-right">Valor</TableHead>
                                <TableHead className="font-semibold">Situação</TableHead>
                                <TableHead className="font-semibold">Pagamento</TableHead>
                                <TableHead className="font-semibold text-right">Ações</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {companyPendencies.map((p) => {
                                const tipoConfig = getTipoConfig(p.tipo);
                                const situacaoConfig = getSituacaoConfig(p.situacao);
                                const isFromFiscal = p.source === 'fiscal';

                                return (
                                  <TableRow 
                                    key={`${p.source}-${p.id}`}
                                    className={p.situacao === "pago" || p.situacao === "quitada" ? "opacity-60" : ""}
                                  >
                                    <TableCell>
                                      <Badge variant={isFromFiscal ? "outline" : "default"} className="text-xs">
                                        {isFromFiscal ? "Fiscal" : "DP"}
                                      </Badge>
                                    </TableCell>
                                    <TableCell>
                                      <Badge className={tipoConfig.color} variant="secondary">
                                        {tipoConfig.label}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="font-medium">{p.competencia}</TableCell>
                                    <TableCell className="max-w-[200px] truncate" title={p.descricao}>
                                      <div>
                                        {p.descricao}
                                        {p.data_vencimento && (
                                          <div className="text-xs text-muted-foreground mt-0.5">
                                            Venc: {format(new Date(p.data_vencimento), "dd/MM/yyyy")}
                                          </div>
                                        )}
                                      </div>
                                    </TableCell>
                                    <TableCell className="text-right font-mono">
                                      {formatCurrency(p.valor)}
                                    </TableCell>
                                    <TableCell>
                                      <Badge className={situacaoConfig.color} variant="secondary">
                                        {situacaoConfig.label}
                                      </Badge>
                                    </TableCell>
                                    <TableCell>
                                      {p.pode_parcelar === false ? (
                                        <Badge variant="outline" className="bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400 border-orange-300">
                                          Integral
                                        </Badge>
                                      ) : (
                                        <Badge variant="outline" className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-300">
                                          Parcelável
                                        </Badge>
                                      )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                      <div className="flex justify-end gap-1">
                                        {p.link && (
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-blue-600 hover:text-blue-700"
                                            onClick={() => openMedia(p.link!)}
                                            title="Abrir link"
                                          >
                                            <ExternalLink className="h-4 w-4" />
                                          </Button>
                                        )}
                                        {!isFromFiscal && (
                                          <>
                                            <Button 
                                              variant="ghost" 
                                              size="icon"
                                              className="h-8 w-8"
                                              onClick={() => openEditDialog(p)}
                                              title="Editar"
                                            >
                                              <Pencil className="h-4 w-4" />
                                            </Button>
                                            <Button 
                                              variant="ghost" 
                                              size="icon"
                                              className="h-8 w-8 text-destructive hover:text-destructive"
                                              onClick={() => {
                                                setPendencyToDelete(p);
                                                setIsDeleteDialogOpen(true);
                                              }}
                                              title="Excluir"
                                            >
                                              <Trash2 className="h-4 w-4" />
                                            </Button>
                                          </>
                                        )}
                                        {isFromFiscal && (
                                          <span className="text-xs text-muted-foreground px-2">Somente leitura</span>
                                        )}
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>

                          {/* Total Row */}
                          <div className="bg-amber-500/10 border-t px-4 py-3">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                TOTAL
                              </span>
                              <span className="font-bold text-lg text-amber-700 dark:text-amber-400">
                                {formatCurrency(totals.total)}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            );
          })
        )}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingPendency ? "Editar Pendência" : "Nova Pendência"}
            </DialogTitle>
            <DialogDescription>
              Cadastre ou atualize informações de pendências trabalhistas
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-3">
            {selectedCompanyForNew && (
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Empresa</p>
                <p className="font-medium">{selectedCompanyForNew.razao_social}</p>
              </div>
            )}

            {!selectedCompanyForNew && !editingPendency && (
              <div className="space-y-2">
                <Label>Empresa *</Label>
                <Select value={formCompanyId} onValueChange={setFormCompanyId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.razao_social}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo *</Label>
                <Select value={formTipo} onValueChange={setFormTipo}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS.slice(0, 8).map(t => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Competência *</Label>
                <Input
                  placeholder="Ex: 01/2024"
                  value={formCompetencia}
                  onChange={(e) => setFormCompetencia(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Descrição *</Label>
              <Input
                placeholder="Descrição da pendência"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Valor *</Label>
                <Input
                  placeholder="0,00"
                  value={formValor}
                  onChange={(e) => setFormValor(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Situação</Label>
                <Select value={formSituacao} onValueChange={setFormSituacao}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SITUACOES.slice(0, 5).map(s => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Data Vencimento</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formDataVencimento && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formDataVencimento 
                        ? format(formDataVencimento, "dd/MM/yyyy", { locale: ptBR })
                        : "Selecionar"
                      }
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={formDataVencimento}
                      onSelect={setFormDataVencimento}
                      locale={ptBR}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex items-end pb-2">
                <div className="flex items-center gap-2">
                  <Checkbox 
                    id="podeParcelar"
                    checked={formPodeParcelar}
                    onCheckedChange={(checked) => setFormPodeParcelar(checked as boolean)}
                  />
                  <Label htmlFor="podeParcelar" className="cursor-pointer">
                    Pode parcelar
                  </Label>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Link</Label>
              <Input
                placeholder="https://..."
                value={formLink}
                onChange={(e) => setFormLink(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea
                placeholder="Observações adicionais..."
                value={formObservacao}
                onChange={(e) => setFormObservacao(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              onClick={handleSubmit}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {(createMutation.isPending || updateMutation.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              {editingPendency ? "Salvar" : "Cadastrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja realmente excluir esta pendência? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => pendencyToDelete && deleteMutation.mutate(pendencyToDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Excluir"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DPPendencias;
