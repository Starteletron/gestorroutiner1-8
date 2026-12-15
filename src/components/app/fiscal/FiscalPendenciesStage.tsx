import { Fragment, useState, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  FileWarning,
  Building,
  DollarSign,
  TrendingUp,
  CalendarIcon,
  Upload,
  FileText,
  ExternalLink,
  FolderOpen,
  Copy,
  LayoutDashboard,
  List,
  CheckCircle2,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { format, parse, differenceInMonths, isValid, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PendenciesDashboard, ExtendedPendency } from "./PendenciesDashboard";
import { useCompanyFiscalOverview } from "@/hooks/useCompanyFiscalOverview";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { resolveStorageUrlFromBuckets } from "@/lib/storage-urls";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { invalidateInstallmentQueries, realignInstallmentPayments } from "@/lib/installment-status";

import { FileUploadButton } from "./FileUploadButton";

interface FiscalPendenciesStageProps {
  companyId: string;
  companyName: string;
  companyCnpj: string;
}

interface Pendency {
  id: string;
  tipo_pendencia: string;
  orgao: string;
  competencia: string;
  tributo: string;
  valor: number;
  situacao: string;
  observacoes: string | null;
  numero_nota: string | null;
  valor_nota: number | null;
  pode_parcelar: boolean | null;
  arquivo_url: string | null;
  data_vencimento: string | null;
  created_at: string;
}

const TIPOS_PENDENCIA = [
  { value: "fiscal", label: "Fiscal" },
  { value: "financeira", label: "Financeiro" },
];

const ORGAOS = [
  { value: "pgfn", label: "PGFN", color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" },
  { value: "cadin", label: "CADIN", color: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400" },
  { value: "receita_federal", label: "Receita Federal", color: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400" },
  { value: "estado", label: "Estado", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "prefeitura", label: "Prefeitura", color: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400" },
];

const CREDORES_FINANCEIROS = [
  { value: "banco", label: "Banco", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "cartao_credito", label: "Cartão de Crédito", color: "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400" },
  { value: "fornecedor", label: "Fornecedor", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "financeira", label: "Financeira", color: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400" },
  { value: "concessionaria", label: "Concessionária", color: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400" },
  { value: "outros", label: "Outros", color: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400" },
];

const TRIBUTOS_FISCAIS = [
  // Parcelamentos
  "Parcelamento Simples Nacional",
  "Parcelamento INSS",
  "Parcelamento TVI",
  "Parcelamento Alvará",
  "Parcelamento ISS",
  // Débitos avulsos
  "TVI",
  "Simples Nacional",
  "INSS",
  "Multa",
  "Alvará",
  "ICMS",
  "ISS",
  "IPTU",
  "IRPJ",
  "CSLL",
  "PIS",
  "COFINS",
  "FGTS",
  "Outros",
];

const TRIBUTOS_FINANCEIROS = [
  "Cartão de Crédito",
  "Parcela Imobilizado",
  "Parcela Veículo",
  "Parcela Equipamento",
  "Empréstimo Bancário",
  "Financiamento",
  "Leasing",
  "Conta de Luz",
  "Conta de Água",
  "Conta de Telefone/Internet",
  "Aluguel",
  "Condomínio",
  "Seguro",
  "Outros Financeiros",
];

const SITUACOES = [
  { value: "a_vencer", label: "A Vencer", color: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "em_aberto", label: "Em Aberto", color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  { value: "parcelado", label: "Parcelado", color: "bg-blue-100 text-blue-800 dark:bg-blue-100/30 dark:text-blue-400" },
  { value: "suspenso", label: "Suspenso", color: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" },
  { value: "pago", label: "Pago", color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
  { value: "informado", label: "Informado", color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400" },
  { value: "sem_imposto", label: "Sem imposto", color: "bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400" },
];

const SITUACAO_VALUES = SITUACOES.map((situacao) => situacao.value);

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
};

const getOrgaoConfig = (orgao: string, tipoPendencia: string) => {
  if (tipoPendencia === "financeira") {
    return CREDORES_FINANCEIROS.find(c => c.value === orgao) || { label: orgao, color: "bg-gray-100 text-gray-800" };
  }
  return ORGAOS.find(o => o.value === orgao) || { label: orgao, color: "bg-gray-100 text-gray-800" };
};

const getSituacaoConfig = (situacao: string) => {
  return SITUACOES.find(s => s.value === situacao) || { label: situacao, color: "bg-gray-100 text-gray-800" };
};

interface PendenciesTableProps {
  pendencies: ExtendedPendency[];
  isLoading: boolean;
  onEdit: (pendency: ExtendedPendency) => void;
  onEditInstallment: (pendency: ExtendedPendency) => void;
  onDelete: (id: string) => void;
  onManagePayment: (pendency: ExtendedPendency) => void;
  onReopen: (pendency: ExtendedPendency) => void;
  isVirtualSupported?: boolean;
}

function PendenciesTable({ pendencies, isLoading, onEdit, onEditInstallment, onDelete, onManagePayment, onReopen }: PendenciesTableProps) {
  const { openMedia } = useMediaViewer();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const openFile = async (url: string, title: string, isInstallment: boolean) => {
    const resolved = await resolveStorageUrlFromBuckets(
      url,
      isInstallment
        ? ["installment-files", "company-documents"]
        : ["fiscal-documents", "dp-documents", "company-documents"]
    );
    openMedia(resolved || url, title);
  };

  const { installmentGroups, taxGroups, others } = useMemo(() => {
    const groups = new Map<string, { key: string; descricao: string; orgao: string; items: ExtendedPendency[] }>();
    const rest: ExtendedPendency[] = [];
    for (const p of pendencies) {
      const isInst = p.origem ? p.origem === "parcelamento" : !!p.isOverdueInstallment;
      if (isInst && p.installmentInfo) {
        const key = p.installmentInfo.installmentId;
        const g = groups.get(key) || {
          key,
          descricao: p.installmentInfo.descricao || p.tributo,
          orgao: p.orgao,
          items: [],
        };
        g.items.push(p);
        groups.set(key, g);
      } else {
        rest.push(p);
      }
    }
    const list = Array.from(groups.values()).map((g) => ({
      ...g,
      items: g.items.sort(
        (a, b) => (a.installmentInfo?.parcelaNum || 0) - (b.installmentInfo?.parcelaNum || 0)
      ),
    }));
    // Group remaining rows (tax guides and manual pendencies) by tax name
    const taxMap = new Map<string, { key: string; descricao: string; orgao: string; items: ExtendedPendency[] }>();
    const singles: ExtendedPendency[] = [];
    for (const p of rest) {
      const key = (p.tributo || "").trim();
      if (!key) {
        singles.push(p);
        continue;
      }
      const g = taxMap.get(key) || { key: `tax:${key}`, descricao: key, orgao: p.orgao, items: [] };
      if (!g.orgao) g.orgao = p.orgao;
      g.items.push(p);
      taxMap.set(key, g);
    }
    const taxList = Array.from(taxMap.values())
      .map((g) => ({
        ...g,
        items: g.items.sort((a, b) => (b.competencia || "").localeCompare(a.competencia || "")),
      }))
      .sort((a, b) => a.descricao.localeCompare(b.descricao));
    return { installmentGroups: list, taxGroups: taxList, others: singles };
  }, [pendencies]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (pendencies.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <FileWarning className="h-12 w-12 mx-auto mb-3 opacity-30" />
        <p>Nenhuma pendência encontrada nesta categoria</p>
      </div>
    );
  }

  const totalValue = pendencies
    .filter((p) => p.situacao !== "pago" && p.situacao !== "sem_imposto")
    .reduce((sum, p) => sum + p.valor, 0);

  const renderRow = (pendency: ExtendedPendency, nested = false) => {
    const orgaoConfig = getOrgaoConfig(pendency.orgao, pendency.tipo_pendencia);
    const situacaoConfig = getSituacaoConfig(pendency.situacao);
    const isInstallment = pendency.origem ? pendency.origem === "parcelamento" : !!pendency.isOverdueInstallment;
    const isTax = pendency.origem ? pendency.origem === "imposto" : !!pendency.isOverdueTax;
    const isVirtual = isInstallment || isTax;
    const isPago = pendency.situacao === "pago";
    const isSemImposto = pendency.situacao === "sem_imposto";
    const isInformed = pendency.situacao === "informado" || pendency.clientInformedPayment;
    const isVencido = !isPago && !isSemImposto && !isInformed && pendency.situacao !== "a_vencer";
    const guiaUrl = pendency.installmentInfo?.guiaUrl || pendency.taxInfo?.guiaUrl || pendency.arquivo_url;
    const comprovanteUrl = pendency.comprovanteUrl;

    return (
      <TableRow
        key={pendency.id}
        className={cn(
          isPago ? "opacity-60" : "",
          nested ? "bg-muted/20" : "",
          !isPago && isInstallment ? "bg-red-50/50 dark:bg-red-950/20" : "",
          !isPago && isTax && isVencido ? "bg-orange-50/50 dark:bg-orange-950/20" : ""
        )}
      >
        <TableCell className={nested ? "pl-10" : undefined}>
          <Badge
            variant="outline"
            className={pendency.tipo_pendencia === "financeira"
              ? "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/30 dark:text-blue-400"
              : "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-900/30 dark:text-amber-400"
            }
          >
            {pendency.tipo_pendencia === "financeira" ? "Financeiro" : "Fiscal"}
          </Badge>
        </TableCell>
        <TableCell>
          {isInstallment ? (
            <Badge variant="outline" className="bg-red-100 text-red-700 border-red-300 dark:bg-red-900/30 dark:text-red-400">
              Parcelamento
            </Badge>
          ) : isTax ? (
            <Badge variant="outline" className="bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-900/30 dark:text-orange-400">
              Imposto
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-900/30 dark:text-slate-400">
              Manual
            </Badge>
          )}
        </TableCell>
        <TableCell>
          <Badge className={orgaoConfig.color}>
            {orgaoConfig.label}
          </Badge>
        </TableCell>
        <TableCell className="font-medium">
          {pendency.competencia}
          {pendency.dueDate && (
            <div className="text-xs text-muted-foreground mt-0.5">
              Vence {format(parseISO(pendency.dueDate), "dd/MM/yyyy")}
            </div>
          )}
        </TableCell>
        <TableCell>
          <div>
            {pendency.tributo}
            {pendency.tributo === "TVI" && pendency.numero_nota && (
              <div className="text-xs text-muted-foreground mt-0.5">
                Nota: {pendency.numero_nota} • {pendency.valor_nota ? formatCurrency(pendency.valor_nota) : "-"}
              </div>
            )}
            {isInstallment && pendency.installmentInfo && (
              <div className={cn("text-xs mt-0.5 font-medium", isPago ? "text-muted-foreground" : "text-red-600 dark:text-red-400")}>
                Parcela {pendency.installmentInfo.parcelaNum}/{pendency.installmentInfo.totalParcelas}
                {isVencido ? " atrasada" : ""}
              </div>
            )}
            {isTax && pendency.taxInfo && (
              <div className={cn("text-xs mt-0.5 font-medium", isPago ? "text-muted-foreground" : "text-orange-600 dark:text-orange-400")}>
                {isPago ? "Guia paga" : isVencido ? "Guia vencida" : "Guia a vencer"} — {pendency.taxInfo.competenceAnoMes}
              </div>
            )}
            {isPago && pendency.dataPagamento && (
              <div className="text-xs text-green-600 dark:text-green-400 mt-0.5">
                Pago em {format(parseISO(pendency.dataPagamento), "dd/MM/yyyy")}
              </div>
            )}
          </div>
        </TableCell>

        <TableCell className="text-right font-mono">
          {formatCurrency(pendency.valor)}
        </TableCell>
        <TableCell>
          <Badge className={situacaoConfig.color}>
            {situacaoConfig.label}
          </Badge>
        </TableCell>
        <TableCell>
          {pendency.pode_parcelar === false ? (
            <Badge variant="outline" className="bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400 border-orange-300">
              Integral
            </Badge>
          ) : (
            <Badge variant="outline" className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-green-300">
              Parcelável
            </Badge>
          )}
        </TableCell>
        <TableCell>
          <div className="flex items-center gap-1">
            {guiaUrl && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-blue-600 hover:text-blue-700"
                onClick={() => openFile(guiaUrl, "Guia", isInstallment)}
              >
                <FileText className="h-4 w-4 mr-1" />
                Guia
              </Button>
            )}
            {comprovanteUrl && comprovanteUrl !== guiaUrl && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-emerald-600 hover:text-emerald-700"
                onClick={() => openFile(comprovanteUrl, "Comprovante", isInstallment)}
              >
                <FileText className="h-4 w-4 mr-1" />
                Comprovante
              </Button>
            )}
            {!guiaUrl && !comprovanteUrl && (
              <span className="text-xs text-muted-foreground">-</span>
            )}
          </div>
        </TableCell>
        <TableCell className="text-right">
          {!isVirtual ? (
            <div className="flex justify-end gap-1">
              {pendency.tipo_pendencia === "fiscal" && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => onManagePayment(pendency)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    {isPago || isInformed || comprovanteUrl ? "Pagamento" : "Marcar pago"}
                  </Button>
                  {isPago && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Marcar como não pago"
                      onClick={() => onReopen(pendency)}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  )}
                </>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                    onClick={() => onEdit(pendency)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={() => {
                  if (confirm("Deseja remover esta pendência?")) {
                    onDelete(pendency.id);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex justify-end gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => onManagePayment(pendency)}
                disabled={isSemImposto}
              >
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                {isPago || isInformed || comprovanteUrl ? "Pagamento" : "Marcar pago"}
              </Button>
              {isPago && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  title="Marcar como não pago"
                  onClick={() => onReopen(pendency)}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                title={isInstallment ? "Editar parcela" : "Editar imposto"}
                onClick={() => onEdit(pendency)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            </div>
          )}
        </TableCell>
      </TableRow>
    );
  };

  return (
    <div className="rounded-lg border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="font-semibold">Tipo</TableHead>
            <TableHead className="font-semibold">Origem</TableHead>
            <TableHead className="font-semibold">Órgão</TableHead>
            <TableHead className="font-semibold">Competência</TableHead>
            <TableHead className="font-semibold">Descrição</TableHead>
            <TableHead className="font-semibold text-right">Valor</TableHead>
            <TableHead className="font-semibold">Situação</TableHead>
            <TableHead className="font-semibold">Pagamento</TableHead>
            <TableHead className="font-semibold">Arquivo</TableHead>
            <TableHead className="font-semibold text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {(installmentGroups.length > 0 || taxGroups.length > 0) && (
            <TableRow className="border-b hover:bg-transparent">
              <TableCell colSpan={10} className="py-1">
                <div className="flex items-center justify-end gap-1">
                  <span className="text-xs text-muted-foreground mr-auto">Organizado por imposto — clique em um grupo para expandir</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setExpanded((prev) => {
                      const next = { ...prev };
                      [...installmentGroups, ...taxGroups].forEach((g) => { next[g.key] = true; });
                      return next;
                    })}
                  >
                    Expandir tudo
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setExpanded((prev) => {
                      const next = { ...prev };
                      [...installmentGroups, ...taxGroups].forEach((g) => { next[g.key] = false; });
                      return next;
                    })}
                  >
                    Recolher tudo
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          )}
          {installmentGroups.map((group) => {
            const isOpen = !!expanded[group.key];
            const orgaoConfig = getOrgaoConfig(group.orgao, "fiscal");
            const abertas = group.items.filter((i) => i.situacao !== "pago");
            const vencidas = abertas.filter((i) => i.situacao === "em_aberto");
            const pagas = group.items.filter((i) => i.situacao === "pago");
            const totalAberto = abertas.reduce((s, i) => s + i.valor, 0);
            const totalPago = pagas.reduce((s, i) => s + i.valor, 0);
            const totalParcelas = group.items[0]?.installmentInfo?.totalParcelas || group.items.length;
            const guiaUrl = group.items.find((i) => i.installmentInfo?.guiaUrl && i.situacao !== "pago")
              ?.installmentInfo?.guiaUrl;

            return (
              <Fragment key={group.key}>
                <TableRow

                  className="bg-muted/40 hover:bg-muted/60 cursor-pointer"
                  onClick={() => setExpanded((prev) => ({ ...prev, [group.key]: !prev[group.key] }))}
                >
                  <TableCell colSpan={4}>
                    <div className="flex items-center gap-2">
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      <Badge variant="outline" className="bg-red-100 text-red-700 border-red-300 dark:bg-red-900/30 dark:text-red-400">
                        Parcelamento
                      </Badge>
                      <Badge className={orgaoConfig.color}>{orgaoConfig.label}</Badge>
                      <span className="font-medium">{group.descricao}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground">
                      {pagas.length}/{totalParcelas} parcelas pagas
                      {vencidas.length > 0 && (
                        <span className="text-red-600 dark:text-red-400 font-medium"> • {vencidas.length} em atraso</span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    <div>{formatCurrency(totalAberto)}</div>
                    <div className="text-[11px] text-muted-foreground">pago {formatCurrency(totalPago)}</div>
                  </TableCell>
                  <TableCell colSpan={2}>
                    <Badge
                      className={
                        vencidas.length > 0
                          ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                          : abertas.length > 0
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400"
                            : "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                      }
                    >
                      {vencidas.length > 0 ? "Em Atraso" : abertas.length > 0 ? "Em Dia" : "Quitado"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {guiaUrl ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-blue-600 hover:text-blue-700"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFile(guiaUrl, "Guia do parcelamento", true);
                        }}
                      >
                        <FileText className="h-4 w-4 mr-1" />
                        Guia
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <span className="text-xs text-muted-foreground italic">
                        {isOpen ? "Ocultar parcelas" : "Ver parcelas"}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Editar parcelamento"
                        onClick={(event) => {
                          event.stopPropagation();
                          const firstItem = group.items[0];
                          if (firstItem) onEditInstallment(firstItem);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                {isOpen && group.items.map((item) => renderRow(item, true))}
              </Fragment>
            );
          })}
          {taxGroups.map((group) => {
            const isOpen = !!expanded[group.key];
            const orgaoConfig = getOrgaoConfig(group.orgao, group.items[0]?.tipo_pendencia || "fiscal");
            const abertas = group.items.filter((i) => i.situacao !== "pago" && i.situacao !== "sem_imposto");
            const vencidas = abertas.filter((i) => i.situacao === "em_aberto");
            const pagas = group.items.filter((i) => i.situacao === "pago");
            const totalAberto = abertas.reduce((s, i) => s + i.valor, 0);
            const totalPago = pagas.reduce((s, i) => s + i.valor, 0);
            const hasTaxOrigem = group.items.some((i) => i.origem === "imposto" || (!i.origem && !!i.isOverdueTax));
            const hasManual = group.items.some((i) => i.origem ? i.origem === "manual" : !(i.isOverdueInstallment || i.isOverdueTax));
            return (
              <Fragment key={group.key}>
                <TableRow
                  className="bg-muted/40 hover:bg-muted/60 cursor-pointer"
                  onClick={() => setExpanded((prev) => ({ ...prev, [group.key]: !prev[group.key] }))}
                >
                  <TableCell colSpan={4}>
                    <div className="flex items-center gap-2">
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      <Badge variant="outline" className="bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-900/30 dark:text-orange-400">
                        {hasTaxOrigem ? (hasManual ? "Imposto + Manual" : "Imposto") : "Manual"}
                      </Badge>
                      {group.orgao && <Badge className={orgaoConfig.color}>{orgaoConfig.label}</Badge>}
                      <span className="font-medium">{group.descricao}</span>
                      <span className="text-xs text-muted-foreground">({group.items.length} registros)</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground">
                      {abertas.length} em aberto{pagas.length > 0 ? ` • ${pagas.length} pagas` : ""}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    <div>{formatCurrency(totalAberto)}</div>
                    <div className="text-[11px] text-muted-foreground">pago {formatCurrency(totalPago)}</div>
                  </TableCell>
                  <TableCell colSpan={2}>
                    <Badge
                      className={
                        vencidas.length > 0
                          ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                          : abertas.length > 0
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400"
                            : "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                      }
                    >
                      {vencidas.length > 0 ? "Em Atraso" : abertas.length > 0 ? "Em Dia" : "Quitado"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs text-muted-foreground">-</span>
                  </TableCell>
                  <TableCell className="text-right">
                    <span className="text-xs text-muted-foreground italic">
                      {isOpen ? "Ocultar" : "Ver registros"}
                    </span>
                  </TableCell>
                </TableRow>
                {isOpen && group.items.map((item) => renderRow(item, true))}
              </Fragment>
            );
          })}
          {others.map((pendency) => renderRow(pendency))}
        </TableBody>
      </Table>

      <div className="bg-amber-500/10 border-t px-4 py-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-amber-700 dark:text-amber-400">
            TOTAL
          </span>
          <span className="font-bold text-lg text-amber-700 dark:text-amber-400">
            {formatCurrency(totalValue)}
          </span>
        </div>
      </div>
    </div>
  );
}


export function FiscalPendenciesStage({ companyId, companyName, companyCnpj }: FiscalPendenciesStageProps) {
  const { openMedia } = useMediaViewer();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(true);
  const [activeView, setActiveView] = useState<"dashboard" | "list" | "fiscal" | "financeira">("dashboard");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPendency, setEditingPendency] = useState<Pendency | null>(null);
  const [editingVirtual, setEditingVirtual] = useState<ExtendedPendency | null>(null);
  const [virtualEditOpen, setVirtualEditOpen] = useState(false);
  const [virtualForm, setVirtualForm] = useState({
    competencia: "",
    data_vencimento: "",
    valor: "",
    situacao: "em_aberto",
    data_pagamento: "",
    arquivo_url: "",
    comprovante_url: "",
    observacoes: "",
  });
  const [editingInstallment, setEditingInstallment] = useState<ExtendedPendency | null>(null);
  const [installmentEditOpen, setInstallmentEditOpen] = useState(false);
  const [installmentForm, setInstallmentForm] = useState({
    descricao: "",
    tipo: "",
    orgao: "",
    numero_processo: "",
    valor_total: "",
    valor_parcela: "",
    total_parcelas: "",
    parcelas_pagas: "",
    dia_vencimento: "",
    data_inicio: "",
    status: "ativo",
    observacao: "",
  });
  const [formData, setFormData] = useState({
    tipo_pendencia: "fiscal",
    orgao: "",
    competencia: "",
    tributo: "",
    valor: "",
    situacao: "em_aberto",
    observacoes: "",
    numero_nota: "",
    valor_nota: "",
    pode_parcelar: true,
    arquivo_url: "",
    data_vencimento: "",
  });
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [paymentDialog, setPaymentDialog] = useState<{
    open: boolean;
    item: ExtendedPendency | null;
    dataPagamento: string;
    comprovanteUrl: string;
  }>({ open: false, item: null, dataPagamento: format(new Date(), "yyyy-MM-dd"), comprovanteUrl: "" });

  // Unified overview: manual pendencies + tax guides + installment parcels
  const [yearFilter, setYearFilter] = usePersistentFilter("FiscalPendenciesStage:year", String(new Date().getFullYear()));
  const [situacaoFilter, setSituacaoFilter] = usePersistentFilter("FiscalPendenciesStage:situacao", "todos");
  const [searchTerm, setSearchTerm] = usePersistentFilter("FiscalPendenciesStage:search", "");
  const [orgaoFilter, setOrgaoFilter] = usePersistentFilter("FiscalPendenciesStage:orgao", "todos");
  const [tributoFilter, setTributoFilter] = usePersistentFilter("FiscalPendenciesStage:tributo", "todos");
  const [origemFilter, setOrigemFilter] = usePersistentFilter("FiscalPendenciesStage:origem", "todos");

  const { items: allPendencies, availableYears, isLoading } = useCompanyFiscalOverview(
    companyId,
    { year: yearFilter }
  );

  const fiscalCount = useMemo(() =>
    allPendencies.filter(p => p.tipo_pendencia === "fiscal" && p.situacao !== "pago" && p.situacao !== "sem_imposto").length,
  [allPendencies]);

  const financeiroCount = useMemo(() =>
    allPendencies.filter(p => p.tipo_pendencia === "financeira" && p.situacao !== "pago" && p.situacao !== "sem_imposto").length,
  [allPendencies]);

  const filterOptions = useMemo(() => ({
    orgaos: Array.from(new Set(allPendencies.map((item) => item.orgao).filter(Boolean))).sort(),
    tributos: Array.from(new Set(allPendencies.map((item) => item.tributo).filter(Boolean))).sort(),
  }), [allPendencies]);

  const selectedSituacoes = useMemo(() => {
    if (situacaoFilter === "todos") return SITUACAO_VALUES;
    if (situacaoFilter === "em_aberto") return ["em_aberto", "informado"];
    return situacaoFilter.split(",").filter((value) => SITUACAO_VALUES.includes(value));
  }, [situacaoFilter]);

  const toggleSituacao = (value: string) => {
    const next = selectedSituacoes.includes(value)
      ? selectedSituacoes.filter((status) => status !== value)
      : [...selectedSituacoes, value];
    setSituacaoFilter(next.length === SITUACAO_VALUES.length ? "todos" : next.join(","));
  };

  const situacaoFilterLabel = selectedSituacoes.length === SITUACAO_VALUES.length
    ? "Todos os status"
    : selectedSituacoes.length === 0
      ? "Nenhum status"
      : selectedSituacoes.length === 1
        ? getSituacaoConfig(selectedSituacoes[0]).label
        : `${selectedSituacoes.length} status`;

  const filteredPendencies = useMemo(() => {
    let list = allPendencies;
    if (activeView === "fiscal") list = list.filter(p => p.tipo_pendencia === "fiscal");
    if (activeView === "financeira") list = list.filter(p => p.tipo_pendencia === "financeira");
    list = list.filter((p) => selectedSituacoes.includes(p.situacao));
    if (orgaoFilter !== "todos") list = list.filter((p) => p.orgao === orgaoFilter);
    if (tributoFilter !== "todos") list = list.filter((p) => p.tributo === tributoFilter);
    if (origemFilter !== "todos") list = list.filter((p) => (p.origem || "manual") === origemFilter);
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("pt-BR");
    if (normalizedSearch) {
      list = list.filter((p) => [
        p.tributo,
        getOrgaoConfig(p.orgao, p.tipo_pendencia).label,
        p.competencia,
        p.observacoes,
        p.numero_nota,
        p.installmentInfo?.descricao,
        p.origem || "manual",
      ].some((value) => String(value || "").toLocaleLowerCase("pt-BR").includes(normalizedSearch)));
    }
    return list;
  }, [allPendencies, activeView, selectedSituacoes, orgaoFilter, tributoFilter, origemFilter, searchTerm]);

  const hasAdditionalFilters = Boolean(searchTerm) || orgaoFilter !== "todos" || tributoFilter !== "todos" || origemFilter !== "todos";
  const clearAdditionalFilters = () => {
    setSearchTerm("");
    setOrgaoFilter("todos");
    setTributoFilter("todos");
    setOrigemFilter("todos");
  };


  // Fetch company directory for certidões
  const { data: companyData } = useQuery({
    queryKey: ["company-certidoes-dir", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("diretorio_certidoes, diretorio_raiz")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const handleCopyDirectory = () => {
    const certidoesDir = companyData?.diretorio_certidoes || "";
    const raizDir = companyData?.diretorio_raiz || "";
    const fullPath = raizDir && certidoesDir ? `${raizDir}\\${certidoesDir}` : certidoesDir || raizDir;
    
    if (fullPath) {
      navigator.clipboard.writeText(fullPath);
      toast.success("Caminho copiado para a área de transferência!");
    } else {
      toast.error("Diretório de certidões não configurado");
    }
  };

  const handlePasteDirectory = () => {
    const certidoesDir = companyData?.diretorio_certidoes || "";
    const raizDir = companyData?.diretorio_raiz || "";
    const fullPath = raizDir && certidoesDir ? `${raizDir}\\${certidoesDir}` : certidoesDir || raizDir;
    
    if (fullPath) {
      setFormData(prev => ({ ...prev, arquivo_url: fullPath }));
      toast.success("Caminho da pasta de certidões inserido!");
    } else {
      toast.error("Diretório de certidões não configurado");
    }
  };

  const handleOpenExplorer = () => {
    fileInputRef.current?.click();
  };

  // Create/Update mutation
  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const isTvi = data.tributo === "TVI";
      // Parse Brazilian currency format: remove R$, remove thousand separators (.), replace decimal comma with dot
      const parseCurrency = (value: string) => {
        const cleaned = value.replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".");
        return parseFloat(cleaned) || 0;
      };
      const payload = {
        company_id: companyId,
        tipo_pendencia: data.tipo_pendencia,
        orgao: data.orgao,
        competencia: data.competencia,
        tributo: data.tributo,
        valor: parseCurrency(data.valor),
        situacao: data.situacao,
        observacoes: data.observacoes || null,
        numero_nota: isTvi && data.numero_nota ? data.numero_nota : null,
        valor_nota: isTvi && data.valor_nota ? parseCurrency(data.valor_nota) : null,
        pode_parcelar: data.pode_parcelar,
        arquivo_url: data.arquivo_url || null,
        data_vencimento: data.tipo_pendencia === "fiscal" ? data.data_vencimento || null : null,
        created_by: user?.id,
      };

      if (editingPendency) {
        const { error } = await supabase
          .from("fiscal_pendencies")
          .update(payload)
          .eq("id", editingPendency.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("fiscal_pendencies")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-pendencies", companyId] });
      queryClient.invalidateQueries({ queryKey: ["client-tributo-pendencies", companyId] });
      toast.success(editingPendency ? "Pendência atualizada!" : "Pendência cadastrada!");
      handleCloseDialog();
    },
    onError: () => {
      toast.error("Erro ao salvar pendência");
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("fiscal_pendencies")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fiscal-pendencies", companyId] });
      toast.success("Pendência removida!");
    },
    onError: () => {
      toast.error("Erro ao remover pendência");
    },
  });

  const invalidatePaymentQueries = () => {
    [
      ["fiscal-overview-tax-docs", companyId],
      ["fiscal-pendencies", companyId],
      ["company-tax-documents"],
      ["client-tax-records"],
      ["client-tax-docs-pendencies"],
      ["client-tributo-pendencies"],
      ["company-transactions"],
      ["financial-transactions", companyId],
    ].forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
  };

  const parseCurrencyValue = (value: string) => {
    const cleaned = value.replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".");
    return parseFloat(cleaned) || 0;
  };

  const virtualEditMutation = useMutation({
    mutationFn: async ({ item, data }: { item: ExtendedPendency; data: typeof virtualForm }) => {
      const pago = data.situacao === "pago";
      const informado = data.situacao === "informado";
      const semImposto = data.situacao === "sem_imposto";
      const commonPaymentData = {
        pago,
        client_informed_payment: informado,
        data_pagamento: pago ? data.data_pagamento || format(new Date(), "yyyy-MM-dd") : null,
        comprovante_url: data.comprovante_url || null,
        data_vencimento: data.data_vencimento || null,
        updated_at: new Date().toISOString(),
      };

      if (item.origem === "imposto" && item.taxInfo) {
        const taxPayload = {
          company_id: companyId,
          competence_id: item.taxInfo.competenceId,
          tax_id: item.taxInfo.taxId,
          competencia_ref: data.competencia,
          guia_url: data.arquivo_url || null,
          valor_apurado: parseCurrencyValue(data.valor),
          observacao: data.observacoes || null,
          sem_imposto: semImposto,
          ...commonPaymentData,
        };
        if (item.taxInfo.docId.startsWith("task-")) {
          const { data: existing, error: findError } = await supabase
            .from("company_tax_documents")
            .select("id")
            .eq("company_id", companyId)
            .eq("tax_id", item.taxInfo.taxId)
            .eq("competence_id", item.taxInfo.competenceId)
            .maybeSingle();
          if (findError) throw findError;
          if (existing?.id) {
            const { error } = await supabase.from("company_tax_documents").update(taxPayload).eq("id", existing.id);
            if (error) throw error;
          } else {
            const { error } = await supabase.from("company_tax_documents").insert({ ...taxPayload, created_by: user?.id });
            if (error) throw error;
          }
        } else {
          const { error } = await supabase.from("company_tax_documents").update(taxPayload).eq("id", item.taxInfo.docId);
          if (error) throw error;
        }
        return;
      }

      const info = item.installmentInfo;
      if (item.origem !== "parcelamento" || !info) throw new Error("Parcela inválida");
      const installmentId = info.installmentId;
      const parcelaNum = info.parcelaNum;
      const paymentPayload = {
        installment_id: installmentId,
        numero_parcela: parcelaNum,
        valor: parseCurrencyValue(data.valor),
        data_vencimento: data.data_vencimento,
        data_pagamento: pago ? data.data_pagamento || format(new Date(), "yyyy-MM-dd") : null,
        status: pago ? "pago" : informado ? "informado" : "pendente",
        comprovante_url: data.comprovante_url || null,
        observacao: data.observacoes || null,
        updated_at: new Date().toISOString(),
      };
      const { error: paymentError } = info.paymentId
        ? await supabase.from("installment_payments").update(paymentPayload).eq("id", info.paymentId)
        : await supabase.from("installment_payments").insert({ ...paymentPayload, pago_por: pago ? user?.id : null });
      if (paymentError) throw paymentError;

      const documentPayload = {
        installment_id: installmentId,
        competence_id: info.competenceId,
        competencia_ref: data.competencia,
        tipo: "guia",
        nome: `Guia parcela ${parcelaNum}`,
        arquivo_url: data.arquivo_url || data.comprovante_url || "sem-arquivo",
        visibilidade: "cliente",
        pago,
        client_informed_payment: informado,
        data_pagamento: pago ? data.data_pagamento || format(new Date(), "yyyy-MM-dd") : null,
        comprovante_url: data.comprovante_url || null,
        data_vencimento: data.data_vencimento,
        valor: parseCurrencyValue(data.valor),
        updated_at: new Date().toISOString(),
      };
      if (info.documentId) {
        const { error } = await supabase.from("installment_documents").update(documentPayload).eq("id", info.documentId);
        if (error) throw error;
      } else if (data.arquivo_url || data.comprovante_url) {
        const { error } = await supabase.from("installment_documents").insert({ ...documentPayload, created_by: user?.id });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      invalidatePaymentQueries();
      await invalidateInstallmentQueries(queryClient);
      setVirtualEditOpen(false);
      setEditingVirtual(null);
      toast.success("Registro atualizado para o Fiscal e o cliente!");
    },
    onError: (error: Error) => toast.error(error.message || "Erro ao atualizar registro"),
  });

  const installmentEditMutation = useMutation({
    mutationFn: async ({ item, data }: { item: ExtendedPendency; data: typeof installmentForm }) => {
      const installmentId = item.installmentInfo?.installmentId;
      if (!installmentId) throw new Error("Parcelamento inválido");
      const totalParcelas = Math.max(1, Number(data.total_parcelas) || 1);
      const parcelasPagas = Math.min(totalParcelas, Math.max(0, Number(data.parcelas_pagas) || 0));
      const { error } = await supabase.from("company_installments").update({
        descricao: data.descricao,
        tipo: data.tipo,
        orgao: data.orgao,
        numero_processo: data.numero_processo || null,
        valor_total: parseCurrencyValue(data.valor_total),
        valor_parcela: parseCurrencyValue(data.valor_parcela),
        total_parcelas: totalParcelas,
        parcelas_pagas: parcelasPagas,
        dia_vencimento: Math.min(31, Math.max(1, Number(data.dia_vencimento) || 1)),
        data_inicio: data.data_inicio,
        status: data.status,
        observacao: data.observacao || null,
        updated_at: new Date().toISOString(),
      }).eq("id", installmentId);
      if (error) throw error;
      if (data.data_inicio) {
        await realignInstallmentPayments(supabase, installmentId, data.data_inicio, totalParcelas);
      }
    },
    onSuccess: async () => {
      await invalidateInstallmentQueries(queryClient);
      setInstallmentEditOpen(false);
      setEditingInstallment(null);
      toast.success("Parcelamento atualizado!");
    },
    onError: (error: Error) => toast.error(error.message || "Erro ao atualizar parcelamento"),
  });

  const paymentMutation = useMutation({
    mutationFn: async ({ item, pago, dataPagamento, comprovanteUrl }: {
      item: ExtendedPendency;
      pago: boolean;
      dataPagamento?: string;
      comprovanteUrl?: string;
    }) => {
      if (item.origem === "imposto" && item.taxInfo) {
        let documentId = item.taxInfo.docId;
        const paymentData = {
          pago,
          client_informed_payment: false,
          data_pagamento: pago ? dataPagamento || format(new Date(), "yyyy-MM-dd") : null,
          ...(pago && comprovanteUrl ? { comprovante_url: comprovanteUrl } : {}),
          sem_imposto: false,
          updated_at: new Date().toISOString(),
        };

        if (documentId.startsWith("task-")) {
          const { data: existing, error: findError } = await supabase
            .from("company_tax_documents")
            .select("id")
            .eq("company_id", companyId)
            .eq("tax_id", item.taxInfo.taxId)
            .eq("competence_id", item.taxInfo.competenceId)
            .maybeSingle();
          if (findError) throw findError;

          if (existing?.id) {
            documentId = existing.id;
            const { error } = await supabase.from("company_tax_documents").update(paymentData).eq("id", documentId);
            if (error) throw error;
          } else {
            const { data: created, error } = await supabase
              .from("company_tax_documents")
              .insert({
                company_id: companyId,
                competence_id: item.taxInfo.competenceId,
                tax_id: item.taxInfo.taxId,
                guia_url: item.taxInfo.guiaUrl,
                ...paymentData,
              })
              .select("id")
              .single();
            if (error) throw error;
            documentId = created.id;
          }
        } else {
          const { error } = await supabase
            .from("company_tax_documents")
            .update(paymentData)
            .eq("id", documentId);
          if (error) throw error;
        }

        const { error: transactionError } = await supabase
          .from("company_financial_transactions")
          .update({
            status: pago ? "pago" : "pendente",
            data_pagamento: pago ? dataPagamento || format(new Date(), "yyyy-MM-dd") : null,
            updated_at: new Date().toISOString(),
          })
          .eq("company_id", companyId)
          .eq("reference_type", "tax_document")
          .eq("reference_id", documentId);
        if (transactionError) throw transactionError;
      } else if (item.origem === "parcelamento" && item.installmentInfo) {
        const info = item.installmentInfo;
        const paymentData = {
          installment_id: info.installmentId,
          numero_parcela: info.parcelaNum,
          valor: item.valor,
          data_vencimento: item.dueDate,
          status: pago ? "pago" : "pendente",
          data_pagamento: pago ? dataPagamento || format(new Date(), "yyyy-MM-dd") : null,
          ...(pago && comprovanteUrl ? { comprovante_url: comprovanteUrl } : {}),
          pago_por: pago ? user?.id : null,
          updated_at: new Date().toISOString(),
        };
        const { error } = info.paymentId
          ? await supabase.from("installment_payments").update(paymentData).eq("id", info.paymentId)
          : await supabase.from("installment_payments").insert(paymentData);
        if (error) throw error;

        if (info.documentId) {
          const { error: documentError } = await supabase.from("installment_documents").update({
            pago,
            client_informed_payment: false,
            data_pagamento: pago ? dataPagamento || format(new Date(), "yyyy-MM-dd") : null,
            ...(pago && comprovanteUrl ? { comprovante_url: comprovanteUrl } : {}),
            updated_at: new Date().toISOString(),
          }).eq("id", info.documentId);
          if (documentError) throw documentError;
        }
      } else if (item.origem === "manual") {
        const { error } = await supabase
          .from("fiscal_pendencies")
          .update({
            situacao: pago ? "pago" : "em_aberto",
            client_informed_payment: false,
            data_pagamento: pago ? dataPagamento || format(new Date(), "yyyy-MM-dd") : null,
            ...(pago && comprovanteUrl ? { comprovante_url: comprovanteUrl } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", item.id);
        if (error) throw error;
      }

      if (pago) {
        const { data: member } = await supabase
          .from("company_members")
          .select("user_id")
          .eq("company_id", companyId)
          .eq("status", "ativo")
          .not("user_id", "is", null)
          .limit(1)
          .maybeSingle();

        if (member?.user_id) {
          const protocol = `SOL-${format(new Date(), "yyyyMMdd")}-${Math.floor(Math.random() * 100000).toString().padStart(5, "0")}`;
          const { error: requestError } = await supabase.from("client_requests").insert({
            company_id: companyId,
            user_id: member.user_id,
            category: "guia_paga",
            subject: `Confirmação de Pagamento - ${item.tributo}`,
            message: `Pagamento de ${item.tributo}, competência ${item.competencia}, confirmado pela contabilidade.`,
            protocol,
            status: "concluida",
          });
          if (requestError) throw requestError;
        }
      }
    },
    onSuccess: async (_, variables) => {
      invalidatePaymentQueries();
      await invalidateInstallmentQueries(queryClient);
      setPaymentDialog({ open: false, item: null, dataPagamento: format(new Date(), "yyyy-MM-dd"), comprovanteUrl: "" });
      toast.success(variables.pago ? "Pagamento confirmado para o cliente!" : "Imposto reaberto para o cliente!");
    },
    onError: (error: Error) => toast.error(error.message || "Erro ao atualizar pagamento"),
  });

  const openPaymentDialog = (item: ExtendedPendency) => {
    setPaymentDialog({
      open: true,
      item,
      dataPagamento: item.dataPagamento || format(new Date(), "yyyy-MM-dd"),
      comprovanteUrl: item.comprovanteUrl || "",
    });
  };

  const reopenPayment = (item: ExtendedPendency) => {
    if (!confirm(`Marcar ${item.tributo} como não pago? O comprovante será preservado.`)) return;
    paymentMutation.mutate({ item, pago: false });
  };

  const handleOpenDialog = (pendency?: ExtendedPendency) => {
    if (pendency?.origem === "imposto" || pendency?.origem === "parcelamento") {
      setEditingVirtual(pendency);
      setVirtualForm({
        competencia: pendency.competencia || "",
        data_vencimento: pendency.dueDate || "",
        valor: String(pendency.valor || ""),
        situacao: pendency.situacao,
        data_pagamento: pendency.dataPagamento || "",
        arquivo_url: pendency.installmentInfo?.guiaUrl || pendency.taxInfo?.guiaUrl || pendency.arquivo_url || "",
        comprovante_url: pendency.comprovanteUrl || "",
        observacoes: pendency.observacoes || "",
      });
      setVirtualEditOpen(true);
      return;
    }
    if (pendency) {
      setEditingPendency(pendency as Pendency);
      setFormData({
        tipo_pendencia: pendency.tipo_pendencia || "fiscal",
        orgao: pendency.orgao,
        competencia: pendency.competencia,
        tributo: pendency.tributo,
        valor: formatCurrency(pendency.valor),
        situacao: pendency.situacao,
        observacoes: pendency.observacoes || "",
        numero_nota: pendency.numero_nota || "",
        valor_nota: pendency.valor_nota ? String(pendency.valor_nota) : "",
        pode_parcelar: pendency.pode_parcelar !== false,
        arquivo_url: pendency.arquivo_url || "",
        data_vencimento: pendency.dueDate || "",
      });
    } else {
      setEditingPendency(null);
      setFormData({
        tipo_pendencia: "fiscal",
        orgao: "",
        competencia: "",
        tributo: "",
        valor: "",
        situacao: "em_aberto",
        observacoes: "",
        numero_nota: "",
        valor_nota: "",
        pode_parcelar: true,
        arquivo_url: "",
        data_vencimento: "",
      });
    }
    setDialogOpen(true);
  };

  const handleOpenInstallmentEdit = async (item: ExtendedPendency) => {
    const installmentId = item.installmentInfo?.installmentId;
    if (!installmentId) return;
    const { data, error } = await supabase.from("company_installments").select("*").eq("id", installmentId).single();
    if (error || !data) {
      toast.error("Não foi possível carregar o parcelamento");
      return;
    }
    setEditingInstallment(item);
    setInstallmentForm({
      descricao: data.descricao || "",
      tipo: data.tipo || "",
      orgao: data.orgao || "",
      numero_processo: data.numero_processo || "",
      valor_total: String(data.valor_total || ""),
      valor_parcela: String(data.valor_parcela || ""),
      total_parcelas: String(data.total_parcelas || ""),
      parcelas_pagas: String(data.parcelas_pagas || 0),
      dia_vencimento: String(data.dia_vencimento || ""),
      data_inicio: data.data_inicio || "",
      status: data.status || "ativo",
      observacao: data.observacao || "",
    });
    setInstallmentEditOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingPendency(null);
  };

  const handleSubmit = () => {
    if (!formData.orgao || !formData.competencia || !formData.tributo || !formData.valor) {
      toast.error("Preencha todos os campos obrigatórios");
      return;
    }
    saveMutation.mutate(formData);
  };


  // Calculate totals — includes manual pendencies, tax guides and installment parcels
  const activePendencies = filteredPendencies.filter(p => ["em_aberto", "informado", "parcelado", "suspenso"].includes(p.situacao));
  const aVencerPendencies = filteredPendencies.filter(p => p.situacao === "a_vencer");
  const pagoPendencies = filteredPendencies.filter(p => p.situacao === "pago");
  const totalValue = activePendencies.reduce((sum, p) => sum + p.valor, 0);
  const totalAVencer = aVencerPendencies.reduce((sum, p) => sum + p.valor, 0);
  const totalPago = pagoPendencies.reduce((sum, p) => sum + p.valor, 0);

  const totalByOrgao = ORGAOS.map(orgao => {
    const orgaoPendencies = activePendencies.filter(p => p.orgao === orgao.value);
    return {
      ...orgao,
      total: orgaoPendencies.reduce((sum, p) => sum + p.valor, 0),
      count: orgaoPendencies.length,
    };
  }).filter(o => o.count > 0);


  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-500/20">
                  <FileWarning className="h-5 w-5 text-amber-600" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Pendências Fiscais e Financeiras
                    {activePendencies.length > 0 && (
                      <Badge variant="destructive" className="ml-2">
                        {activePendencies.length} {activePendencies.length === 1 ? "pendência" : "pendências"}
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    Relatório de débitos fiscais e obrigações financeiras
                  </CardDescription>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {totalValue > 0 && (
                  <Badge variant="outline" className="text-amber-600 border-amber-600">
                    Total: {formatCurrency(totalValue)}
                  </Badge>
                )}
                {isOpen ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <CardContent className="space-y-4">
            {/* Filters + totals */}
            <div className="space-y-3 rounded-md border bg-background/60 p-3">
              <div className="flex flex-col xl:flex-row xl:items-center gap-3">
              <div className="flex flex-wrap gap-2">
                <Select value={yearFilter} onValueChange={setYearFilter}>
                  <SelectTrigger className="w-[130px] h-9">
                    <SelectValue placeholder="Ano" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableYears.map(y => (
                      <SelectItem key={y} value={y}>{y}</SelectItem>
                    ))}
                    <SelectItem value="all">Todos os anos</SelectItem>
                  </SelectContent>
                </Select>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" className="h-9 w-[170px] justify-between font-normal">
                      <span className="truncate">{situacaoFilterLabel}</span>
                      <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-[220px]">
                    <DropdownMenuLabel>Mostrar status</DropdownMenuLabel>
                    <DropdownMenuCheckboxItem
                      checked={selectedSituacoes.length === SITUACAO_VALUES.length}
                      onCheckedChange={(checked) => setSituacaoFilter(checked ? "todos" : "")}
                      onSelect={(event) => event.preventDefault()}
                    >
                      Todos os status
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    {SITUACOES.map((situacao) => (
                      <DropdownMenuCheckboxItem
                        key={situacao.value}
                        checked={selectedSituacoes.includes(situacao.value)}
                        onCheckedChange={() => toggleSituacao(situacao.value)}
                        onSelect={(event) => event.preventDefault()}
                      >
                        {situacao.label}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
                <div className="rounded-lg border bg-background px-3 py-2">
                  <p className="text-[11px] uppercase text-muted-foreground">Em aberto / vencido</p>
                  <p className="text-sm font-semibold text-red-600">{formatCurrency(totalValue)}</p>
                  <p className="text-[11px] text-muted-foreground">{activePendencies.length} itens</p>
                </div>
                <div className="rounded-lg border bg-background px-3 py-2">
                  <p className="text-[11px] uppercase text-muted-foreground">A vencer</p>
                  <p className="text-sm font-semibold text-amber-600">{formatCurrency(totalAVencer)}</p>
                  <p className="text-[11px] text-muted-foreground">{aVencerPendencies.length} itens</p>
                </div>
                <div className="rounded-lg border bg-background px-3 py-2">
                  <p className="text-[11px] uppercase text-muted-foreground">Pago</p>
                  <p className="text-sm font-semibold text-green-600">{formatCurrency(totalPago)}</p>
                  <p className="text-[11px] text-muted-foreground">{pagoPendencies.length} itens</p>
                </div>
              </div>
              </div>
              <div className="flex flex-col lg:flex-row gap-2 lg:items-center">
                <div className="relative min-w-0 flex-1 lg:max-w-md">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Buscar tributo, órgão, competência, nota..."
                    className="h-9 pl-9 pr-9"
                  />
                  {searchTerm && (
                    <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-9 w-9" onClick={() => setSearchTerm("")} title="Limpar pesquisa">
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 lg:flex lg:flex-1">
                  <Select value={orgaoFilter} onValueChange={setOrgaoFilter}>
                    <SelectTrigger className="h-9 lg:min-w-[155px]"><SelectValue placeholder="Órgão" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os órgãos</SelectItem>
                      {filterOptions.orgaos.map((orgao) => <SelectItem key={orgao} value={orgao}>{getOrgaoConfig(orgao, "fiscal").label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={tributoFilter} onValueChange={setTributoFilter}>
                    <SelectTrigger className="h-9 lg:min-w-[170px]"><SelectValue placeholder="Tributo" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os tributos</SelectItem>
                      {filterOptions.tributos.map((tributo) => <SelectItem key={tributo} value={tributo}>{tributo}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={origemFilter} onValueChange={setOrigemFilter}>
                    <SelectTrigger className="h-9 lg:min-w-[155px]"><SelectValue placeholder="Origem" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todas as origens</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                      <SelectItem value="imposto">Imposto</SelectItem>
                      <SelectItem value="parcelamento">Parcelamento</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between gap-2 lg:justify-end">
                  <span className="whitespace-nowrap text-xs text-muted-foreground">{filteredPendencies.length} resultado{filteredPendencies.length === 1 ? "" : "s"}</span>
                  {hasAdditionalFilters && (
                    <Button type="button" variant="ghost" size="sm" onClick={clearAdditionalFilters} className="h-9">
                      <X className="mr-1 h-4 w-4" /> Limpar
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* View Tabs */}

            <Tabs value={activeView} onValueChange={(v) => setActiveView(v as any)} className="w-full">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-4">
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="dashboard" className="gap-2 flex-1 sm:flex-none">
                    <LayoutDashboard className="h-4 w-4" />
                    Dashboard
                  </TabsTrigger>
                  <TabsTrigger value="fiscal" className="gap-2 flex-1 sm:flex-none">
                    <Building className="h-4 w-4" />
                    Fiscal
                    {fiscalCount > 0 && (
                      <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-[10px] min-w-[20px] justify-center">
                        {fiscalCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="financeira" className="gap-2 flex-1 sm:flex-none">
                    <DollarSign className="h-4 w-4" />
                    Financeiro
                    {financeiroCount > 0 && (
                      <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-[10px] min-w-[20px] justify-center">
                        {financeiroCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="list" className="gap-2 flex-1 sm:flex-none">
                    <List className="h-4 w-4" />
                    Todas
                  </TabsTrigger>
                </TabsList>
                <Button onClick={() => handleOpenDialog()} size="sm" className="w-full sm:w-auto">
                  <Plus className="h-4 w-4 mr-2" />
                  Nova Pendência
                </Button>
              </div>

              <TabsContent value="dashboard" className="mt-0">
                {allPendencies.length > 0 ? (
                  <PendenciesDashboard pendencies={allPendencies} />
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    <FileWarning className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p className="text-lg font-medium">Nenhuma pendência cadastrada</p>
                    <p className="text-sm">Clique em "Nova Pendência" para adicionar</p>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="fiscal" className="mt-0">
                <PendenciesTable 
                  pendencies={filteredPendencies} 
                  isLoading={isLoading} 
                  onEdit={handleOpenDialog} 
                  onEditInstallment={handleOpenInstallmentEdit}
                  onDelete={(id) => deleteMutation.mutate(id)}
                  onManagePayment={openPaymentDialog}
                  onReopen={reopenPayment}
                  isVirtualSupported={true}
                />
              </TabsContent>

              <TabsContent value="financeira" className="mt-0">
                <PendenciesTable 
                  pendencies={filteredPendencies} 
                  isLoading={isLoading} 
                  onEdit={handleOpenDialog} 
                  onEditInstallment={handleOpenInstallmentEdit}
                  onDelete={(id) => deleteMutation.mutate(id)}
                  onManagePayment={openPaymentDialog}
                  onReopen={reopenPayment}
                  isVirtualSupported={true}
                />
              </TabsContent>

              <TabsContent value="list" className="mt-0">
                <PendenciesTable 
                  pendencies={filteredPendencies} 
                  isLoading={isLoading} 
                  onEdit={handleOpenDialog} 
                  onEditInstallment={handleOpenInstallmentEdit}
                  onDelete={(id) => deleteMutation.mutate(id)}
                  onManagePayment={openPaymentDialog}
                  onReopen={reopenPayment}
                  isVirtualSupported={true}
                />
              </TabsContent>
            </Tabs>
          </CardContent>
        </CollapsibleContent>
      </Card>

      {/* Dialog for Add/Edit */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[92vh] max-w-3xl gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b bg-muted/30 px-6 py-5">
            <DialogTitle>
              {editingPendency ? "Editar Pendência" : "Nova Pendência"}
            </DialogTitle>
          </DialogHeader>

          <div className="grid max-h-[calc(92vh-142px)] grid-cols-1 gap-5 overflow-y-auto px-6 py-5 md:grid-cols-2">
            {/* Tipo de Pendência - Primeiro campo */}
            <div className="space-y-2 md:col-span-2">
              <Label>Tipo de Pendência *</Label>
              <div className="grid grid-cols-2 gap-2">
                {TIPOS_PENDENCIA.map(tipo => (
                  <Button
                    key={tipo.value}
                    type="button"
                    variant={formData.tipo_pendencia === tipo.value ? "default" : "outline"}
                    className={cn(
                      "h-auto py-3 flex flex-col items-start text-left",
                      formData.tipo_pendencia === tipo.value && tipo.value === "fiscal" && "bg-primary",
                      formData.tipo_pendencia === tipo.value && tipo.value === "financeira" && "bg-blue-600 hover:bg-blue-700"
                    )}
                    onClick={() => setFormData(prev => ({ 
                      ...prev, 
                      tipo_pendencia: tipo.value,
                      tributo: "" // Limpa o tributo ao mudar o tipo
                    }))}
                  >
                    <span className="font-semibold">{tipo.label}</span>
                  </Button>
                ))}
              </div>
            </div>

            {formData.tipo_pendencia === "fiscal" ? (
              <div className="space-y-2">
                <Label>Órgão *</Label>
                <Select
                  value={formData.orgao}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, orgao: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o órgão" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORGAOS.map(orgao => (
                      <SelectItem key={orgao.value} value={orgao.value}>
                        {orgao.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Credor / Banco *</Label>
                <Select
                  value={formData.orgao}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, orgao: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o credor" />
                  </SelectTrigger>
                  <SelectContent>
                    {CREDORES_FINANCEIROS.map(credor => (
                      <SelectItem key={credor.value} value={credor.value}>
                        {credor.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label>{formData.tipo_pendencia === "fiscal" ? "Competência *" : "Vencimento *"}</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !formData.competencia && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {formData.competencia || "Selecione a data"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={formData.competencia ? parse(formData.competencia, "MMM/yy", new Date(), { locale: ptBR }) : undefined}
                    onSelect={(date) => {
                      if (date) {
                        const formatted = format(date, "MMM/yy", { locale: ptBR });
                        setFormData(prev => ({ ...prev, competencia: formatted }));
                      }
                    }}
                    initialFocus
                    className="pointer-events-auto"
                    locale={ptBR}
                    showYearDropdown
                  />
                </PopoverContent>
              </Popover>
            </div>

            {formData.tipo_pendencia === "fiscal" && (
              <div className="space-y-2">
                <Label>Data de vencimento</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.data_vencimento && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.data_vencimento
                        ? format(parseISO(formData.data_vencimento), "dd/MM/yyyy")
                        : "Selecione o vencimento"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={formData.data_vencimento ? parseISO(formData.data_vencimento) : undefined}
                      onSelect={(date) => setFormData((prev) => ({
                        ...prev,
                        data_vencimento: date ? format(date, "yyyy-MM-dd") : "",
                      }))}
                      initialFocus
                      className="p-3 pointer-events-auto"
                      locale={ptBR}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            )}

            <div className="space-y-2">
              <Label>{formData.tipo_pendencia === "fiscal" ? "Tributo *" : "Tipo de Despesa *"}</Label>
              <Select
                value={formData.tributo}
                onValueChange={(value) => setFormData(prev => ({ ...prev, tributo: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder={formData.tipo_pendencia === "fiscal" ? "Selecione o tributo" : "Selecione o tipo"} />
                </SelectTrigger>
                <SelectContent>
                  {(formData.tipo_pendencia === "fiscal" ? TRIBUTOS_FISCAIS : TRIBUTOS_FINANCEIROS).map(tributo => (
                    <SelectItem key={tributo} value={tributo}>
                      {tributo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Valor *</Label>
              <Input
                placeholder="R$ 0,00"
                value={formData.valor}
                onChange={(e) => {
                  // Allow typing with formatting
                  const value = e.target.value.replace(/[^\d,.-]/g, "");
                  setFormData(prev => ({ ...prev, valor: value }));
                }}
              />
            </div>

            <div className="space-y-2">
              <Label>Situação</Label>
              <Select
                value={formData.situacao}
                onValueChange={(value) => setFormData(prev => ({ ...prev, situacao: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SITUACOES.map(situacao => (
                    <SelectItem key={situacao.value} value={situacao.value}>
                      {situacao.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Tipo de Pagamento</Label>
              <Select
                value={formData.pode_parcelar ? "parcelavel" : "integral"}
                onValueChange={(value) => setFormData(prev => ({ ...prev, pode_parcelar: value === "parcelavel" }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="parcelavel">Pode ser Parcelado</SelectItem>
                  <SelectItem value="integral">Pago Integralmente</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* TVI specific fields */}
            {formData.tributo === "TVI" && (
              <div className="grid grid-cols-1 gap-4 md:col-span-2 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Número da Nota</Label>
                  <Input
                    placeholder="Ex: 12345 (opcional)"
                    value={formData.numero_nota}
                    onChange={(e) => setFormData(prev => ({ ...prev, numero_nota: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Valor da Nota</Label>
                  <Input
                    placeholder="R$ 0,00 (opcional)"
                    value={formData.valor_nota}
                    onChange={(e) => {
                      const value = e.target.value.replace(/[^\d,.-]/g, "");
                      setFormData(prev => ({ ...prev, valor_nota: value }));
                    }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 md:col-span-2">
              <Label>Observações</Label>
              <Textarea
                placeholder="Observações adicionais..."
                value={formData.observacoes}
                onChange={(e) => setFormData(prev => ({ ...prev, observacoes: e.target.value }))}
                rows={3}
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label>Link do Arquivo (Comprovante)</Label>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 sm:flex">
                <Input
                  placeholder="https://drive.google.com/... ou caminho local"
                  value={formData.arquivo_url}
                  onChange={(e) => setFormData(prev => ({ ...prev, arquivo_url: e.target.value }))}
                  className="col-span-3 min-w-0 sm:col-span-1 sm:flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleOpenExplorer}
                  title="Abrir Explorador de Arquivos"
                >
                  <FolderOpen className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handlePasteDirectory}
                  title="Inserir pasta de Certidões"
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <FileUploadButton
                  companyId={companyId}
                  subfolder="fiscal/pendencias"
                  label="Upload"
                  onUploaded={(url) =>
                    setFormData((prev) => ({ ...prev, arquivo_url: url }))
                  }
                />
                {formData.arquivo_url && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => openMedia(formData.arquivo_url)}
                    title="Abrir link"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Cole o link do Drive ou use os botões para inserir o caminho da pasta de Certidões
              </p>
            </div>
          </div>

          <DialogFooter className="border-t bg-background px-6 py-4">
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={saveMutation.isPending}>
              {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editingPendency ? "Salvar" : "Cadastrar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={virtualEditOpen} onOpenChange={setVirtualEditOpen}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Editar {editingVirtual?.origem === "parcelamento" ? "parcela" : "imposto"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Competência</Label>
              <Input
                type="month"
                value={virtualForm.competencia}
                onChange={(event) => setVirtualForm((prev) => ({ ...prev, competencia: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Data de vencimento</Label>
              <Input
                type="date"
                value={virtualForm.data_vencimento}
                onChange={(event) => setVirtualForm((prev) => ({ ...prev, data_vencimento: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Valor</Label>
              <Input
                value={virtualForm.valor}
                onChange={(event) => setVirtualForm((prev) => ({ ...prev, valor: event.target.value.replace(/[^\d,.-]/g, "") }))}
                placeholder="R$ 0,00"
              />
            </div>
            <div className="space-y-2">
              <Label>Situação</Label>
              <Select value={virtualForm.situacao} onValueChange={(value) => setVirtualForm((prev) => ({ ...prev, situacao: value }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SITUACOES.filter((status) => {
                    if (editingVirtual?.origem === "imposto") return !["parcelado", "suspenso"].includes(status.value);
                    return status.value !== "sem_imposto";
                  }).map((status) => (
                    <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {(virtualForm.situacao === "pago" || virtualForm.situacao === "informado") && (
              <div className="space-y-2">
                <Label>Data do pagamento</Label>
                <Input
                  type="date"
                  value={virtualForm.data_pagamento}
                  onChange={(event) => setVirtualForm((prev) => ({ ...prev, data_pagamento: event.target.value }))}
                />
              </div>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label>Guia</Label>
              <div className="flex gap-2">
                <Input value={virtualForm.arquivo_url} onChange={(event) => setVirtualForm((prev) => ({ ...prev, arquivo_url: event.target.value }))} placeholder="Link ou arquivo da guia" />
                <FileUploadButton companyId={companyId} subfolder="fiscal/guias" label="Anexar" onUploaded={(url) => setVirtualForm((prev) => ({ ...prev, arquivo_url: url }))} />
              </div>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Comprovante</Label>
              <div className="flex gap-2">
                <Input value={virtualForm.comprovante_url} onChange={(event) => setVirtualForm((prev) => ({ ...prev, comprovante_url: event.target.value }))} placeholder="Link ou arquivo do comprovante" />
                <FileUploadButton companyId={companyId} subfolder="comprovantes/impostos" label="Anexar" onUploaded={(url) => setVirtualForm((prev) => ({ ...prev, comprovante_url: url }))} />
              </div>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Observações</Label>
              <Textarea value={virtualForm.observacoes} onChange={(event) => setVirtualForm((prev) => ({ ...prev, observacoes: event.target.value }))} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVirtualEditOpen(false)}>Cancelar</Button>
            <Button
              disabled={!editingVirtual || !virtualForm.competencia || !virtualForm.data_vencimento || virtualEditMutation.isPending}
              onClick={() => editingVirtual && virtualEditMutation.mutate({ item: editingVirtual, data: virtualForm })}
            >
              {virtualEditMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={installmentEditOpen} onOpenChange={setInstallmentEditOpen}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Editar parcelamento</DialogTitle></DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Descrição</Label>
              <Input value={installmentForm.descricao} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, descricao: event.target.value }))} />
            </div>
            <div className="space-y-2"><Label>Tipo</Label><Input value={installmentForm.tipo} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, tipo: event.target.value }))} /></div>
            <div className="space-y-2"><Label>Órgão</Label><Input value={installmentForm.orgao} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, orgao: event.target.value }))} /></div>
            <div className="space-y-2"><Label>Número do processo</Label><Input value={installmentForm.numero_processo} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, numero_processo: event.target.value }))} /></div>
            <div className="space-y-2"><Label>Situação</Label><Select value={installmentForm.status} onValueChange={(value) => setInstallmentForm((prev) => ({ ...prev, status: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ativo">Ativo</SelectItem><SelectItem value="quitado">Quitado</SelectItem><SelectItem value="suspenso">Suspenso</SelectItem><SelectItem value="cancelado">Cancelado</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Valor total</Label><Input value={installmentForm.valor_total} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, valor_total: event.target.value.replace(/[^\d,.-]/g, "") }))} /></div>
            <div className="space-y-2"><Label>Valor da parcela</Label><Input value={installmentForm.valor_parcela} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, valor_parcela: event.target.value.replace(/[^\d,.-]/g, "") }))} /></div>
            <div className="space-y-2"><Label>Total de parcelas</Label><Input type="number" min="1" value={installmentForm.total_parcelas} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, total_parcelas: event.target.value }))} /></div>
            <div className="space-y-2"><Label>Parcelas pagas</Label><Input type="number" min="0" value={installmentForm.parcelas_pagas} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, parcelas_pagas: event.target.value }))} /></div>
            <div className="space-y-2"><Label>Data de início</Label><Input type="date" value={installmentForm.data_inicio} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, data_inicio: event.target.value }))} /></div>
            <div className="space-y-2"><Label>Dia de vencimento</Label><Input type="number" min="1" max="31" value={installmentForm.dia_vencimento} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, dia_vencimento: event.target.value }))} /></div>
            <div className="space-y-2 sm:col-span-2"><Label>Observação</Label><Textarea value={installmentForm.observacao} onChange={(event) => setInstallmentForm((prev) => ({ ...prev, observacao: event.target.value }))} rows={3} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInstallmentEditOpen(false)}>Cancelar</Button>
            <Button
              disabled={!editingInstallment || !installmentForm.descricao || !installmentForm.tipo || !installmentForm.orgao || !installmentForm.data_inicio || installmentEditMutation.isPending}
              onClick={() => editingInstallment && installmentEditMutation.mutate({ item: editingInstallment, data: installmentForm })}
            >
              {installmentEditMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={paymentDialog.open}
        onOpenChange={(open) => !open && setPaymentDialog((prev) => ({ ...prev, open: false, item: null }))}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar pagamento</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-md border bg-muted/30 p-3">
              <p className="font-medium">{paymentDialog.item?.tributo}</p>
              <p className="text-sm text-muted-foreground">Competência {paymentDialog.item?.competencia}</p>
              {paymentDialog.item?.clientInformedPayment && (
                <Badge className="mt-2 bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">Informado pelo cliente</Badge>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="fiscal-payment-date">Data do pagamento</Label>
              <Input
                id="fiscal-payment-date"
                type="date"
                value={paymentDialog.dataPagamento}
                onChange={(event) => setPaymentDialog((prev) => ({ ...prev, dataPagamento: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Comprovante</Label>
              <div className="flex gap-2">
                <Input
                  value={paymentDialog.comprovanteUrl}
                  onChange={(event) => setPaymentDialog((prev) => ({ ...prev, comprovanteUrl: event.target.value }))}
                  placeholder="Anexe o arquivo ou cole o link"
                />
                <FileUploadButton
                  companyId={companyId}
                  subfolder="comprovantes/impostos"
                  label="Anexar"
                  onUploaded={(url) => setPaymentDialog((prev) => ({ ...prev, comprovanteUrl: url }))}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentDialog((prev) => ({ ...prev, open: false, item: null }))}>
              Cancelar
            </Button>
            <Button
              disabled={!paymentDialog.item || !paymentDialog.dataPagamento || paymentMutation.isPending}
              onClick={() => {
                if (!paymentDialog.item) return;
                paymentMutation.mutate({
                  item: paymentDialog.item,
                  pago: true,
                  dataPagamento: paymentDialog.dataPagamento,
                  comprovanteUrl: paymentDialog.comprovanteUrl,
                });
              }}
            >
              {paymentMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Confirmar pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Hidden file input for explorer */}
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            // Get the file path (only works in some browsers, otherwise just shows filename)
            const path = (e.target as any).value || file.name;
            setFormData(prev => ({ ...prev, arquivo_url: path }));
            toast.success(`Arquivo selecionado: ${file.name}`);
          }
          e.target.value = "";
        }}
      />
    </Collapsible>
  );
}
