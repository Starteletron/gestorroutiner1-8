import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Plus, Pencil, Trash2, Users, Mail, Phone, Download, Upload, MapPin, RotateCcw,
  AlertTriangle, CheckSquare, X, Search, MoreVertical, Eye, SlidersHorizontal,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { TomadorFormDialog } from "./TomadorFormDialog";
import { TomadorImportDialog } from "./TomadorImportDialog";
import { TomadorBulkEditDialog } from "./TomadorBulkEditDialog";
import { exportTomadoresToXLSX, TomadorExportData } from "@/lib/tomador-import-template";
import { CustomerIrregularitiesPanel } from "@/components/cliente/CustomerIrregularitiesPanel";
import { useCustomerIrregularities } from "@/hooks/useCustomerIrregularities";

interface Tomador {
  id: string;
  nome: string;
  cpf_cnpj: string;
  endereco?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  email?: string;
  telefone?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
  cnae_servico?: string;
  sub_cnae_servico?: string;
  quantidade_servicos?: number;
  tipo_tributacao?: string;
  tipo_recolhimento?: string;
  observacoes?: string;
  ativo: boolean;
  prestador_simples_nacional?: boolean;
  prestador_regime_tributario?: string;
  tomador_localizado?: string;
  local_prestacao_pais?: string;
  local_prestacao_municipio?: string;
  local_prestacao_uf?: string;
  possui_reducao_base?: boolean;
  reducao_tipo?: string;
  reducao_valor?: number;
  tributacao_federal_codigo?: string;
  retencao_pis_cofins_csll?: string;
  aliquota_pis?: number;
  aliquota_cofins?: number;
  aliquota_csll?: number;
  issqn_suspenso?: boolean;
  issqn_retido_tomador?: boolean;
  issqn_beneficio_municipal?: boolean;
  aliquota_iss?: number;
}

const formatEndereco = (tomador: Tomador): string | null => {
  const parts: string[] = [];
  if (tomador.endereco_rua) {
    let rua = tomador.endereco_rua;
    if (tomador.endereco_numero) rua += `, ${tomador.endereco_numero}`;
    parts.push(rua);
  }
  if (tomador.endereco_bairro) parts.push(tomador.endereco_bairro);
  if (tomador.endereco_cidade) {
    let cidade = tomador.endereco_cidade;
    if (tomador.endereco_uf) cidade += `/${tomador.endereco_uf}`;
    parts.push(cidade);
  }
  if (tomador.endereco_cep) parts.push(`CEP: ${tomador.endereco_cep}`);
  if (parts.length > 0) return parts.join(" - ");
  if (tomador.endereco) return tomador.endereco;
  return null;
};

const getInitials = (name: string) => {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0] ?? "";
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1] ?? "";
  return ((first.charAt(0) || "") + (last.charAt(0) || "")).toUpperCase() || "?";
};

const onlyDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");

const normalizeText = (value?: string | null) =>
  (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const FIN_STATUS_LABEL: Record<string, string> = {
  em_dia: "Em dia",
  pendente: "Pendente",
  parcelamento: "Parcelamento",
  atrasado: "Atrasado",
  vencido: "Vencido",
};

interface TomadoresListProps {
  searchTerm?: string;
  onSearchTermChange?: (value: string) => void;
  hideSearch?: boolean;
}

export function TomadoresList({ searchTerm: controlledSearch, onSearchTermChange, hideSearch = false }: TomadoresListProps = {}) {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [selectedTomador, setSelectedTomador] = useState<Tomador | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [permanentDeleteDialogOpen, setPermanentDeleteDialogOpen] = useState(false);
  const [tomadorToDelete, setTomadorToDelete] = useState<Tomador | null>(null);
  const [statusFilter, setStatusFilter] = usePersistentFilter<string>("TomadoresList:statusFilter", "ativos");
  const [persistedSearch, setPersistedSearch] = usePersistentFilter<string>("TomadoresList:searchTerm", "");
  const searchTerm = controlledSearch ?? persistedSearch;
  const setSearchTerm = onSearchTermChange ?? setPersistedSearch;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [onlyIrregular, setOnlyIrregular] = useState(false);

  const { data: tomadores, isLoading } = useQuery({
    queryKey: ["tomadores", selectedCompany?.id, "all"],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("tomadores")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .order("nome");
      if (error) throw error;
      return data as Tomador[];
    },
    enabled: !!selectedCompany?.id,
  });

  // Situação financeira (vem do cadastro de clientes do PDV, quando existir)
  const { data: financialStatusMap = {} as Record<string, string> } = useQuery({
    queryKey: ["tomadores-financial-status", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return {} as Record<string, string>;
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("cpf_cnpj, status_financeiro")
        .eq("company_id", selectedCompany.id);
      if (error) return {} as Record<string, string>;
      const map: Record<string, string> = {};
      (data || []).forEach((row: any) => {
        const doc = onlyDigits(row.cpf_cnpj);
        if (doc && row.status_financeiro) map[doc] = row.status_financeiro;
      });
      return map;
    },
    enabled: !!selectedCompany?.id,
  });

  const { irregularities, isLoading: loadingIrregularities } = useCustomerIrregularities(
    selectedCompany?.id,
    (tomadores || []).map((t) => ({
      id: t.id,
      nome: t.nome,
      cpf_cnpj: t.cpf_cnpj,
      telefone: t.telefone,
      email: t.email,
      endereco_rua: t.endereco_rua,
      endereco_numero: t.endereco_numero,
      endereco_bairro: t.endereco_bairro,
      endereco_cidade: t.endereco_cidade,
      endereco_uf: t.endereco_uf,
      endereco_cep: t.endereco_cep,
      endereco: t.endereco,
      ativo: t.ativo,
    })),
    false,
  );
  const irregularCustomerIds = useMemo(
    () => new Set(irregularities.map((i) => i.customerId).filter((id): id is string => !!id)),
    [irregularities],
  );

  const filteredTomadores = useMemo(() => {
    const tokens = normalizeText(searchTerm).split(" ").filter(Boolean);
    return (tomadores || []).filter((t) => {
      const matchesStatus = statusFilter === "todos" ? true : statusFilter === "ativos" ? t.ativo : !t.ativo;
      if (!matchesStatus) return false;
      if (onlyIrregular && !irregularCustomerIds.has(t.id)) return false;
      if (tokens.length === 0) return true;

      const haystack = normalizeText([
        t.nome, t.cpf_cnpj, t.email, t.telefone, t.endereco, t.endereco_rua, t.endereco_numero,
        t.endereco_bairro, t.endereco_cidade, t.endereco_uf, t.endereco_cep,
        t.descricao_servico_padrao, t.cnae_servico, t.observacoes, t.ativo ? "ativo" : "inativo",
      ].filter(Boolean).join(" "));
      const digitsHaystack = [onlyDigits(t.cpf_cnpj), onlyDigits(t.telefone), onlyDigits(t.endereco_cep)].join(" ");

      return tokens.every((token) => {
        if (haystack.includes(token)) return true;
        const d = onlyDigits(token);
        return d.length >= 2 && /^[\d.\-/()+]+$/.test(token) && digitsHaystack.includes(d);
      });
    });
  }, [tomadores, statusFilter, searchTerm, onlyIrregular, irregularCustomerIds]);

  const inactiveCount = tomadores?.filter((t) => !t.ativo).length || 0;
  const activeCount = (tomadores || []).length - inactiveCount;
  const hasActiveFilters = !!searchTerm || statusFilter !== "ativos" || onlyIrregular;

  const clearFilters = () => {
    setSearchTerm("");
    setStatusFilter("ativos");
    setOnlyIrregular(false);
  };

  const handleOpenCustomerById = (customerId: string) => {
    const tomador = (tomadores || []).find((t) => t.id === customerId);
    if (tomador) handleEdit(tomador);
  };

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const selectAll = () => setSelectedIds(filteredTomadores.map((t) => t.id));
  const deselectAll = () => setSelectedIds([]);
  const toggleSelectionMode = () => {
    if (selectionMode) setSelectedIds([]);
    setSelectionMode(!selectionMode);
  };
  const handleBulkEditSuccess = () => {
    setSelectedIds([]);
    setSelectionMode(false);
  };

  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tomadores").update({ ativo: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tomador desativado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
      setDeleteDialogOpen(false);
      setTomadorToDelete(null);
    },
    onError: (error) => toast.error(error.message || "Erro ao desativar tomador"),
  });

  const reactivateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tomadores").update({ ativo: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tomador reativado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
    },
    onError: (error) => toast.error(error.message || "Erro ao reativar tomador"),
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tomadores").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tomador excluído permanentemente!");
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
      queryClient.invalidateQueries({ queryKey: ["tomadores-financeiro"] });
      setPermanentDeleteDialogOpen(false);
      setTomadorToDelete(null);
    },
    onError: (error) => toast.error(error.message || "Erro ao excluir tomador"),
  });

  const handleEdit = (tomador: Tomador) => {
    setSelectedTomador(tomador);
    setFormOpen(true);
  };
  const handleDeactivate = (tomador: Tomador) => {
    setTomadorToDelete(tomador);
    setDeleteDialogOpen(true);
  };
  const handlePermanentDelete = (tomador: Tomador) => {
    setTomadorToDelete(tomador);
    setPermanentDeleteDialogOpen(true);
  };
  const handleReactivate = (tomador: Tomador) => reactivateMutation.mutate(tomador.id);
  const handleNew = () => {
    setSelectedTomador(null);
    setFormOpen(true);
  };

  const formatCurrency = (value?: number) => {
    if (!value) return null;
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  };

  const getFinancialStatus = (tomador: Tomador) => {
    const doc = onlyDigits(tomador.cpf_cnpj);
    return doc ? financialStatusMap[doc] : undefined;
  };

  const financialBadge = (tomador: Tomador) => {
    const status = getFinancialStatus(tomador);
    if (!status) return null;
    const label = FIN_STATUS_LABEL[status] || status;
    const positive = status === "em_dia";
    return (
      <Badge
        variant="outline"
        className={cn(
          "text-[11px] font-medium",
          positive
            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400"
            : "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400",
        )}
      >
        {label}
      </Badge>
    );
  };

  const renderActionsMenu = (tomador: Tomador) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Ações de ${tomador.nome}`}
          className={cn("h-8 w-8 shrink-0", isDark && "hover:bg-white/10 text-gray-300")}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(isDark && "bg-[#161b22] border-white/10")}>
        <DropdownMenuItem onClick={() => handleEdit(tomador)} className={cn(isDark && "text-white focus:bg-white/10")}>
          <Eye className="h-4 w-4 mr-2" /> Visualizar / Editar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleEdit(tomador)} className={cn(isDark && "text-white focus:bg-white/10")}>
          <Pencil className="h-4 w-4 mr-2" /> Editar cadastro
        </DropdownMenuItem>
        <DropdownMenuSeparator className={cn(isDark && "bg-white/10")} />
        {tomador.ativo ? (
          <DropdownMenuItem
            onClick={() => handleDeactivate(tomador)}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4 mr-2" /> Desativar
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onClick={() => handleReactivate(tomador)} className={cn(isDark && "text-white focus:bg-white/10")}>
              <RotateCcw className="h-4 w-4 mr-2" /> Reativar
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => handlePermanentDelete(tomador)}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" /> Excluir permanentemente
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className={theme.textSecondary}>Selecione uma empresa para ver os tomadores.</p>
      </div>
    );
  }

  const cardBase = isDark ? "bg-[#161b22] border-white/10" : "bg-card border-border/70";

  return (
    <div className="space-y-4 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 w-full min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={cn("p-2.5 rounded-xl shrink-0", isDark ? "bg-[#9b8a54]/20" : "bg-primary/10")}>
              <Users className={cn("h-5 w-5", isDark ? "text-[#9b8a54]" : "text-primary")} />
            </div>
            <div className="min-w-0">
              <h1 className={cn("text-lg sm:text-xl font-semibold leading-tight truncate", theme.textPrimary)}>
                Gestão de Clientes
              </h1>
              <p className={cn("text-xs sm:text-sm truncate", theme.textSecondary)}>
                Gerencie seus clientes, cadastros e relacionamentos
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
              className={cn(isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]")}
            >
              <Upload className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Importar</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const ativos = (tomadores || []).filter((t) => t.ativo) as TomadorExportData[];
                exportTomadoresToXLSX(ativos, selectedCompany?.razao_social || selectedCompany?.nome_fantasia || "empresa");
                toast.success(`Exportado ${ativos.length} tomador(es)`);
              }}
              className={cn(isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]")}
            >
              <Download className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Exportar</span>
            </Button>
            <Button
              onClick={handleNew}
              size="sm"
              className={cn("shadow-sm", isDark && "bg-[#9b8a54] hover:bg-[#b09a5c] text-white")}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Novo Cliente
            </Button>
          </div>
        </div>

        {/* Indicadores */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Card className={cn("rounded-xl shadow-sm", cardBase)}>
            <CardContent className="p-3">
              <p className={cn("text-[11px] sm:text-xs", theme.textSecondary)}>Total de clientes</p>
              <p className={cn("text-lg sm:text-2xl font-semibold", theme.textPrimary)}>{(tomadores || []).length}</p>
            </CardContent>
          </Card>
          <Card className={cn("rounded-xl shadow-sm", cardBase)}>
            <CardContent className="p-3">
              <p className={cn("text-[11px] sm:text-xs", theme.textSecondary)}>Ativos</p>
              <p className="text-lg sm:text-2xl font-semibold text-emerald-600 dark:text-emerald-400">{activeCount}</p>
            </CardContent>
          </Card>
          <Card className={cn("rounded-xl shadow-sm", cardBase)}>
            <CardContent className="p-3">
              <p className={cn("text-[11px] sm:text-xs", theme.textSecondary)}>Inativos</p>
              <p className={cn("text-lg sm:text-2xl font-semibold", isDark ? "text-gray-300" : "text-slate-500")}>{inactiveCount}</p>
            </CardContent>
          </Card>
        </div>

        {/* Pesquisa em destaque (sempre visível) */}
        {!hideSearch && (
          <div className="relative w-full min-w-0">
            <Search className={cn(
              "absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none",
              isDark ? "text-gray-400" : "text-muted-foreground",
            )} />
            <Input
              type="search"
              placeholder="Buscar por nome, CPF/CNPJ ou telefone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={cn(
                "pl-9 pr-9 w-full min-w-0 h-11 rounded-xl",
                isDark && "bg-[#161b22] border-white/10 text-white placeholder:text-gray-500",
              )}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Limpar busca"
                className={cn(
                  "absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg",
                  isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-muted text-muted-foreground",
                )}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className={cn("w-[140px] h-9", isDark && "bg-[#161b22] border-white/10 text-white")}>
              <SelectValue placeholder="Situação" />
            </SelectTrigger>
            <SelectContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
              <SelectItem value="ativos" className={cn(isDark && "text-white focus:bg-white/5")}>Ativos</SelectItem>
              <SelectItem value="inativos" className={cn(isDark && "text-white focus:bg-white/5")}>
                Inativos {inactiveCount > 0 && `(${inactiveCount})`}
              </SelectItem>
              <SelectItem value="todos" className={cn(isDark && "text-white focus:bg-white/5")}>Todos</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant={onlyIrregular ? "default" : "outline"}
            size="sm"
            onClick={() => setOnlyIrregular((v) => !v)}
            className={cn(
              "h-9",
              onlyIrregular
                ? (isDark ? "bg-[#9b8a54] hover:bg-[#b09a5c] text-white" : "")
                : (isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]"),
            )}
          >
            <AlertTriangle className="h-4 w-4 mr-1.5" />
            Com irregularidade
          </Button>

          <Button
            variant={selectionMode ? "default" : "outline"}
            size="sm"
            onClick={toggleSelectionMode}
            className={cn(
              "h-9",
              selectionMode
                ? (isDark ? "bg-[#9b8a54] hover:bg-[#b09a5c] text-white" : "")
                : (isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]"),
            )}
          >
            <CheckSquare className="h-4 w-4 mr-1.5" />
            {selectionMode ? "Selecionando" : "Selecionar"}
          </Button>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className={cn("h-9", isDark && "text-gray-300 hover:bg-white/10")}
            >
              <SlidersHorizontal className="h-4 w-4 mr-1.5" />
              Limpar filtros
            </Button>
          )}

          {selectionMode && selectedIds.length > 0 && (
            <Button size="sm" onClick={() => setBulkEditOpen(true)} className="h-9 bg-blue-600 hover:bg-blue-700 text-white">
              <Pencil className="h-4 w-4 mr-1.5" />
              Editar {selectedIds.length}
            </Button>
          )}
        </div>
      </div>

      {/* Avisos de irregularidades (compacto, expansível) */}
      <CustomerIrregularitiesPanel
        irregularities={irregularities}
        isLoading={loadingIrregularities}
        isDark={isDark}
        onOpenCustomer={handleOpenCustomerById}
      />

      {searchTerm && (
        <p className={cn("text-xs sm:text-sm", theme.textSecondary)}>
          Mostrando {filteredTomadores.length} de {(tomadores || []).length} cliente(s) para "{searchTerm}"
        </p>
      )}

      {/* Barra de seleção */}
      {selectionMode && filteredTomadores.length > 0 && (
        <div className={cn(
          "flex items-center justify-between gap-3 p-3 rounded-xl",
          isDark ? "bg-[#21262d] border border-white/10" : "bg-muted/50 border",
        )}>
          <div className="flex items-center gap-3">
            <Checkbox
              checked={selectedIds.length === filteredTomadores.length && filteredTomadores.length > 0}
              onCheckedChange={(checked) => (checked ? selectAll() : deselectAll())}
              className={cn(isDark && "border-white/20")}
            />
            <span className={cn("text-sm", theme.textSecondary)}>
              {selectedIds.length > 0 ? `${selectedIds.length} de ${filteredTomadores.length} selecionado(s)` : "Selecionar todos"}
            </span>
          </div>
          {selectedIds.length > 0 && (
            <Button variant="ghost" size="sm" onClick={deselectAll} className={cn(isDark && "hover:bg-white/10 text-gray-400")}>
              <X className="h-4 w-4 mr-1" /> Limpar
            </Button>
          )}
        </div>
      )}

      {isLoading ? (
        <p className={cn("text-center py-8", theme.textSecondary)}>Carregando...</p>
      ) : filteredTomadores.length > 0 ? (
        <>
          {/* Desktop: listagem em tabela */}
          <Card className={cn("hidden lg:block rounded-xl shadow-sm overflow-hidden", cardBase)}>
            <div className="grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_auto] gap-3 px-4 py-2.5 border-b border-border/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Cliente</span>
              <span>Contato</span>
              <span>Situação</span>
              <span className="text-right pr-1">Ações</span>
            </div>
            <div className="divide-y divide-border/50">
              {filteredTomadores.map((tomador) => (
                <div
                  key={tomador.id}
                  className={cn(
                    "grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_auto] gap-3 px-4 py-3 items-center transition-colors",
                    isDark ? "hover:bg-white/5" : "hover:bg-muted/40",
                    !tomador.ativo && "opacity-60",
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {selectionMode && (
                      <Checkbox
                        checked={selectedIds.includes(tomador.id)}
                        onCheckedChange={() => toggleSelection(tomador.id)}
                        className={cn(isDark && "border-white/20")}
                      />
                    )}
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className={cn("text-xs font-semibold", isDark ? "bg-[#9b8a54]/25 text-[#c4b478]" : "bg-primary/10 text-primary")}>
                        {getInitials(tomador.nome)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className={cn("font-medium truncate", theme.textPrimary)}>{tomador.nome}</p>
                        {irregularCustomerIds.has(tomador.id) && (
                          <span title="Este cliente possui avisos de irregularidade no cadastro">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          </span>
                        )}
                      </div>
                      <p className={cn("text-xs truncate", theme.textSecondary)}>
                        {tomador.cpf_cnpj || "CPF/CNPJ não informado"}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    {tomador.telefone && (
                      <p className={cn("text-xs flex items-center gap-1 truncate", theme.textSecondary)}>
                        <Phone className="h-3 w-3 shrink-0" /> {tomador.telefone}
                      </p>
                    )}
                    {tomador.email && (
                      <p className={cn("text-xs flex items-center gap-1 truncate", theme.textSecondary)}>
                        <Mail className="h-3 w-3 shrink-0" /> <span className="truncate">{tomador.email}</span>
                      </p>
                    )}
                    {!tomador.telefone && !tomador.email && (
                      <p className={cn("text-xs", theme.textMuted)}>Sem contato cadastrado</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[11px]",
                        tomador.ativo
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400"
                          : isDark ? "bg-white/10 text-gray-400 border-white/10" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {tomador.ativo ? "Ativo" : "Inativo"}
                    </Badge>
                    {financialBadge(tomador)}
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    {renderActionsMenu(tomador)}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Tablet / Celular: cartões */}
          <div className="grid gap-3 lg:hidden">
            {filteredTomadores.map((tomador) => (
              <Card
                key={tomador.id}
                className={cn(
                  "rounded-xl shadow-sm transition-colors",
                  cardBase,
                  !tomador.ativo && "opacity-60 border-dashed",
                )}
              >
                <CardContent className="p-3.5">
                  <div className="flex items-start gap-3">
                    {selectionMode && (
                      <Checkbox
                        checked={selectedIds.includes(tomador.id)}
                        onCheckedChange={() => toggleSelection(tomador.id)}
                        className={cn("mt-1 shrink-0", isDark && "border-white/20")}
                      />
                    )}
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarFallback className={cn("text-sm font-semibold", isDark ? "bg-[#9b8a54]/25 text-[#c4b478]" : "bg-primary/10 text-primary")}>
                        {getInitials(tomador.nome)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className={cn("font-semibold truncate", theme.textPrimary)}>{tomador.nome}</p>
                            {irregularCustomerIds.has(tomador.id) && (
                              <span title="Este cliente possui avisos de irregularidade no cadastro">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              </span>
                            )}
                          </div>
                          <p className={cn("text-xs mt-0.5", theme.textSecondary)}>
                            {tomador.cpf_cnpj || "CPF/CNPJ não informado"}
                          </p>
                        </div>
                        {renderActionsMenu(tomador)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[11px]",
                            tomador.ativo
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400"
                              : isDark ? "bg-white/10 text-gray-400 border-white/10" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {tomador.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                        {financialBadge(tomador)}
                        {tomador.valor_servico_padrao ? (
                          <Badge variant="secondary" className={cn("text-[11px]", isDark && "bg-[#9b8a54]/20 text-[#c4b478]")}>
                            {formatCurrency(tomador.valor_servico_padrao)}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                        {tomador.telefone && (
                          <span className={cn("inline-flex items-center gap-1 text-xs", theme.textSecondary)}>
                            <Phone className="h-3 w-3" /> {tomador.telefone}
                          </span>
                        )}
                        {tomador.email && (
                          <span className={cn("inline-flex items-center gap-1 text-xs min-w-0", theme.textSecondary)}>
                            <Mail className="h-3 w-3 shrink-0" /> <span className="truncate">{tomador.email}</span>
                          </span>
                        )}
                      </div>
                      {formatEndereco(tomador) && (
                        <p className={cn("text-xs mt-1 flex items-center gap-1", theme.textSecondary)}>
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="line-clamp-1">{formatEndereco(tomador)}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      ) : (
        <Card className={cn("rounded-xl", cardBase)}>
          <CardContent className={cn("text-center py-10", theme.textSecondary)}>
            <Users className={cn("h-12 w-12 mx-auto mb-4 opacity-50", isDark && "text-gray-600")} />
            {searchTerm ? (
              <>
                <p className={theme.textSecondary}>Nenhum cliente encontrado para "{searchTerm}"</p>
                <p className={cn("text-sm mt-1", theme.textSecondary)}>
                  Tente buscar por outro nome, documento, telefone, e-mail ou cidade
                </p>
                <Button variant="outline" size="sm" onClick={() => setSearchTerm("")} className="mt-4">
                  Limpar busca
                </Button>
              </>
            ) : statusFilter === "inativos" ? (
              <>
                <p className={theme.textSecondary}>Nenhum tomador inativo</p>
                <p className={cn("text-sm mt-1", theme.textSecondary)}>Tomadores desativados aparecerão aqui</p>
              </>
            ) : onlyIrregular ? (
              <>
                <p className={theme.textSecondary}>Nenhum cliente com irregularidade</p>
                <Button variant="outline" size="sm" onClick={() => setOnlyIrregular(false)} className="mt-4">
                  Ver todos os clientes
                </Button>
              </>
            ) : (
              <>
                <p className={theme.textSecondary}>Nenhum tomador cadastrado</p>
                <p className={cn("text-sm mt-1", theme.textSecondary)}>
                  Cadastre seus clientes para facilitar a emissão de NFS-e
                </p>
                <Button onClick={handleNew} className={cn("mt-4", isDark && "bg-[#9b8a54] hover:bg-[#b09a5c] text-white")}>
                  <Plus className="h-4 w-4 mr-2" /> Cadastrar Primeiro Tomador
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <TomadorFormDialog open={formOpen} onOpenChange={setFormOpen} tomador={selectedTomador} />
      <TomadorImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <TomadorBulkEditDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        selectedIds={selectedIds}
        onSuccess={handleBulkEditSuccess}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>Desativar Tomador</AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja desativar "{tomadorToDelete?.nome}"?
              O tomador será movido para inativos e poderá ser reativado posteriormente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-transparent border-white/10 text-white hover:bg-white/5")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => tomadorToDelete && deactivateMutation.mutate(tomadorToDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={permanentDeleteDialogOpen} onOpenChange={setPermanentDeleteDialogOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Excluir Permanentemente
            </AlertDialogTitle>
            <AlertDialogDescription className={cn("space-y-2", theme.textSecondary)}>
              <p>
                Tem certeza que deseja excluir <strong className={theme.textPrimary}>permanentemente</strong> "{tomadorToDelete?.nome}"?
              </p>
              <p className="text-destructive font-medium">
                Esta ação NÃO pode ser desfeita. Todos os dados deste tomador serão removidos do sistema.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-transparent border-white/10 text-white hover:bg-white/5")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => tomadorToDelete && permanentDeleteMutation.mutate(tomadorToDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir Permanentemente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
