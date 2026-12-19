import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Plus, Pencil, Trash2, Users, Building2, Mail, Phone, Download, Upload, MapPin, RotateCcw, AlertTriangle, CheckSquare, X, Search } from "lucide-react";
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
  // Dados do Prestador
  prestador_simples_nacional?: boolean;
  prestador_regime_tributario?: string;
  // Localização
  tomador_localizado?: string;
  local_prestacao_pais?: string;
  local_prestacao_municipio?: string;
  local_prestacao_uf?: string;
  // Redução de Base
  possui_reducao_base?: boolean;
  reducao_tipo?: string;
  reducao_valor?: number;
  // Tributação Federal
  tributacao_federal_codigo?: string;
  retencao_pis_cofins_csll?: string;
  aliquota_pis?: number;
  aliquota_cofins?: number;
  aliquota_csll?: number;
  // ISSQN
  issqn_suspenso?: boolean;
  issqn_retido_tomador?: boolean;
  issqn_beneficio_municipal?: boolean;
  aliquota_iss?: number;
}

const formatEndereco = (tomador: Tomador): string | null => {
  // Try new separate fields first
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
  
  if (parts.length > 0) {
    return parts.join(" - ");
  }
  
  // Fallback to legacy single field
  if (tomador.endereco) {
    return tomador.endereco;
  }
  
  return null;
};

interface TomadoresListProps {
  /** Busca controlada pelo componente pai (ex.: barra de pesquisa fixa abaixo das abas). */
  searchTerm?: string;
  onSearchTermChange?: (value: string) => void;
  /** Oculta a barra de pesquisa interna quando o pai já exibe uma barra própria. */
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

  // Filtrar tomadores baseado no status e na busca (qualquer informação do cliente)
  const filteredTomadores = (tomadores || []).filter(t => {
    const matchesStatus =
      statusFilter === "todos" ? true : statusFilter === "ativos" ? t.ativo : !t.ativo;
    if (!matchesStatus) return false;

    const normalize = (value?: string | null) =>
      (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const onlyDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");
    const tokens = normalize(searchTerm).split(" ").filter(Boolean);
    if (tokens.length === 0) return true;

    const haystack = normalize([
      t.nome,
      t.cpf_cnpj,
      t.email,
      t.telefone,
      t.endereco,
      t.endereco_rua,
      t.endereco_numero,
      t.endereco_bairro,
      t.endereco_cidade,
      t.endereco_uf,
      t.endereco_cep,
      t.descricao_servico_padrao,
      t.cnae_servico,
      t.observacoes,
      t.ativo ? "ativo" : "inativo",
    ].filter(Boolean).join(" "));
    const digitsHaystack = [onlyDigits(t.cpf_cnpj), onlyDigits(t.telefone), onlyDigits(t.endereco_cep)].join(" ");

    return tokens.every((token) => {
      if (haystack.includes(token)) return true;
      const d = onlyDigits(token);
      return d.length >= 2 && /^[\d.\-/()+]+$/.test(token) && digitsHaystack.includes(d);
    });
  });

  const inactiveCount = tomadores?.filter(t => !t.ativo).length || 0;

  // Avisos de irregularidades no cadastro (telefone/documento inválido, duplicidades, endereço incompleto)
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
  const irregularCustomerIds = new Set(
    irregularities.map((i) => i.customerId).filter((id): id is string => !!id),
  );
  const handleOpenCustomerById = (customerId: string) => {
    const tomador = (tomadores || []).find((t) => t.id === customerId);
    if (tomador) handleEdit(tomador);
  };

  // Toggle selection of a single tomador
  const toggleSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Select all visible tomadores
  const selectAll = () => {
    setSelectedIds(filteredTomadores.map((t) => t.id));
  };

  // Deselect all
  const deselectAll = () => {
    setSelectedIds([]);
  };

  // Toggle selection mode
  const toggleSelectionMode = () => {
    if (selectionMode) {
      setSelectedIds([]);
    }
    setSelectionMode(!selectionMode);
  };

  // Clear selection after bulk edit success
  const handleBulkEditSuccess = () => {
    setSelectedIds([]);
    setSelectionMode(false);
  };

  // Soft delete (desativar)
  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("tomadores")
        .update({ ativo: false })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tomador desativado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
      setDeleteDialogOpen(false);
      setTomadorToDelete(null);
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao desativar tomador");
    },
  });

  // Reativar
  const reactivateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("tomadores")
        .update({ ativo: true })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tomador reativado com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao reativar tomador");
    },
  });

  // Exclusão permanente
  const permanentDeleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("tomadores")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Tomador excluído permanentemente!");
      queryClient.invalidateQueries({ queryKey: ["tomadores"] });
      queryClient.invalidateQueries({ queryKey: ["tomadores-financeiro"] });
      setPermanentDeleteDialogOpen(false);
      setTomadorToDelete(null);
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao excluir tomador");
    },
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

  const handleReactivate = (tomador: Tomador) => {
    reactivateMutation.mutate(tomador.id);
  };

  const handleNew = () => {
    setSelectedTomador(null);
    setFormOpen(true);
  };

  const formatCurrency = (value?: number) => {
    if (!value) return null;
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className={theme.textSecondary}>
          Selecione uma empresa para ver os tomadores.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col gap-3 w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className={cn(
              "p-2 rounded-lg",
              isDark ? "bg-[#9b8a54]/20" : "bg-primary/10"
            )}>
              <Users className={cn("h-5 w-5", isDark ? "text-[#9b8a54]" : "text-primary")} />
            </div>
            <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>
              Meus Clientes (Tomadores)
            </h2>
          </div>
          <Button 
            onClick={handleNew} 
            size="sm"
            className={cn(
              isDark && "bg-[#9b8a54] hover:bg-[#b09a5c] text-white"
            )}
          >
            <Plus className="h-4 w-4 mr-2" />
            Novo Tomador
          </Button>
        </div>

        {/* Barra de pesquisa (sempre visível em desktop, tablet e celular) */}
        {!hideSearch && (
          <div className="relative w-full min-w-0">
            <Search className={cn(
              "absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none",
              isDark ? "text-gray-400" : "text-muted-foreground"
            )} />
            <Input
              type="search"
              placeholder="Buscar cliente por nome, CPF/CNPJ ou telefone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={cn(
                "pl-9 pr-9 w-full min-w-0",
                isDark && "bg-[#161b22] border-white/10 text-white placeholder:text-gray-500"
              )}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Limpar busca"
                className={cn(
                  "absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded",
                  isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-muted text-muted-foreground"
                )}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className={cn(
              "w-[130px]",
              isDark && "bg-[#161b22] border-white/10 text-white"
            )}>
              <SelectValue placeholder="Filtrar status" />
            </SelectTrigger>
            <SelectContent className={cn(
              isDark && "bg-[#161b22] border-white/10"
            )}>
              <SelectItem value="ativos" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                Ativos
              </SelectItem>
              <SelectItem value="inativos" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                Inativos {inactiveCount > 0 && `(${inactiveCount})`}
              </SelectItem>
              <SelectItem value="todos" className={cn(isDark && "text-white hover:bg-white/5 focus:bg-white/5")}>
                Todos
              </SelectItem>
            </SelectContent>
          </Select>

          <div className={cn("w-px h-6 mx-1", isDark ? "bg-white/10" : "bg-border")} />
          
          <Button 
            variant={selectionMode ? "default" : "outline"}
            size="sm" 
            onClick={toggleSelectionMode}
            className={cn(
              selectionMode 
                ? (isDark ? "bg-[#9b8a54] hover:bg-[#b09a5c] text-white" : "")
                : (isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]")
            )}
          >
            <CheckSquare className="h-4 w-4 mr-2" />
            {selectionMode ? "Selecionando" : "Selecionar"}
          </Button>
          
          {selectionMode && selectedIds.length > 0 && (
            <Button 
              size="sm" 
              onClick={() => setBulkEditOpen(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Pencil className="h-4 w-4 mr-2" />
              Editar {selectedIds.length} selecionado(s)
            </Button>
          )}

          <div className="flex-1" />

          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => {
              const tomadoresAtivos = (tomadores || []).filter(t => t.ativo) as TomadorExportData[];
              exportTomadoresToXLSX(tomadoresAtivos, selectedCompany?.razao_social || selectedCompany?.nome_fantasia || "empresa");
              toast.success(`Exportado ${tomadoresAtivos.length} tomador(es)`);
            }}
            className={cn(
              isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]"
            )}
          >
            <Download className="h-4 w-4 mr-2" />
            Exportar {tomadores && tomadores.filter(t => t.ativo).length > 0 ? `(${tomadores.filter(t => t.ativo).length})` : ""}
          </Button>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setImportOpen(true)}
            className={cn(
              isDark && "bg-[#161b22] border-white/10 text-white hover:bg-[#21262d]"
            )}
          >
            <Upload className="h-4 w-4 mr-2" />
            Importar
          </Button>
        </div>
      </div>

      <p className={cn("text-sm", theme.textSecondary)}>
        Cadastre seus clientes aqui para agilizar a solicitação de Notas Fiscais de Serviço.
      </p>

      {/* Avisos de irregularidades no cadastro */}
      <CustomerIrregularitiesPanel
        irregularities={irregularities}
        isLoading={loadingIrregularities}
        isDark={isDark}
        onOpenCustomer={handleOpenCustomerById}
      />

      {searchTerm && (
        <p className={cn("text-sm", theme.textSecondary)}>
          Mostrando {filteredTomadores.length} de {(tomadores || []).length} cliente(s) para "{searchTerm}"
        </p>
      )}

      {/* Selection bar */}
      {selectionMode && filteredTomadores && filteredTomadores.length > 0 && (
        <div className={cn(
          "flex items-center justify-between gap-3 p-3 rounded-lg",
          isDark ? "bg-[#21262d] border border-white/10" : "bg-muted/50 border"
        )}>
          <div className="flex items-center gap-3">
            <Checkbox
              checked={selectedIds.length === filteredTomadores.length && filteredTomadores.length > 0}
              onCheckedChange={(checked) => {
                if (checked) {
                  selectAll();
                } else {
                  deselectAll();
                }
              }}
              className={cn(isDark && "border-white/20")}
            />
            <span className={cn("text-sm", theme.textSecondary)}>
              {selectedIds.length > 0 
                ? `${selectedIds.length} de ${filteredTomadores.length} selecionado(s)` 
                : "Selecionar todos"}
            </span>
          </div>
          <div className="flex gap-2">
            {selectedIds.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={deselectAll}
                className={cn(isDark && "hover:bg-white/10 text-gray-400")}
              >
                <X className="h-4 w-4 mr-1" />
                Limpar
              </Button>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <p className={cn("text-center py-8", theme.textSecondary)}>Carregando...</p>
      ) : filteredTomadores && filteredTomadores.length > 0 ? (
        <div className="grid gap-3">
          {filteredTomadores.map((tomador) => (
            <Card 
              key={tomador.id} 
              className={cn(
                "transition-colors",
                isDark 
                  ? "bg-[#161b22] border-white/5 hover:bg-[#21262d]" 
                  : "hover:bg-muted/50",
                !tomador.ativo && "opacity-60 border-dashed"
              )}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    {/* Checkbox for selection mode */}
                    {selectionMode && (
                      <Checkbox
                        checked={selectedIds.includes(tomador.id)}
                        onCheckedChange={() => toggleSelection(tomador.id)}
                        className={cn("mt-1 shrink-0", isDark && "border-white/20")}
                      />
                    )}
                    <div className={cn(
                      "p-2 rounded-lg shrink-0",
                      tomador.ativo 
                        ? (isDark ? "bg-[#9b8a54]/20" : "bg-primary/10")
                        : (isDark ? "bg-white/5" : "bg-muted")
                    )}>
                      <Building2 className={cn(
                        "h-4 w-4",
                        tomador.ativo 
                          ? (isDark ? "text-[#9b8a54]" : "text-primary")
                          : (isDark ? "text-gray-500" : "text-muted-foreground")
                      )} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className={cn("font-medium truncate", theme.textPrimary)}>
                          {tomador.nome}
                        </p>
                        {irregularCustomerIds.has(tomador.id) && (
                          <span title="Este cliente possui avisos de irregularidade no cadastro">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          </span>
                        )}
                        {!tomador.ativo && (
                          <Badge 
                            variant="secondary" 
                            className={cn(
                              "text-xs",
                              isDark && "bg-white/10 text-gray-400 border-white/10"
                            )}
                          >
                            Inativo
                          </Badge>
                        )}
                      </div>
                      <p className={cn("text-sm", theme.textSecondary)}>
                        {tomador.cpf_cnpj}
                      </p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                        {tomador.email && (
                          <span className={cn(
                            "inline-flex items-center gap-1 text-xs",
                            theme.textSecondary
                          )}>
                            <Mail className="h-3 w-3" />
                            {tomador.email}
                          </span>
                        )}
                        {tomador.telefone && (
                          <span className={cn(
                            "inline-flex items-center gap-1 text-xs",
                            theme.textSecondary
                          )}>
                            <Phone className="h-3 w-3" />
                            {tomador.telefone}
                          </span>
                        )}
                      </div>
                      {formatEndereco(tomador) && (
                        <p className={cn(
                          "text-xs mt-1 flex items-center gap-1",
                          theme.textSecondary
                        )}>
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="line-clamp-1">{formatEndereco(tomador)}</span>
                        </p>
                      )}
                      {tomador.descricao_servico_padrao && (
                        <p className={cn(
                          "text-xs mt-2 line-clamp-1",
                          theme.textSecondary
                        )}>
                          Serviço: {tomador.descricao_servico_padrao}
                        </p>
                      )}
                      {tomador.valor_servico_padrao && (
                        <Badge 
                          variant="secondary" 
                          className={cn(
                            "mt-2",
                            isDark && "bg-[#9b8a54]/20 text-[#c4b478] border-[#9b8a54]/30"
                          )}
                        >
                          Valor padrão: {formatCurrency(tomador.valor_servico_padrao)}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {tomador.ativo ? (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(tomador)}
                          className={cn(isDark && "hover:bg-white/10")}
                        >
                          <Pencil className={cn("h-4 w-4", isDark && "text-gray-400")} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeactivate(tomador)}
                          className={cn(isDark && "hover:bg-red-500/10")}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleReactivate(tomador)}
                          title="Reativar"
                          className={cn(isDark && "hover:bg-[#9b8a54]/20")}
                        >
                          <RotateCcw className={cn(
                            "h-4 w-4",
                            isDark ? "text-[#9b8a54]" : "text-primary"
                          )} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handlePermanentDelete(tomador)}
                          title="Excluir permanentemente"
                          className={cn(isDark && "hover:bg-red-500/10")}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className={cn(
          isDark && "bg-[#161b22] border-white/5"
        )}>
          <CardContent className={cn("text-center py-8", theme.textSecondary)}>
            <Users className={cn(
              "h-12 w-12 mx-auto mb-4 opacity-50",
              isDark && "text-gray-600"
            )} />
            {searchTerm ? (
              <>
                <p className={theme.textSecondary}>Nenhum cliente encontrado para "{searchTerm}"</p>
                <p className={cn("text-sm mt-1", theme.textSecondary)}>
                  Tente buscar por outro nome, documento, telefone, e-mail ou cidade
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSearchTerm("")}
                  className="mt-4"
                >
                  Limpar busca
                </Button>
              </>
            ) : statusFilter === "inativos" ? (
              <>
                <p className={theme.textSecondary}>Nenhum tomador inativo</p>
                <p className={cn("text-sm mt-1", theme.textSecondary)}>
                  Tomadores desativados aparecerão aqui
                </p>
              </>
            ) : (
              <>
                <p className={theme.textSecondary}>Nenhum tomador cadastrado</p>
                <p className={cn("text-sm mt-1", theme.textSecondary)}>
                  Cadastre seus clientes para facilitar a emissão de NFS-e
                </p>
                <Button 
                  onClick={handleNew} 
                  className={cn(
                    "mt-4",
                    isDark && "bg-[#9b8a54] hover:bg-[#b09a5c] text-white"
                  )}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Cadastrar Primeiro Tomador
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <TomadorFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        tomador={selectedTomador}
      />

      <TomadorImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
      />

      <TomadorBulkEditDialog
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        selectedIds={selectedIds}
        onSuccess={handleBulkEditSuccess}
      />

      {/* Dialog de desativar (soft delete) */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className={cn(
          isDark && "bg-[#161b22] border-white/10"
        )}>
          <AlertDialogHeader>
            <AlertDialogTitle className={theme.textPrimary}>
              Desativar Tomador
            </AlertDialogTitle>
            <AlertDialogDescription className={theme.textSecondary}>
              Tem certeza que deseja desativar "{tomadorToDelete?.nome}"? 
              O tomador será movido para inativos e poderá ser reativado posteriormente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(
              isDark && "bg-transparent border-white/10 text-white hover:bg-white/5"
            )}>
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

      {/* Dialog de exclusão permanente */}
      <AlertDialog open={permanentDeleteDialogOpen} onOpenChange={setPermanentDeleteDialogOpen}>
        <AlertDialogContent className={cn(
          isDark && "bg-[#161b22] border-white/10"
        )}>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Excluir Permanentemente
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
            <AlertDialogCancel className={cn(
              isDark && "bg-transparent border-white/10 text-white hover:bg-white/5"
            )}>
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
