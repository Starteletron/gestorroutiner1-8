import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Building2,
  FileText,
  User,
  Edit,
  Save,
  X,
  AlertTriangle,
  CreditCard,
  Loader2,
  Copy,
  FolderOpen,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import { format, differenceInDays, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { FiscalMovementNotice } from "./FiscalMovementNotice";
import { FiscalResponsaveisTecnicosPanel } from "./FiscalResponsaveisTecnicosPanel";

interface GovAccess {
  prefeitura_login?: string;
  prefeitura_senha?: string;
  prefeitura_url?: string;
  estado_login?: string;
  estado_senha?: string;
  estado_url?: string;
  receita_login?: string;
  receita_senha?: string;
  receita_codigo_acesso?: string;
}

interface Company {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  tipo_atividade: string | null;
  regime_tributario: string | null;
  inscricao_estadual: string | null;
  inscricao_municipal: string | null;
  possui_parcelamento_ativo: boolean;
  diretorio_raiz?: string | null;
  diretorio_notas_fiscais?: string | null;
  ultima_dief_protocolo?: string | null;
  ultima_dief_competencia?: string | null;
  configuracoes?: {
    gov_access?: GovAccess;
    [key: string]: any;
  } | null;
}

interface CompanyMember {
  id: string;
  nome: string;
  cpf: string | null;
  funcao: string | null;
}

interface Installment {
  id: string;
  numero_processo: string | null;
  orgao: string;
  tipo: string;
  total_parcelas: number;
  parcelas_pagas: number | null;
  valor_parcela: number;
  dia_vencimento: number;
  status: string;
  observacao: string | null;
}

const govAccessOf = (c: Company) => c.configuracoes?.gov_access;

interface FiscalCompanyHeaderProps {
  company: Company;
  competenceAnoMes: string;
  /** Abre a aba Notas Fiscais a partir do aviso de movimentação. */
  onOpenNotes?: () => void;
}

export function FiscalCompanyHeader({ company, competenceAnoMes, onOpenNotes }: FiscalCompanyHeaderProps) {
  const hasGovAccess = !!(govAccessOf(company)?.prefeitura_login || govAccessOf(company)?.estado_login || govAccessOf(company)?.receita_login);
  const queryClient = useQueryClient();
  const [isEditingIE, setIsEditingIE] = useState(false);
  const [inscricaoEstadual, setInscricaoEstadual] = useState("");
  const [isInstallmentSheetOpen, setIsInstallmentSheetOpen] = useState(false);
  const [editingInstallment, setEditingInstallment] = useState<Installment | null>(null);
  const [showGovPasswords, setShowGovPasswords] = useState({
    prefeitura: false,
    estado: false,
    receita: false,
  });

  const govAccess = company.configuracoes?.gov_access;

  // Fetch sócio responsável
  const { data: socioResponsavel } = useQuery({
    queryKey: ["company-socio", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, cpf, funcao")
        .eq("company_id", company.id)
        .or("funcao.ilike.%sócio%,funcao.ilike.%socio%,funcao.ilike.%administrador%")
        .limit(1)
        .maybeSingle();
      
      if (error) throw error;
      return data as CompanyMember | null;
    },
  });
  // Check if company has DIEF obligation and get the MOST RECENT execution that has data
  // (regardless of competence month - shows last protocol entered, e.g. Jan stays visible
  // through Feb/Mar if no new declaration was filed). Falls back to company registration data.
  const { data: diefData } = useQuery({
    queryKey: ["company-dief-data", company.id],
    queryFn: async (): Promise<{ hasDief: boolean; execution: { declaracao_protocolo: string | null; declaracao_chave: string | null } | null }> => {
      // Get the obligation catalog to check if it's DIEF
      const catalogResult = await supabase
        .from("obligation_catalog")
        .select("id")
        .eq("codigo", "DIEF")
        .maybeSingle();

      const diefCatalog = catalogResult.data;

      // Helper: fetch the most recently filled execution (any competence) for DIEF
      const fetchLatestExecution = async () => {
        if (!diefCatalog) return null;
        const obligationResult = await supabase
          .from("company_obligations")
          .select("id")
          .match({ company_id: company.id, obligation_id: diefCatalog.id, habilitada: true })
          .maybeSingle();
        if (!obligationResult.data) return null;

        const { data: executions } = await supabase
          .from("fiscal_workflow_executions")
          .select("declaracao_protocolo, declaracao_chave, competence:competences(ano_mes)")
          .match({ company_id: company.id, obligation_id: diefCatalog.id })
          .not("declaracao_protocolo", "is", null);

        if (!executions || executions.length === 0) return null;

        // Pick the one with the latest competence ano_mes
        const sorted = [...executions].sort((a: any, b: any) => {
          const am = a.competence?.ano_mes || "";
          const bm = b.competence?.ano_mes || "";
          return bm.localeCompare(am);
        });
        const latest: any = sorted[0];
        return {
          declaracao_protocolo: latest.declaracao_protocolo as string | null,
          declaracao_chave: latest.declaracao_chave as string | null,
        };
      };

      // If company has DIEF protocol in registration, prefer latest execution if any
      if (company.ultima_dief_protocolo) {
        const latest = await fetchLatestExecution();
        if (latest?.declaracao_protocolo) {
          return { hasDief: true, execution: latest };
        }
        return {
          hasDief: true,
          execution: {
            declaracao_protocolo: company.ultima_dief_protocolo,
            declaracao_chave: null,
          },
        };
      }

      // No registration data - check if has obligation enabled
      if (!diefCatalog) return { hasDief: false, execution: null };

      const obligationResult = await supabase
        .from("company_obligations")
        .select("id")
        .match({ company_id: company.id, obligation_id: diefCatalog.id, habilitada: true })
        .maybeSingle();

      if (!obligationResult.data) return { hasDief: false, execution: null };

      const latest = await fetchLatestExecution();
      return { hasDief: true, execution: latest };
    },
  });



  // Fetch parcelamentos ativos - always fetch to check if there are any
  const { data: installments, isLoading: isLoadingInstallments } = useQuery({
    queryKey: ["company-installments", company.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_installments")
        .select("*")
        .eq("company_id", company.id)
        .eq("status", "ativo")
        .order("dia_vencimento");
      
      if (error) throw error;
      return data as Installment[];
    },
  });

  // Fetch inadimplência (oldest overdue pending payable)
  const { data: inadimplencia } = useQuery({
    queryKey: ["company-inadimplencia", company.id],
    queryFn: async () => {
      const today = format(new Date(), "yyyy-MM-dd");
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("data_vencimento, valor")
        .eq("company_id", company.id)
        .eq("tipo", "despesa")
        .eq("status", "pendente")
        .lt("data_vencimento", today)
        .order("data_vencimento", { ascending: true });

      if (error) throw error;
      if (!data || data.length === 0) return { dias: 0, count: 0, total: 0 };
      const oldest = parseISO(data[0].data_vencimento);
      const total = data.reduce((s, t) => s + Number(t.valor || 0), 0);
      return {
        dias: differenceInDays(new Date(), oldest),
        count: data.length,
        total,
      };
    },
  });

  // Determine if there are active installments (either from DB or flag)
  const hasActiveInstallments = (installments && installments.length > 0) || company.possui_parcelamento_ativo;

  // Update Inscrição Estadual
  const updateIEMutation = useMutation({
    mutationFn: async (novaIE: string) => {
      const { error } = await supabase
        .from("companies")
        .update({
          inscricao_estadual: novaIE || null,
        })
        .eq("id", company.id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-companies"] });
      queryClient.invalidateQueries({ queryKey: ["company", company.id] });
      setIsEditingIE(false);
      toast.success("Inscrição Estadual atualizada!");
    },
    onError: () => {
      toast.error("Erro ao atualizar Inscrição Estadual");
    },
  });

  // Update installment
  const updateInstallmentMutation = useMutation({
    mutationFn: async (installment: Partial<Installment> & { id: string }) => {
      const { error } = await supabase
        .from("company_installments")
        .update({
          numero_processo: installment.numero_processo,
          parcelas_pagas: installment.parcelas_pagas,
          observacao: installment.observacao,
        })
        .eq("id", installment.id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-installments", company.id] });
      setEditingInstallment(null);
      toast.success("Parcelamento atualizado!");
    },
    onError: () => {
      toast.error("Erro ao atualizar parcelamento");
    },
  });

  const formatCompetence = (anoMes: string) => {
    const [ano, mes] = anoMes.split("-");
    const date = new Date(parseInt(ano), parseInt(mes) - 1, 1);
    return format(date, "MMMM 'de' yyyy", { locale: ptBR });
  };

  const copyToClipboard = async (text: string, label: string) => {
    if (!text || text === "-") {
      toast.info(`${label} não disponível`);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado!`);
    } catch {
      toast.info(text);
    }
  };

  const formatCpf = (cpf: string) => {
    if (!cpf) return "-";
    const cleaned = cpf.replace(/\D/g, "");
    if (cleaned.length !== 11) return cpf;
    return `${cleaned.slice(0, 3)}.${cleaned.slice(3, 6)}.${cleaned.slice(6, 9)}-${cleaned.slice(9)}`;
  };

  const formatCnpj = (cnpj: string) => {
    if (!cnpj) return "-";
    const cleaned = cnpj.replace(/\D/g, "");
    if (cleaned.length !== 14) return cnpj;
    return `${cleaned.slice(0, 2)}.${cleaned.slice(2, 5)}.${cleaned.slice(5, 8)}/${cleaned.slice(8, 12)}-${cleaned.slice(12)}`;
  };

  const getProximoVencimento = (diaVencimento: number) => {
    const hoje = new Date();
    const proximoVencimento = new Date(hoje.getFullYear(), hoje.getMonth(), diaVencimento);
    if (proximoVencimento < hoje) {
      proximoVencimento.setMonth(proximoVencimento.getMonth() + 1);
    }
    return format(proximoVencimento, "dd/MM/yyyy");
  };

  return (
    <Card className="bg-gradient-to-r from-primary/5 to-primary/10 border-primary/20">
      <CardContent className="py-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {/* Razão Social e CNPJ */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Building2 className="h-3 w-3" />
              <span>Razão Social</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-4 w-4 ml-auto"
                onClick={() => copyToClipboard(company.razao_social, "Razão Social")}
                title="Copiar Razão Social"
              >
                <Copy className="h-3 w-3" />
              </Button>
            </div>
            <p className="font-semibold text-sm truncate">{company.razao_social}</p>
            <div className="flex items-center gap-1">
              <p className="text-xs text-muted-foreground">{formatCnpj(company.cnpj)}</p>
              <Button
                variant="ghost"
                size="icon"
                className="h-4 w-4"
                onClick={() => copyToClipboard(company.cnpj, "CNPJ")}
                title="Copiar CNPJ"
              >
                <Copy className="h-3 w-3" />
              </Button>
            </div>
          </div>

          {/* Inscrição Estadual */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <FileText className="h-3 w-3" />
                <span>Inscrição Estadual</span>
              </div>
              <div className="flex items-center gap-1">
                {company.inscricao_estadual && !isEditingIE && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-4 w-4"
                    onClick={() => copyToClipboard(company.inscricao_estadual || "", "Inscrição Estadual")}
                    title="Copiar IE"
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                )}
                {!isEditingIE && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5"
                    onClick={() => {
                      setInscricaoEstadual(company.inscricao_estadual || "");
                      setIsEditingIE(true);
                    }}
                  >
                    <Edit className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>
            {isEditingIE ? (
              <div className="flex items-center gap-1">
                <Input
                  value={inscricaoEstadual}
                  onChange={(e) => setInscricaoEstadual(e.target.value)}
                  className="h-7 text-xs"
                  placeholder="Ex: 123456789"
                />
                <Button
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => updateIEMutation.mutate(inscricaoEstadual)}
                  disabled={updateIEMutation.isPending}
                >
                  <Save className="h-3 w-3" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => setIsEditingIE(false)}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ) : (
              <p className="font-medium text-sm">
                {company.inscricao_estadual || (
                  <span className="text-muted-foreground italic">Não possui</span>
                )}
              </p>
            )}
          </div>

          {/* Sócio Responsável */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <User className="h-3 w-3" />
              <span>Sócio Responsável</span>
              {socioResponsavel?.nome && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 ml-auto"
                  onClick={() => copyToClipboard(socioResponsavel?.nome || "", "Nome do Sócio")}
                  title="Copiar Nome"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              )}
            </div>
            <p className="font-medium text-sm">{socioResponsavel?.nome || "-"}</p>
            <div className="flex items-center gap-1">
              <p className="text-xs text-muted-foreground">
                CPF: {formatCpf(socioResponsavel?.cpf || "")}
              </p>
              {socioResponsavel?.cpf && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4"
                  onClick={() => copyToClipboard(socioResponsavel?.cpf || "", "CPF do Sócio")}
                  title="Copiar CPF"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              )}
            </div>
          </div>

          {/* Regime Tributário */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Regime Tributário</span>
              {company.regime_tributario && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 ml-auto"
                  onClick={() => copyToClipboard(company.regime_tributario || "", "Regime Tributário")}
                  title="Copiar Regime"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              )}
            </div>
            <Badge variant="outline" className="text-xs">
              {company.regime_tributario || "Não definido"}
            </Badge>
          </div>
          {/* Status Inadimplência */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>Situação Financeira</span>
            </div>
            {inadimplencia && inadimplencia.count > 0 ? (
              <div className="space-y-1">
                <Badge variant="destructive" className="text-xs">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Inadimplente há {inadimplencia.dias} {inadimplencia.dias === 1 ? "dia" : "dias"}
                </Badge>
                <p className="text-xs text-muted-foreground">
                  {inadimplencia.count} título(s) · R$ {inadimplencia.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                </p>
              </div>
            ) : (
              <Badge variant="outline" className="text-xs bg-green-500/10 text-green-700 border-green-500/30">
                Em dia
              </Badge>
            )}
          </div>


          {/* Diretório Raiz */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FolderOpen className="h-3 w-3" />
              <span>Diretório Raiz</span>
              {company.diretorio_raiz && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 ml-auto"
                  onClick={() => copyToClipboard(company.diretorio_raiz || "", "Diretório Raiz")}
                  title="Copiar Diretório"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              )}
            </div>
            <p className="font-medium text-sm truncate" title={company.diretorio_raiz || undefined}>
              {company.diretorio_raiz || (
                <span className="text-muted-foreground italic">Não configurado</span>
              )}
            </p>
          </div>

          {/* Diretório Notas Fiscais */}
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FolderOpen className="h-3 w-3" />
              <span>Notas Fiscais</span>
              {company.diretorio_notas_fiscais && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-4 w-4 ml-auto"
                  onClick={() => copyToClipboard(company.diretorio_notas_fiscais || "", "Diretório Notas Fiscais")}
                  title="Copiar Diretório"
                >
                  <Copy className="h-3 w-3" />
                </Button>
              )}
            </div>
            <p className="font-medium text-sm truncate" title={company.diretorio_notas_fiscais || undefined}>
              {company.diretorio_notas_fiscais || (
                <span className="text-muted-foreground italic">Não configurado</span>
              )}
            </p>
          </div>

          {/* DIEF - Protocolo e Chave (do mês anterior) - only show if company has DIEF obligation */}
          {diefData?.hasDief && (
            <>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Protocolo DIEF</span>
                  {diefData.execution?.declaracao_protocolo && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 ml-auto"
                      onClick={() => copyToClipboard(diefData.execution?.declaracao_protocolo || "", "Protocolo DIEF")}
                      title="Copiar Protocolo"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  )}
                </div>
                <p className="font-medium text-sm truncate" title={diefData.execution?.declaracao_protocolo || undefined}>
                  {diefData.execution?.declaracao_protocolo || (
                    <span className="text-muted-foreground italic">Não informado</span>
                  )}
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Chave DIEF</span>
                  {diefData.execution?.declaracao_chave && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 ml-auto"
                      onClick={() => copyToClipboard(diefData.execution?.declaracao_chave || "", "Chave DIEF")}
                      title="Copiar Chave"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  )}
                </div>
                <p className="font-medium text-sm truncate" title={diefData.execution?.declaracao_chave || undefined}>
                  {diefData.execution?.declaracao_chave || (
                    <span className="text-muted-foreground italic">Não informada</span>
                  )}
                </p>
              </div>
            </>
          )}

          {/* Parcelamento Ativo */}
          <div className="space-y-1">
            <div className="text-xs text-muted-foreground">Parcelamento Ativo</div>
            {hasActiveInstallments ? (
              <Sheet open={isInstallmentSheetOpen} onOpenChange={setIsInstallmentSheetOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs bg-orange-500/10 text-orange-700 border-orange-500/30 hover:bg-orange-500/20"
                  >
                    <AlertTriangle className="h-3 w-3 mr-1" />
                    Sim - Ver detalhes
                  </Button>
                </SheetTrigger>
                <SheetContent className="sm:max-w-lg">
                  <SheetHeader>
                    <SheetTitle className="flex items-center gap-2">
                      <CreditCard className="h-5 w-5" />
                      Parcelamentos Ativos
                    </SheetTitle>
                    <SheetDescription>
                      Parcelamentos cadastrados para {company.razao_social}
                    </SheetDescription>
                  </SheetHeader>

                  <div className="mt-6 space-y-4">
                    {isLoadingInstallments ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin" />
                      </div>
                    ) : installments && installments.length > 0 ? (
                      installments.map((inst) => (
                        <Card key={inst.id} className="p-4">
                          {editingInstallment?.id === inst.id ? (
                            <div className="space-y-3">
                              <div>
                                <Label className="text-xs">Número do Processo</Label>
                                <Input
                                  value={editingInstallment.numero_processo || ""}
                                  onChange={(e) =>
                                    setEditingInstallment({
                                      ...editingInstallment,
                                      numero_processo: e.target.value,
                                    })
                                  }
                                  className="h-8 text-sm"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Parcelas Pagas</Label>
                                <Input
                                  type="number"
                                  value={editingInstallment.parcelas_pagas || 0}
                                  onChange={(e) =>
                                    setEditingInstallment({
                                      ...editingInstallment,
                                      parcelas_pagas: parseInt(e.target.value) || 0,
                                    })
                                  }
                                  className="h-8 text-sm"
                                  max={inst.total_parcelas}
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Observação</Label>
                                <Input
                                  value={editingInstallment.observacao || ""}
                                  onChange={(e) =>
                                    setEditingInstallment({
                                      ...editingInstallment,
                                      observacao: e.target.value,
                                    })
                                  }
                                  className="h-8 text-sm"
                                />
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  onClick={() =>
                                    updateInstallmentMutation.mutate(editingInstallment)
                                  }
                                  disabled={updateInstallmentMutation.isPending}
                                >
                                  <Save className="h-3 w-3 mr-1" />
                                  Salvar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setEditingInstallment(null)}
                                >
                                  Cancelar
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center justify-between mb-3">
                                <Badge variant="outline">{inst.orgao}</Badge>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6"
                                  onClick={() => setEditingInstallment(inst)}
                                >
                                  <Edit className="h-3 w-3" />
                                </Button>
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-sm">
                                <div>
                                  <span className="text-xs text-muted-foreground">Tipo</span>
                                  <p className="font-medium">{inst.tipo}</p>
                                </div>
                                <div>
                                  <span className="text-xs text-muted-foreground">Processo</span>
                                  <p className="font-medium">{inst.numero_processo || "-"}</p>
                                </div>
                                <div>
                                  <span className="text-xs text-muted-foreground">Parcelas</span>
                                  <p className="font-medium">
                                    {inst.parcelas_pagas || 0} / {inst.total_parcelas}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-xs text-muted-foreground">Valor</span>
                                  <p className="font-medium">
                                    R$ {inst.valor_parcela.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                                  </p>
                                </div>
                                <div className="col-span-2">
                                  <span className="text-xs text-muted-foreground">Próximo Vencimento</span>
                                  <p className="font-medium text-orange-600">
                                    {getProximoVencimento(inst.dia_vencimento)}
                                  </p>
                                </div>
                                {inst.observacao && (
                                  <div className="col-span-2">
                                    <span className="text-xs text-muted-foreground">Observação</span>
                                    <p className="text-sm italic">{inst.observacao}</p>
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </Card>
                      ))
                    ) : (
                      <p className="text-center text-muted-foreground py-8">
                        Nenhum parcelamento ativo encontrado.
                      </p>
                    )}
                  </div>
                </SheetContent>
              </Sheet>
            ) : (
              <Badge variant="outline" className="bg-green-500/10 text-green-700 border-green-500/30">
                Não
              </Badge>
            )}
          </div>
        </div>

        {/* Acessos Governamentais */}
        {govAccess && hasGovAccess && (
          <div className="mt-4 border-t border-primary/20 pt-4">
            <div className="flex items-center gap-2 mb-3">
              <KeyRound className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Acessos Governamentais</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Prefeitura */}
              {govAccess.prefeitura_login && (
                <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">Prefeitura</span>
                    {govAccess.prefeitura_url && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={() => window.open(govAccess.prefeitura_url, "_blank")}
                        title="Abrir sistema"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">Login:</span>
                      <span className="text-xs font-medium">{govAccess.prefeitura_login}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 ml-auto"
                        onClick={() => copyToClipboard(govAccess.prefeitura_login || "", "Login Prefeitura")}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">Senha:</span>
                      <span className="text-xs font-medium font-mono">
                        {showGovPasswords.prefeitura ? govAccess.prefeitura_senha : "••••••••"}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4"
                        onClick={() => setShowGovPasswords(p => ({ ...p, prefeitura: !p.prefeitura }))}
                      >
                        {showGovPasswords.prefeitura ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4"
                        onClick={() => copyToClipboard(govAccess.prefeitura_senha || "", "Senha Prefeitura")}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Estado (SEFAZ) */}
              {govAccess.estado_login && (
                <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-green-700 dark:text-green-400">SEFAZ Estadual</span>
                    {govAccess.estado_url && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={() => window.open(govAccess.estado_url, "_blank")}
                        title="Abrir sistema"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">Login:</span>
                      <span className="text-xs font-medium">{govAccess.estado_login}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 ml-auto"
                        onClick={() => copyToClipboard(govAccess.estado_login || "", "Login SEFAZ")}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">Senha:</span>
                      <span className="text-xs font-medium font-mono">
                        {showGovPasswords.estado ? govAccess.estado_senha : "••••••••"}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4"
                        onClick={() => setShowGovPasswords(p => ({ ...p, estado: !p.estado }))}
                      >
                        {showGovPasswords.estado ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4"
                        onClick={() => copyToClipboard(govAccess.estado_senha || "", "Senha SEFAZ")}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Receita Federal */}
              {govAccess.receita_login && (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Receita Federal</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-muted-foreground">CPF:</span>
                      <span className="text-xs font-medium">{govAccess.receita_login}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 ml-auto"
                        onClick={() => copyToClipboard(govAccess.receita_login || "", "CPF Receita")}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                    {govAccess.receita_senha && (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">Senha:</span>
                        <span className="text-xs font-medium font-mono">
                          {showGovPasswords.receita ? govAccess.receita_senha : "••••••••"}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4"
                          onClick={() => setShowGovPasswords(p => ({ ...p, receita: !p.receita }))}
                        >
                          {showGovPasswords.receita ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4"
                          onClick={() => copyToClipboard(govAccess.receita_senha || "", "Senha Receita")}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                    {govAccess.receita_codigo_acesso && (
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">Código:</span>
                        <span className="text-xs font-medium font-mono">{govAccess.receita_codigo_acesso}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-4 w-4 ml-auto"
                          onClick={() => copyToClipboard(govAccess.receita_codigo_acesso || "", "Código de Acesso")}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Responsáveis Técnicos da Empresa (esquerda) + Movimentação de notas (direita) */}
        <div className="mt-4 flex flex-col gap-4 border-t border-primary/20 pt-4 lg:flex-row lg:items-stretch">
          <div className="min-w-0 lg:flex-[2]">
            <FiscalResponsaveisTecnicosPanel companyId={company.id} />
          </div>
          <FiscalMovementNotice
            companyId={company.id}
            competenceAnoMes={competenceAnoMes}
            onOpen={onOpenNotes}
            className="w-full lg:w-[32%] lg:shrink-0"
          />
        </div>
      </CardContent>
    </Card>
  );
}
