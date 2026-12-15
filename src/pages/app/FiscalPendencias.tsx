import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreditCard } from "lucide-react";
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
  FileWarning,
  Search,
  Building2,
  Loader2,
  ChevronRight,
  AlertTriangle,
  TrendingUp,
  Filter,
} from "lucide-react";
import { format } from "date-fns";
import { SendDocumentsButton } from "@/components/app/SendDocumentsButton";
import { sendWhatsAppToCompany } from "@/lib/smart-whatsapp";
import { MessageCircle } from "lucide-react";
import { ptBR } from "date-fns/locale";

interface Company {
  id: string;
  razao_social: string;
  cnpj: string;
}

interface Pendency {
  id: string;
  company_id: string;
  orgao: string;
  competencia: string;
  tributo: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  pode_parcelar: boolean | null;
  companies: Company;
}

const ORGAOS = [
  { value: "pgfn", label: "PGFN", color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" },
  { value: "cadin", label: "CADIN", color: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400" },
  { value: "receita_federal", label: "Receita Federal", color: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400" },
  { value: "estado", label: "Estado", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "prefeitura", label: "Prefeitura", color: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400" },
];

const SITUACOES = [
  { value: "a_vencer", label: "A Vencer", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "em_aberto", label: "Em Aberto", color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  { value: "parcelado", label: "Parcelado", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "suspenso", label: "Suspenso", color: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" },
  { value: "pago", label: "Pago", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
];

interface FiscalPendenciasProps {
  embedded?: boolean;
}

const FiscalPendencias = ({ embedded = false }: FiscalPendenciasProps) => {
  const { user, isAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = usePersistentFilter("FiscalPendencias:searchTerm", "");
  const [filterOrgao, setFilterOrgao] = useState<string>("all");
  const [filterSituacao, setFilterSituacao] = useState<string>("all");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);

  // Fetch all pendencies with company info
  const { data: pendencies, isLoading } = useQuery({
    queryKey: ["all-fiscal-pendencies", user?.id, isAdmin],
    queryFn: async () => {
      let companyIds: string[] = [];

      // If not admin, get only companies where user is responsible for fiscal
      if (!isAdmin && user?.id) {
        const { data: responsibles, error: respError } = await supabase
          .from("company_responsibles")
          .select("company_id")
          .eq("user_id", user.id)
          .eq("departamento", "fiscal");
        
        if (respError) throw respError;
        if (!responsibles?.length) return [];
        
        companyIds = responsibles.map(r => r.company_id);
      }

      let query = supabase
        .from("fiscal_pendencies")
        .select(`
          *,
          companies:company_id(id, razao_social, cnpj)
        `)
        .order("created_at", { ascending: false });

      if (!isAdmin && companyIds.length > 0) {
        query = query.in("company_id", companyIds);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Pendency[];
    },
    enabled: !!user?.id,
  });

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const getOrgaoConfig = (orgao: string) => {
    return ORGAOS.find(o => o.value === orgao) || { label: orgao, color: "bg-gray-100 text-gray-800" };
  };

  const getSituacaoConfig = (situacao: string) => {
    return SITUACOES.find(s => s.value === situacao) || { label: situacao, color: "bg-gray-100 text-gray-800" };
  };

  // Filter and group pendencies
  const filteredPendencies = pendencies?.filter(p => {
    if (filterOrgao !== "all" && p.orgao !== filterOrgao) return false;
    if (filterSituacao !== "all" && p.situacao !== filterSituacao) return false;
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      return (
        p.companies?.razao_social?.toLowerCase().includes(search) ||
        p.companies?.cnpj?.includes(search) ||
        p.tributo?.toLowerCase().includes(search)
      );
    }
    return true;
  }) || [];

  // Calculate totals
  const activePendencies = filteredPendencies.filter(p => p.situacao !== "pago" && p.situacao !== "a_vencer");
  const totalValue = activePendencies.reduce((sum, p) => sum + p.valor, 0);
  const totalParcelavel = activePendencies
    .filter(p => p.pode_parcelar !== false)
    .reduce((sum, p) => sum + p.valor, 0);
  const totalIntegral = activePendencies
    .filter(p => p.pode_parcelar === false)
    .reduce((sum, p) => sum + p.valor, 0);
  const totalByOrgao = ORGAOS.map(orgao => ({
    ...orgao,
    total: activePendencies.filter(p => p.orgao === orgao.value).reduce((sum, p) => sum + p.valor, 0),
    count: activePendencies.filter(p => p.orgao === orgao.value).length,
  })).filter(o => o.count > 0);

  // Group by company
  const companiesWithPendencies = [...new Map(
    filteredPendencies
      .filter(p => p.companies)
      .map(p => [p.company_id, p.companies])
  ).values()];

  const getCompanyPendencies = (companyId: string) => {
    return filteredPendencies.filter(p => p.company_id === companyId);
  };

  const getCompanyTotal = (companyId: string) => {
    return getCompanyPendencies(companyId)
      .filter(p => p.situacao !== "pago" && p.situacao !== "a_vencer")
      .reduce((sum, p) => sum + p.valor, 0);
  };

  const getCompanyTotalParcelavel = (companyId: string) => {
    return getCompanyPendencies(companyId)
      .filter(p => p.situacao !== "pago" && p.situacao !== "a_vencer" && p.pode_parcelar !== false)
      .reduce((sum, p) => sum + p.valor, 0);
  };

  const getCompanyTotalIntegral = (companyId: string) => {
    return getCompanyPendencies(companyId)
      .filter(p => p.situacao !== "pago" && p.situacao !== "a_vencer" && p.pode_parcelar === false)
      .reduce((sum, p) => sum + p.valor, 0);
  };

  return (
    <div className="space-y-6">
      {/* Header - only show when not embedded */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/20">
              <FileWarning className="h-8 w-8 text-amber-600" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-foreground">Pendências Fiscais</h1>
              <p className="text-muted-foreground">Visão consolidada de todas as pendências tributárias</p>
            </div>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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

        <Card className="bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-blue-500/20">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-full bg-blue-500/20">
                <TrendingUp className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Itens Pendentes</p>
                <p className="text-2xl font-bold text-blue-600">{activePendencies.length}</p>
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
                <p className="text-2xl font-bold text-purple-600">{companiesWithPendencies.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {totalByOrgao.length > 0 && (
          <Card className="bg-muted/30">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground mb-2">Por Órgão</p>
              <div className="space-y-1">
                {totalByOrgao.slice(0, 3).map(orgao => (
                  <div key={orgao.value} className="flex items-center justify-between text-sm">
                    <Badge variant="outline" className={orgao.color}>
                      {orgao.label}
                    </Badge>
                    <span className="font-medium">{formatCurrency(orgao.total)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="py-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por empresa, CNPJ ou tributo..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Select value={filterOrgao} onValueChange={setFilterOrgao}>
                <SelectTrigger className="w-[150px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Órgão" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos Órgãos</SelectItem>
                  {ORGAOS.map(orgao => (
                    <SelectItem key={orgao.value} value={orgao.value}>
                      {orgao.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filterSituacao} onValueChange={setFilterSituacao}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Situação" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas Situações</SelectItem>
                  {SITUACOES.map(situacao => (
                    <SelectItem key={situacao.value} value={situacao.value}>
                      {situacao.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Companies List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : companiesWithPendencies.length > 0 ? (
        <div className="space-y-4">
          {companiesWithPendencies.map((company) => {
            const companyPendencies = getCompanyPendencies(company.id);
            const companyTotal = getCompanyTotal(company.id);
            const companyParcelavel = getCompanyTotalParcelavel(company.id);
            const companyIntegral = getCompanyTotalIntegral(company.id);
            const isExpanded = selectedCompanyId === company.id;
            const activePendenciesCount = companyPendencies.filter(p => p.situacao !== "pago" && p.situacao !== "a_vencer").length;

            return (
              <Card key={company.id} className="overflow-hidden">
                <CardHeader 
                  className="cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => setSelectedCompanyId(isExpanded ? null : company.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base flex items-center gap-2">
                          {company.razao_social}
                          <Badge variant="destructive" className="text-xs">
                            {activePendenciesCount} pendência{activePendenciesCount !== 1 ? "s" : ""}
                          </Badge>
                        </CardTitle>
                        <CardDescription>{company.cnpj}</CardDescription>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-lg font-bold text-amber-600">
                        {formatCurrency(companyTotal)}
                      </span>
                      <ChevronRight className={`h-5 w-5 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                    </div>
                  </div>
                </CardHeader>

                {isExpanded && (
                  <CardContent className="pt-0">
                    <div className="flex flex-wrap justify-end gap-2 mb-3">
                      <SendDocumentsButton companyId={company.id} scope="pendencias" />
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const abertas = companyPendencies.filter((p) => p.situacao !== "pago");
                          if (!abertas.length) return;
                          const lista = abertas.map((p) => `• ${p.tributo} (${getOrgaoConfig(p.orgao).label}) ${p.competencia} – ${formatCurrency(p.valor)}`).join("\n");
                          const msg = `Olá ${company.razao_social}, identificamos pendências fiscais em aberto:\n${lista}\nTotal: ${formatCurrency(abertas.reduce((s, p) => s + p.valor, 0))}.\nEntre em contato para regularizarmos.`;
                          sendWhatsAppToCompany(company.id, msg, `pendencias:${company.id}`);
                        }}
                      >
                        <MessageCircle className="h-4 w-4 mr-2" /> WhatsApp
                      </Button>
                    </div>
                    <div className="rounded-lg border overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead>Órgão</TableHead>
                            <TableHead>Competência</TableHead>
                            <TableHead>Tributo</TableHead>
                            <TableHead className="text-right">Valor</TableHead>
                            <TableHead>Situação</TableHead>
                            <TableHead>Pagamento</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {companyPendencies.map((pendency) => {
                            const orgaoConfig = getOrgaoConfig(pendency.orgao);
                            const situacaoConfig = getSituacaoConfig(pendency.situacao);
                            
                            return (
                              <TableRow 
                                key={pendency.id}
                                className={pendency.situacao === "pago" ? "opacity-60" : ""}
                              >
                                <TableCell>
                                  <Badge className={orgaoConfig.color}>
                                    {orgaoConfig.label}
                                  </Badge>
                                </TableCell>
                                <TableCell className="font-medium">{pendency.competencia}</TableCell>
                                <TableCell>{pendency.tributo}</TableCell>
                                <TableCell className="text-right font-mono font-semibold">
                                  {formatCurrency(pendency.valor)}
                                </TableCell>
                                <TableCell>
                                  <Badge className={situacaoConfig.color}>
                                    {situacaoConfig.label}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  {pendency.pode_parcelar === false ? (
                                    <Badge variant="outline" className="bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400">
                                      Integral
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">
                                      Parcelável
                                    </Badge>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                      
                      {/* Total Row */}
                      <div className="bg-muted/50 border-t px-4 py-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-muted-foreground">Parcelável</span>
                          <span className="font-semibold text-green-600">{formatCurrency(companyParcelavel)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-muted-foreground">Integral</span>
                          <span className="font-semibold text-orange-600">{formatCurrency(companyIntegral)}</span>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t">
                          <span className="font-semibold text-amber-700 dark:text-amber-400">Total da Empresa</span>
                          <span className="font-bold text-lg text-amber-700 dark:text-amber-400">{formatCurrency(companyTotal)}</span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <FileWarning className="h-12 w-12 mx-auto mb-3 text-muted-foreground opacity-30" />
            <p className="text-muted-foreground">Nenhuma pendência encontrada</p>
            <p className="text-sm text-muted-foreground">
              As pendências são cadastradas no workflow fiscal de cada empresa
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default FiscalPendencias;
