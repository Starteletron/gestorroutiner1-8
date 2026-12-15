import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useEffect, lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Plus, MessageSquare, Clock, ArrowLeft, FileText, Users, Search, Calendar, X, FileStack, ExternalLink, Receipt, DollarSign, Ban } from "lucide-react";
import { format, startOfMonth, endOfMonth, subMonths, isWithinInterval, parseISO } from "date-fns";
import { getDateLocale } from "@/lib/date-locale";
import { NotaFiscalDialog } from "@/components/cliente/NotaFiscalDialog";
import { NotaFiscalLoteDialog } from "@/components/cliente/NotaFiscalLoteDialog";
import { ChatMessages } from "@/components/cliente/ChatMessages";
import { ChatInput } from "@/components/chat/ChatInput";
import { TomadoresList } from "@/components/cliente/TomadoresList";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";
import { EmissoesRelatorioView } from "@/components/cliente/EmissoesRelatorioView";

// Lazy load OrderDetailView from PDVPedidosSite
const OrderDetailView = lazy(() => import("./pdv/PDVPedidosSite").then(module => ({
  default: module.OrderDetailView
})));

const getCategoriesTranslated = (t: any) => [
  { value: "alteracao_cadastral", label: t.catAlteracaoCadastral },
  { value: "segunda_via", label: t.catSegundaVia },
  { value: "nota_fiscal_servico", label: t.catNotaFiscalServico },
  { value: "recalculo_guia", label: t.catRecalculoGuia },
  { value: "duvida_fiscal", label: t.catDuvidaFiscal },
  { value: "duvida_dp", label: t.catDuvidaDp },
  { value: "duvida_contabil", label: t.catDuvidaContabil },
  { value: "melhoria_sistema", label: t.catMelhoriaSistema || "Melhoria do Sistema" },
  { value: "outros", label: t.catOutros },
];

const getStatusLabels = (t: any): Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> => ({
  aberta: { label: t.statusOpen, variant: "default" },
  em_andamento: { label: t.statusInProgress, variant: "secondary" },
  concluida: { label: t.statusCompleted, variant: "outline" },
  cancelada: { label: t.statusCancelled, variant: "destructive" },
});

interface RequestMessage {
  id: string;
  message: string;
  user_id: string;
  created_at: string;
  is_internal: boolean;
}

// Generate month options for filter
const generateMonthOptions = (lang: string = "pt") => {
  const options = [];
  const now = new Date();
  
  for (let i = 0; i < 12; i++) {
    const date = subMonths(now, i);
    const value = format(date, "yyyy-MM");
    const label = format(date, "MMMM 'de' yyyy", { locale: getDateLocale(lang as any) });
    options.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  
  return options;
};

const ClienteSolicitacoes = () => {
  const { selectedCompany, loading: clientLoading } = useClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "solicitacoes");
  const { user } = useAuth();
  const { isDark, theme } = useClientThemeClasses();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const CATEGORIES = getCategoriesTranslated(t);
  const STATUS_LABELS = getStatusLabels(t);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [notaFiscalDialogOpen, setNotaFiscalDialogOpen] = useState(false);
  const [notaFiscalLoteDialogOpen, setNotaFiscalLoteDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<any | null>(null);
  const [selectedOrderGroup, setSelectedOrderGroup] = useState<any | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [searchTerm, setSearchTerm] = usePersistentFilter("ClienteSolicitacoes:searchTerm", "");
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"));
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [requestToCancel, setRequestToCancel] = useState<any | null>(null);
  const [form, setForm] = useState({
    category: "",
    subject: "",
    message: "",
  });

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSearchParams({ tab: value });
  };

  const monthOptions = useMemo(() => generateMonthOptions(language), [language]);

  // Verifica se a empresa pode solicitar NFS-e (serviço ou mista)
  const canRequestNfse = selectedCompany?.tipo_atividade === "servico" || selectedCompany?.tipo_atividade === "mista";

  // Fetch requests with creator name
  const { data: requests, isLoading } = useQuery({
    queryKey: ["client-requests", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data, error } = await supabase
        .from("client_requests")
        .select(`
          *,
          profiles:user_id (full_name)
        `)
        .eq("company_id", selectedCompany.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data.map((req: any) => ({
        ...req,
        creator_name: req.profiles?.full_name || "Cliente"
      }));
    },
    enabled: !!selectedCompany?.id,
  });

  // State for issued invoices filters
  const [invoiceSearchTerm, setInvoiceSearchTerm] = useState("");
  const [invoiceSelectedMonth, setInvoiceSelectedMonth] = useState<string>("all");

  // Fetch issued invoices (completed nota_fiscal_servico requests with invoice_link)
  const { data: issuedInvoices, isLoading: isLoadingInvoices } = useQuery({
    queryKey: ["issued-invoices", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];

      // 1) ALL NFS-e requests (open, in-progress, concluded) — even without a link/attachment.
      // The accountant may not always paste a public URL; we still want the client to see
      // that the request was attended to.
      const { data: requests, error } = await supabase
        .from("client_requests")
        .select(`
          id,
          protocol,
          subject,
          message,
          status,
          attachment_url,
          created_at,
          updated_at,
          client_request_messages (
            id,
            message,
            attachment_url,
            attachment_type,
            created_at
          )
        `)
        .eq("company_id", selectedCompany.id)
        .eq("category", "nota_fiscal_servico")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const invoicesWithLinks = (requests || []).map((req: any) => {
        const messages = req.client_request_messages || [];

        // Try to find proof: link in chat -> attachment in chat -> request attachment
        let invoiceUrl = "";
        const linkMessage = messages.find((msg: any) => {
          const text = msg.message?.toLowerCase() || "";
          return text.includes("http") || text.includes("www.");
        });
        if (linkMessage) {
          const urlMatch = linkMessage.message?.match(/(https?:\/\/[^\s]+)/);
          if (urlMatch) invoiceUrl = urlMatch[1];
        }
        if (!invoiceUrl) {
          const attachMessage = messages.find((msg: any) => msg.attachment_url);
          if (attachMessage) invoiceUrl = attachMessage.attachment_url;
        }
        if (!invoiceUrl && req.attachment_url) {
          invoiceUrl = req.attachment_url;
        }

        // Extract tomador name
        let tomadorName = "";
        const tomadorMatch = req.message?.match(/(?:Nome\/Razão Social|Tomador):\s*(.+?)(?:\n|$)/i);
        if (tomadorMatch) tomadorName = tomadorMatch[1].trim();

        // Extract value
        let valorNota = 0;
        const valorMatch = req.message?.match(/Valor(?:\s+do\s+Serviço)?:\s*R?\$?\s*([\d.,]+)/i);
        if (valorMatch) {
          const valorStr = valorMatch[1].replace(/\./g, "").replace(",", ".");
          valorNota = parseFloat(valorStr) || 0;
        }

        // Bind to competence by creation date (when request was opened)
        const refDate = req.created_at;

        return {
          ...req,
          invoice_url: invoiceUrl,
          tomador_name: tomadorName,
          valor: valorNota,
          competencia: format(parseISO(refDate), "yyyy-MM"),
        };
      });

      // 2) Nota Fiscal Fixa (EMITIR_NOTA_FIXA) do fluxo fiscal
      const { data: substageNotaFixa } = await supabase
        .from("fiscal_workflow_substages")
        .select("id")
        .eq("codigo", "EMITIR_NOTA_FIXA")
        .single();

      let fixedInvoices: any[] = [];

      if (substageNotaFixa?.id) {
        const { data: executions, error: execError } = await supabase
          .from("fiscal_workflow_executions")
          .select(
            "id, arquivo_url, arquivo_nome, valor_nota_fixa, concluido_em, updated_at, status, competence_id"
          )
          .eq("company_id", selectedCompany.id)
          .eq("substage_id", substageNotaFixa.id)
          .eq("status", "concluido")
          .order("updated_at", { ascending: false });

        if (execError) throw execError;

        const competenceIds = Array.from(
          new Set((executions || []).map((e: any) => e.competence_id).filter(Boolean))
        ) as string[];

        const competenceMap = new Map<string, string>();
        if (competenceIds.length > 0) {
          const { data: comps } = await supabase
            .from("competences")
            .select("id, ano_mes")
            .in("id", competenceIds);
          (comps || []).forEach((c: any) => competenceMap.set(c.id, c.ano_mes));
        }

        fixedInvoices = (executions || []).map((exec: any) => {
          const updatedAt = exec.concluido_em || exec.updated_at;
          const comp = exec.competence_id
            ? competenceMap.get(exec.competence_id)
            : undefined;

          return {
            id: `fiscal-${exec.id}`,
            protocol: "NF-FIXA",
            subject: "Nota Fiscal Fixa - Honorários",
            message: "",
            status: "concluida",
            created_at: updatedAt,
            updated_at: updatedAt,
            invoice_url: exec.arquivo_url || "",
            tomador_name: "Honorários",
            valor: exec.valor_nota_fixa || 0,
            competencia: comp || format(parseISO(updatedAt), "yyyy-MM"),
          };
        });
      }

      // 3) Notas fiscais anexadas diretamente pelo escritório (não solicitadas pelo cliente).
      const { data: unsolicitedInvoices, error: unsolicitedError } = await supabase
        .from("company_unsolicited_invoices" as any)
        .select("id, descricao, numero_nota, valor_total, arquivo_url, arquivo_nome, data_emissao, competencia, created_at")
        .eq("company_id", selectedCompany.id)
        .order("created_at", { ascending: false });

      if (unsolicitedError) throw unsolicitedError;

      const officeAttachedInvoices = (unsolicitedInvoices || []).map((nota: any) => {
        const emittedAt = nota.data_emissao ? `${nota.data_emissao}T00:00:00` : nota.created_at;

        return {
          id: `unsolicited-${nota.id}`,
          protocol: nota.numero_nota ? `NF ${nota.numero_nota}` : "NF não solicitada",
          subject: nota.descricao || nota.arquivo_nome || "Nota fiscal não solicitada",
          message: "Nota fiscal anexada pelo escritório.",
          status: "concluida",
          created_at: emittedAt,
          updated_at: emittedAt,
          invoice_url: nota.arquivo_url,
          tomador_name: nota.descricao || nota.arquivo_nome || "Nota fiscal não solicitada",
          valor: Number(nota.valor_total) || 0,
          competencia: nota.competencia,
          is_unsolicited: true,
        };
      });

      // Only show items with a real invoice link/attachment (proof of issuance).
      const withProof = invoicesWithLinks.filter((inv: any) => !!inv.invoice_url);
      const merged = [...withProof, ...fixedInvoices, ...officeAttachedInvoices].sort((a, b) =>
        (b.created_at || "").localeCompare(a.created_at || "")
      );

      return merged;
    },
    enabled: !!selectedCompany?.id,
  });

  // Filter invoices by search term and month
  const { data: allProductsMap = {} } = useQuery({
    queryKey: ["all-order-products", issuedInvoices],
    queryFn: async () => {
      if (!issuedInvoices) return {};
      const productIds = [...new Set(issuedInvoices.map((inv: any) => inv.product_id).filter(Boolean))];
      if (productIds.length === 0) return {};
      const { data: products } = await supabase
        .from("products")
        .select("id, name, sku, image_url, price")
        .in("id", productIds);
      const { data: images } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .in("product_id", productIds);

      const map: Record<string, any> = {};
      (products || []).forEach((p: any) => {
        const productImages = (images || []).filter((i: any) => i.product_id === p.id);
        map[p.id] = {
          ...p,
          thumbnail: productImages[0]?.image_url || p.image_url || null,
          all_images: productImages.map((i: any) => i.image_url),
        };
      });
      return map;
    },
    enabled: !!issuedInvoices && issuedInvoices.length > 0,
  });

  const filteredInvoices = useMemo(() => {
    if (!issuedInvoices) return [];
    
    return issuedInvoices.filter(invoice => {
      // Filter by month
      const matchesMonth = invoiceSelectedMonth === "all" || invoice.competencia === invoiceSelectedMonth;
      
      // Filter by search term
      if (invoiceSearchTerm.trim()) {
        const search = invoiceSearchTerm.toLowerCase();
        return (
          invoice.tomador_name?.toLowerCase().includes(search) ||
          invoice.protocol?.toLowerCase().includes(search) ||
          invoice.subject?.toLowerCase().includes(search)
        );
      }
      
      return matchesMonth;
    });
  }, [issuedInvoices, invoiceSearchTerm, invoiceSelectedMonth]);

  // Group filtered invoices by competencia
  const invoicesByCompetencia = useMemo(() => {
    if (!filteredInvoices) return {};
    
    const grouped: Record<string, typeof filteredInvoices> = {};
    
    filteredInvoices.forEach(invoice => {
      const comp = invoice.competencia;
      if (!grouped[comp]) {
        grouped[comp] = [];
      }
      grouped[comp].push(invoice);
    });
    
    return grouped;
  }, [filteredInvoices]);

  // Calculate totals for summary
  const invoiceTotals = useMemo(() => {
    const total = filteredInvoices?.reduce((sum, inv) => sum + inv.valor, 0) || 0;
    const count = filteredInvoices?.length || 0;
    return { total, count };
  }, [filteredInvoices]);

  // Get unique months from invoices for filter
  const invoiceMonthOptions = useMemo(() => {
    if (!issuedInvoices) return [];
    const months = [...new Set(issuedInvoices.map(inv => inv.competencia))].sort((a, b) => b.localeCompare(a));
    return months.map(month => {
      const [year, m] = month.split("-");
      const label = format(new Date(parseInt(year), parseInt(m) - 1), "MMMM 'de' yyyy", { locale: getDateLocale(language) });
      return { value: month, label: label.charAt(0).toUpperCase() + label.slice(1) };
    });
  }, [issuedInvoices]);

  // Filter requests by month and search term
  const filteredRequests = useMemo(() => {
    if (!requests) return [];

    return requests.filter((request) => {
      // Filter by month
      const requestDate = parseISO(request.created_at);
      const [year, month] = selectedMonth.split("-").map(Number);
      const monthStart = startOfMonth(new Date(year, month - 1));
      const monthEnd = endOfMonth(new Date(year, month - 1));
      const isInMonth = isWithinInterval(requestDate, { start: monthStart, end: monthEnd });

      // If there's a search term, ignore month filter and search everywhere
      if (searchTerm.trim()) {
        const search = searchTerm.toLowerCase();
        return (
          request.subject?.toLowerCase().includes(search) ||
          request.protocol?.toLowerCase().includes(search) ||
          request.message?.toLowerCase().includes(search) ||
          CATEGORIES.find(c => c.value === request.category)?.label.toLowerCase().includes(search)
        );
      }

      return isInMonth;
    });
  }, [requests, selectedMonth, searchTerm]);

  // Fetch messages for selected request
  const { data: messages } = useQuery({
    queryKey: ["request-messages", selectedRequest?.id],
    queryFn: async () => {
      if (!selectedRequest?.id) return [];
      const { data, error } = await supabase
        .from("client_request_messages")
        .select("*")
        .eq("request_id", selectedRequest.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as RequestMessage[];
    },
    enabled: !!selectedRequest?.id,
  });

  // Create request mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id || !user?.id) {
        throw new Error("Usuário não vinculado a uma empresa.");
      }

      const { error } = await supabase.from("client_requests").insert([{
        company_id: selectedCompany.id,
        user_id: user.id,
        category: form.category,
        subject: form.subject,
        message: form.message,
        protocol: "", // Will be overwritten by trigger
      }]);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Solicitação criada com sucesso!" });
      setDialogOpen(false);
      setForm({ category: "", subject: "", message: "" });
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
    },
    onError: (error) => {
      toast({
        title: "Erro ao criar solicitação",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async () => {
      if (!selectedRequest?.id || !user?.id || !newMessage.trim()) return;

      const { error } = await supabase.from("client_request_messages").insert([{
        request_id: selectedRequest.id,
        user_id: user.id,
        message: newMessage.trim(),
        is_internal: false,
      }]);

      if (error) throw error;
    },
    onSuccess: () => {
      setNewMessage("");
      queryClient.invalidateQueries({ queryKey: ["request-messages"] });
    },
    onError: (error) => {
      toast({
        title: "Erro ao enviar mensagem",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Cancel request mutation
  const cancelRequestMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase
        .from("client_requests")
        .update({ status: "cancelada" })
        .eq("id", requestId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: "Solicitação cancelada com sucesso!" });
      setCancelDialogOpen(false);
      setRequestToCancel(null);
      if (selectedRequest?.id === requestToCancel?.id) {
        setSelectedRequest(null);
      }
      queryClient.invalidateQueries({ queryKey: ["client-requests"] });
    },
    onError: (error) => {
      toast({
        title: "Erro ao cancelar solicitação",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleCancelRequest = (request: any, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setRequestToCancel(request);
    setCancelDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.category || !form.subject.trim() || !form.message.trim()) {
      toast({
        title: "Preencha todos os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }
    createMutation.mutate();
  };

  const getCategoryLabel = (value: string) => {
    return CATEGORIES.find((c) => c.value === value)?.label || value;
  };

  if (clientLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <span className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-destructive">
          {t.userNotLinked}
        </p>
      </div>
    );
  }

  // Professional dark theme classes for chat
  const chatBg = isDark ? "bg-[#0d1117]" : "bg-muted/30";
  const chatHeaderBg = isDark ? "bg-gradient-to-r from-[#0d1117] to-[#161b22]" : "bg-primary";
  const chatHeaderText = isDark ? "text-gray-100" : "text-primary-foreground";
  const chatBorderColor = isDark ? "border-white/5" : "border-border";
  const subtleText = isDark ? "text-gray-400" : "text-muted-foreground";
  const avatarBg = isDark ? "bg-[#21262d]" : "bg-primary-foreground/20";

  // Detail view
  if (selectedRequest) {
    const statusInfo = STATUS_LABELS[selectedRequest.status] || STATUS_LABELS.aberta;
    const isClosed = selectedRequest.status === "concluida" || selectedRequest.status === "cancelada";

    if (selectedOrderGroup) {
      return (
        <Suspense fallback={
          <div className="flex flex-col items-center justify-center h-[calc(100vh-180px)] space-y-4">
            <Skeleton className="h-12 w-[80%]" />
            <Skeleton className="h-64 w-[80%]" />
            <Skeleton className="h-12 w-[80%]" />
          </div>
        }>
          <OrderDetailView
            group={selectedOrderGroup}
            effectiveStatus={selectedOrderGroup.status}
            onBack={() => {
              setSelectedOrderGroup(null);
              setSelectedRequest(null);
            }}
            productsMap={allProductsMap}
            company={selectedCompany}
          />
        </Suspense>
      );
    }

    return (
      <div
        className={cn(
          "flex flex-col h-[calc(100vh-180px)] max-h-[700px] min-h-0 overflow-hidden",
          isDark ? "" : "border-x border-b border-border"
        )}
      >
        {/* Header - Themed */}
        <div className={cn("flex items-center gap-3 p-4", chatHeaderBg, chatHeaderText)}>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSelectedRequest(null)}
            className={cn("h-9 w-9 rounded-full", isDark ? "text-white hover:bg-white/10" : "text-primary-foreground hover:bg-white/20")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-semibold text-sm", avatarBg, chatHeaderText)}>
              {selectedCompany?.razao_social?.substring(0, 2).toUpperCase() || "AC"}
            </div>
            <div className="min-w-0">
              <p className="font-semibold truncate">{selectedCompany?.razao_social || "Minha Empresa"}</p>
              <p className={cn("text-xs", isDark ? "text-gray-400" : "text-primary-foreground/70")}>
                {selectedRequest.protocol} • {getCategoryLabel(selectedRequest.category)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isClosed && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleCancelRequest(selectedRequest)}
                className={cn(
                  "h-8",
                  isDark 
                    ? "text-red-400 hover:text-red-300 hover:bg-red-500/20" 
                    : "text-red-500 hover:text-red-400 hover:bg-red-500/20"
                )}
              >
                <Ban className="h-4 w-4 mr-1" />
                {t.cancel}
              </Button>
            )}
            <Badge 
              variant={statusInfo.variant} 
              className={cn("shrink-0 border-0", isDark ? "bg-white/10 text-white" : "bg-white/20 text-primary-foreground")}
            >
              {statusInfo.label}
            </Badge>
          </div>
        </div>

        {/* Messages area - Themed */}
        <div className={cn("flex-1 min-h-0 overflow-hidden", chatBg)}>
          <ChatMessages 
            messages={messages || []}
            currentUserId={user?.id}
            initialMessage={selectedRequest.message}
            initialDate={selectedRequest.created_at}
            initialSenderName={selectedRequest.creator_name}
            isDark={isDark}
          />
        </div>

        {/* Input area - Themed */}
        {!isClosed ? (
          <div className={cn("border-t", chatBg, chatBorderColor)}>
            <ChatInput
              value={newMessage}
              onChange={setNewMessage}
              onSend={() => sendMessageMutation.mutate()}
              disabled={sendMessageMutation.isPending}
              placeholder="Digite sua mensagem..."
              isDark={isDark}
            />
          </div>
        ) : (
          <div className={cn("p-4 border-t text-center", chatBg, chatBorderColor)}>
            <p className={cn("text-sm", subtleText)}>
              {t.requestWas} {selectedRequest.status === "concluida" ? t.completedFeminine : t.cancelledFeminine}
            </p>
          </div>
        )}
      </div>
    );
  }

  // List view with tabs
  return (
    <div className="space-y-6 overflow-hidden">
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <ReorderableTabsList groupKey="ClienteSolicitacoes" className={cn(
          "w-full justify-start rounded-none bg-transparent h-auto p-0 border-b overflow-x-auto overflow-y-hidden scrollbar-none whitespace-nowrap flex-nowrap",
          isDark ? "border-white/5" : "border-slate-100"
        )}>
          <TabsTrigger 
            value="solicitacoes" 
            className={cn(
              "flex items-center gap-2 rounded-none border-b-2 border-transparent px-6 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-slate-900"
            )}
          >
            <MessageSquare className="h-4 w-4" />
            {t.requestsTab}
          </TabsTrigger>
          <TabsTrigger
            value="relatorio-emissoes"
            className={cn(
              "flex items-center gap-2 rounded-none border-b-2 border-transparent px-6 py-3 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none",
              isDark ? "text-slate-400 data-[state=active]:text-white" : "text-slate-500 data-[state=active]:text-slate-900"
            )}
          >
            <FileStack className="h-4 w-4" />
            Relatório de Emissões
          </TabsTrigger>
          {/* Aba "Notas Emitidas" removida — agora fica na Central de Notas em Financeiro */}
          {/* Aba "Meus Clientes / Tomadores" removida — migrada para a aba Clientes */}
        </ReorderableTabsList>

        <TabsContent value="solicitacoes" className="space-y-4 mt-6">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h1 className={cn("text-2xl font-bold", theme.textPrimary)}>{t.requestsTab}</h1>
            <div className="flex items-center gap-2">
              {canRequestNfse && (
                <>
                  <Button 
                    variant="outline" 
                    onClick={() => setNotaFiscalLoteDialogOpen(true)}
                    className={cn(isDark && "border-white/10 bg-[#21262d] hover:bg-[#30363d] text-white")}
                  >
                    <FileStack className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">{t.batch}</span>
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => setNotaFiscalDialogOpen(true)}
                    className={cn(isDark && "border-white/10 bg-[#21262d] hover:bg-[#30363d] text-white")}
                  >
                    <FileText className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">NFS-e</span>
                  </Button>
                </>
              )}
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">{t.newFeminine}</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className={cn(
                  "rounded-none border-none",
                  isDark && "bg-[#161b22]"
                )}>
                  <DialogHeader>
                    <DialogTitle className={cn(isDark && "text-white")}>{t.newRequest2}</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label className={cn(isDark && "text-white")}>{t.categoryRequired}</Label>
                      <Select
                        value={form.category}
                        onValueChange={(value) => setForm({ ...form, category: value })}
                      >
                        <SelectTrigger className={cn(
                          isDark && "bg-[#21262d] border-white/10 text-white"
                        )}>
                          <SelectValue placeholder={t.selectACategory} />
                        </SelectTrigger>
                        <SelectContent className={cn(
                          isDark && "bg-[#21262d] border-white/10"
                        )}>
                          {CATEGORIES.filter(cat => 
                            cat.value !== "nota_fiscal_servico" || canRequestNfse
                          ).map((cat) => (
                            <SelectItem 
                              key={cat.value} 
                              value={cat.value}
                              className={cn(
                                isDark && "text-white hover:bg-[#30363d] focus:bg-[#30363d] focus:text-white"
                              )}
                            >
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className={cn(isDark && "text-white")}>{t.subjectRequired}</Label>
                      <Input
                        value={form.subject}
                        onChange={(e) => setForm({ ...form, subject: e.target.value })}
                        placeholder={t.briefDescription}
                        className={cn(isDark && "bg-[#21262d] border-white/10 text-white placeholder:text-gray-500")}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className={cn(isDark && "text-white")}>{t.messageRequired}</Label>
                      <Textarea
                        value={form.message}
                        onChange={(e) => setForm({ ...form, message: e.target.value })}
                        placeholder={t.describeRequest}
                        rows={4}
                        className={cn(isDark && "bg-[#21262d] border-white/10 text-white placeholder:text-gray-500")}
                      />
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={createMutation.isPending}
                    >
                      {createMutation.isPending ? t.sending : t.sendRequest}
                    </Button>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          {/* Search and Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className={cn("absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
              <Input
                placeholder={t.searchBySubjectProtocol}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={cn("pl-10 pr-10", isDark && "bg-[#21262d] border-white/10 text-white placeholder:text-gray-500")}
              />
              {searchTerm && (
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn("absolute right-1 top-1/2 transform -translate-y-1/2 h-7 w-7", isDark && "hover:bg-white/10")}
                  onClick={() => setSearchTerm("")}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            {!searchTerm && (
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className={cn("w-full sm:w-[200px]", isDark && "bg-[#21262d] border-white/10 text-white")}>
                  <Calendar className="h-4 w-4 mr-2" />
                  <SelectValue placeholder={t.selectMonth} />
                </SelectTrigger>
                <SelectContent className={cn(isDark && "bg-[#21262d] border-white/10")}>
                  {monthOptions.map((option) => (
                    <SelectItem 
                      key={option.value} 
                      value={option.value}
                      className={cn(isDark && "text-white focus:bg-[#30363d] focus:text-white")}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {searchTerm && (
            <p className={cn("text-sm", theme.textSecondary)}>
              {t.searchingAllMonths} "{searchTerm}"
            </p>
          )}

          <NotaFiscalDialog 
            open={notaFiscalDialogOpen} 
            onOpenChange={setNotaFiscalDialogOpen} 
          />

          <NotaFiscalLoteDialog
            open={notaFiscalLoteDialogOpen}
            onOpenChange={setNotaFiscalLoteDialogOpen}
          />

          {isLoading ? (
            <p className={cn("text-center py-8", theme.textSecondary)}>{t.loading}</p>
          ) : filteredRequests && filteredRequests.length > 0 ? (
            <div className="divide-y border-y border-border/50">
              {filteredRequests.map((request) => {
                const statusInfo = STATUS_LABELS[request.status] || STATUS_LABELS.aberta;

                return (
                  <div
                    key={request.id}
                    className={cn(
                      "cursor-pointer transition-colors p-4",
                      isDark 
                        ? "bg-transparent hover:bg-[#21262d]" 
                        : "bg-transparent hover:bg-muted/50",
                      request.status === "cancelada" && (isDark 
                        ? "bg-red-500/5" 
                        : "bg-red-50")
                    )}
                    onClick={() => {
                      setSelectedRequest(request);
                      // If it's a service invoice request and we have issuedInvoices,
                      // try to find the matching group to show "Gestão de Pedidos" style details
                      if (request.category === "nota_fiscal_servico" && issuedInvoices) {
                        const matchingInvoice = issuedInvoices.find((inv: any) => 
                          inv.protocol === request.protocol || 
                          (inv.subject && inv.subject === request.subject) ||
                          (request.message && inv.tomador_name && request.message.includes(inv.tomador_name))
                        );
                        
                        if (matchingInvoice) {
                          // Construct a group object similar to what PDVPedidosSite expects
                          const group = {
                            key: matchingInvoice.id,
                            order_number: matchingInvoice.protocol?.replace("NF-", ""),
                            date: matchingInvoice.created_at,
                            customer: { nome: matchingInvoice.tomador_name },
                            vendedor: null,
                            items: [{
                              id: matchingInvoice.id,
                              product_id: matchingInvoice.product_id,
                              produto_nome: matchingInvoice.subject || "Serviço",
                              preco_total: matchingInvoice.valor,
                              status: matchingInvoice.status,
                              company_id: selectedCompany.id,
                              customer_id: matchingInvoice.customer_id
                            }],
                            totalPrice: matchingInvoice.valor,
                            status: matchingInvoice.status,
                            forma_pagamento: "pix", // Default
                            forma_entrega: "entrega",
                            comprovante_url: null,
                            nota_fiscal_url: matchingInvoice.invoice_url,
                            observacao: matchingInvoice.message
                          };
                          setSelectedOrderGroup(group);
                        }
                      }
                    }}
                  >
                    <div className="overflow-hidden">
                      <div className="flex items-start justify-between gap-4 overflow-hidden">
                        <div className="flex items-start gap-3 flex-1 min-w-0 overflow-hidden">
                          <div className={cn(
                            "p-2 rounded-lg shrink-0",
                            isDark ? "bg-[#9b8a54]/20" : "bg-primary/10"
                          )}>
                            <MessageSquare className={cn("h-4 w-4", isDark ? "text-[#9b8a54]" : "text-primary")} />
                          </div>
                          <div className="min-w-0 flex-1 overflow-hidden">
                            <p className={cn("text-xs font-mono truncate", theme.textSecondary)}>
                              {request.protocol}
                            </p>
                            <p className={cn("font-medium truncate max-w-full", theme.textPrimary)}>{request.subject}</p>
                            <p className={cn("text-sm truncate", theme.textSecondary)}>
                              {getCategoryLabel(request.category)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 shrink-0">
                          <div className="text-right">
                            <Badge 
                              variant={statusInfo.variant} 
                              className={cn(
                                "mb-1",
                                isDark && statusInfo.variant === "default" && "bg-[#9b8a54]/20 text-[#c4b478] border-[#9b8a54]/30",
                                isDark && statusInfo.variant === "secondary" && "bg-blue-500/20 text-blue-400 border-blue-500/30",
                                isDark && statusInfo.variant === "outline" && "bg-green-500/20 text-green-400 border-green-500/30",
                                isDark && statusInfo.variant === "destructive" && "bg-red-500/20 text-red-400 border-red-500/30"
                              )}
                            >
                              {statusInfo.label}
                            </Badge>
                            <p className={cn("text-xs flex items-center gap-1 justify-end", theme.textSecondary)}>
                              <Clock className="h-3 w-3" />
                              {format(new Date(request.updated_at), "dd/MM/yy", {
                                locale: getDateLocale(language),
                              })}
                            </p>
                          </div>
                          {(request.status === "aberta" || request.status === "em_andamento") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className={cn(
                                "h-8 w-8 shrink-0",
                                isDark 
                                  ? "text-red-400 hover:text-red-300 hover:bg-red-500/10" 
                                  : "text-red-500 hover:text-red-600 hover:bg-red-500/10"
                              )}
                              onClick={(e) => handleCancelRequest(request, e)}
                              title={t.cancelRequest}
                            >
                              <Ban className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
              );
              })}
            </div>
          ) : (
            <div className={cn("text-center py-12 border border-dashed rounded-lg", isDark ? "border-white/10" : "border-border")}>
              <p className={theme.textSecondary}>
                {searchTerm 
                  ? `${t.noRequestFound} "${searchTerm}"`
                  : t.noRequestThisMonth
                }
              </p>
            </div>
          )}
        </TabsContent>

        <TabsContent value="relatorio-emissoes" className="space-y-4 mt-6">
          <EmissoesRelatorioView />
        </TabsContent>

        {/* Aba "Notas Emitidas" removida — conteúdo migrado para Central de Notas em Financeiro */}
        {/* Aba "Meus Clientes / Tomadores" removida — conteúdo migrado para a aba Clientes */}
      </Tabs>

      {/* Cancel Request Dialog */}
      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22]", "rounded-none border-none")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={cn(isDark && "text-white")}>
              {t.cancelRequest}
            </AlertDialogTitle>
            <AlertDialogDescription className={cn(isDark && "text-gray-400")}>
              {t.cancelConfirm} 
              {requestToCancel && (
                <span className="block mt-2 font-medium">
                  {requestToCancel.protocol} - {requestToCancel.subject}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel 
              className={cn(isDark && "bg-[#21262d] border-white/10 text-white hover:bg-[#30363d]")}
            >
              {t.back}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => requestToCancel && cancelRequestMutation.mutate(requestToCancel.id)}
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={cancelRequestMutation.isPending}
            >
              {cancelRequestMutation.isPending ? t.cancelling : t.yesCancel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ClienteSolicitacoes;
