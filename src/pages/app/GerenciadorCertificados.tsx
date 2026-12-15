import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTenant } from "@/contexts/TenantContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Key,
  Plus,
  Package,
  ShoppingCart,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Clock,
  Building2,
  Edit,
  Search,
  Calendar,
  Users,
  Zap,
  DollarSign,
  Download,
  ExternalLink,
  Link2,
  Upload,
  FileText,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { format, differenceInDays, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CERTIFICATE_TYPES } from "@/lib/constants";
import { useMediaViewer } from "@/components/ui/MediaViewer";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

// Use shared certificate types from constants
const tiposCertificado = CERTIFICATE_TYPES;

const GerenciadorCertificados = () => {
  const { openMedia } = useMediaViewer();
  const { isAdmin, isSuperAdmin } = useAuth();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "empresas");
  const [stockDialogOpen, setStockDialogOpen] = useState(false);
  const [saleDialogOpen, setSaleDialogOpen] = useState(false);
  const [movementDialogOpen, setMovementDialogOpen] = useState(false);
  const [companyDialogOpen, setCompanyDialogOpen] = useState(false);
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<any>(null);
  const [selectedMember, setSelectedMember] = useState<any>(null);
  const [companySearch, setCompanySearch] = useState(searchParams.get("search") || "");
  const [filterStatus, setFilterStatus] = usePersistentFilter<string>("GerenciadorCertificados:filterStatus", "todos");
  const [filterTipo, setFilterTipo] = useState<string>("todos");
  const [memberSearch, setMemberSearch] = useState(searchParams.get("search") || "");
  
  // Form states - Company Certificate
  const [companyForm, setCompanyForm] = useState({
    certificado_digital_tipo: "",
    certificado_digital_vencimento: "",
    certificado_digital_valor: "",
  });

  // Form states - Member Certificate
  const [memberForm, setMemberForm] = useState({
    certificado_digital_tipo: "",
    certificado_digital_vencimento: "",
    certificado_digital_valor: "",
    certificado_digital_tipo_anexo: "link" as "link" | "upload",
    certificado_digital_link_externo: "",
    certificado_digital_arquivo_path: "",
  });

  const [selectedMemberFile, setSelectedMemberFile] = useState<File | null>(null);
  const [isUploadingMember, setIsUploadingMember] = useState(false);
  const memberFileInputRef = useRef<HTMLInputElement>(null);

  // Form states - Stock
  const [stockForm, setStockForm] = useState({
    tipo: "",
    descricao: "",
    preco_venda: "",
    preco_custo: "",
    quantidade_disponivel: "",
    quantidade_minima: "5",
    fornecedor: "",
    validade_meses: "12",
  });

  // Form states - Sale
  const [saleForm, setSaleForm] = useState({
    stock_id: "",
    cliente_nome: "",
    cliente_documento: "",
    tipo_certificado: "",
    quantidade: "1",
    valor_unitario: "",
    forma_pagamento: "",
    observacao: "",
  });

  // Form states - Movement
  const [movementForm, setMovementForm] = useState({
    stock_id: "",
    tipo: "entrada",
    quantidade: "",
    motivo: "",
  });

  // Queries
  const { data: stock = [], isLoading: loadingStock } = useQuery({
    queryKey: ["certificate-stock"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("certificate_stock")
        .select("*")
        .order("tipo");
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  // Query for companies with certificates
  const { data: companies = [], isLoading: loadingCompanies } = useQuery({
    queryKey: ["companies-certificates", tenant?.id],
    queryFn: async () => {
      let query = supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, certificado_digital_tipo, certificado_digital_vencimento, certificado_digital_valor, certificado_digital_ultima_verificacao, status")
        .eq("status", "ativo")
        .order("razao_social");
      if (!isSuperAdmin && tenant?.id) {
        query = query.eq("tenant_id", tenant.id);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  // Query for company members with certificates
  const { data: members = [], isLoading: loadingMembers } = useQuery({
    queryKey: ["members-certificates", tenant?.id],
    queryFn: async () => {
      let query = supabase
        .from("company_members")
        .select("id, nome, email, cpf, funcao, certificado_digital_tipo, certificado_digital_vencimento, certificado_digital_valor, certificado_digital_ultima_verificacao, company_id, companies(razao_social, nome_fantasia)")
        .order("nome");
      if (!isSuperAdmin && tenant?.id) {
        query = query.eq("companies.tenant_id", tenant.id);
      }
      const { data, error } = await query;
      if (error) throw error;
      // Filter out members whose company doesn't match tenant (for non-super admins)
      if (!isSuperAdmin && tenant?.id) {
        return data.filter((m: any) => m.companies !== null);
      }
      return data;
    },
    enabled: isAdmin,
  });

  const { data: sales = [], isLoading: loadingSales } = useQuery({
    queryKey: ["certificate-sales"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("certificate_sales")
        .select("*, certificate_stock(tipo)")
        .order("data_venda", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  const { data: movements = [] } = useQuery({
    queryKey: ["certificate-movements"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("certificate_stock_movements")
        .select("*, certificate_stock(tipo)")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });

  // Mutations
  const addStockMutation = useMutation({
    mutationFn: async (data: typeof stockForm) => {
      const { error } = await supabase.from("certificate_stock").insert({
        tipo: data.tipo,
        descricao: data.descricao || null,
        preco_venda: parseFloat(data.preco_venda) || 0,
        preco_custo: parseFloat(data.preco_custo) || 0,
        quantidade_disponivel: parseInt(data.quantidade_disponivel) || 0,
        quantidade_minima: parseInt(data.quantidade_minima) || 5,
        fornecedor: data.fornecedor || null,
        validade_meses: parseInt(data.validade_meses) || 12,
        tenant_id: tenant?.id || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["certificate-stock"] });
      setStockDialogOpen(false);
      setStockForm({
        tipo: "",
        descricao: "",
        preco_venda: "",
        preco_custo: "",
        quantidade_disponivel: "",
        quantidade_minima: "5",
        fornecedor: "",
        validade_meses: "12",
      });
      toast.success("Certificado adicionado ao estoque!");
    },
    onError: () => toast.error("Erro ao adicionar certificado"),
  });

  const addSaleMutation = useMutation({
    mutationFn: async (data: typeof saleForm) => {
      const valorTotal = parseFloat(data.valor_unitario) * parseInt(data.quantidade);
      const { error } = await supabase.from("certificate_sales").insert({
        stock_id: data.stock_id || null,
        cliente_nome: data.cliente_nome,
        cliente_documento: data.cliente_documento || null,
        tipo_certificado: data.tipo_certificado,
        quantidade: parseInt(data.quantidade),
        valor_unitario: parseFloat(data.valor_unitario),
        valor_total: valorTotal,
        forma_pagamento: data.forma_pagamento || null,
        observacao: data.observacao || null,
        tenant_id: tenant?.id || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["certificate-sales"] });
      queryClient.invalidateQueries({ queryKey: ["certificate-stock"] });
      queryClient.invalidateQueries({ queryKey: ["certificate-movements"] });
      setSaleDialogOpen(false);
      setSaleForm({
        stock_id: "",
        cliente_nome: "",
        cliente_documento: "",
        tipo_certificado: "",
        quantidade: "1",
        valor_unitario: "",
        forma_pagamento: "",
        observacao: "",
      });
      toast.success("Venda registrada com sucesso!");
    },
    onError: () => toast.error("Erro ao registrar venda"),
  });

  const addMovementMutation = useMutation({
    mutationFn: async (data: typeof movementForm) => {
      // First add movement
      const { error: movError } = await supabase.from("certificate_stock_movements").insert({
        stock_id: data.stock_id,
        tipo: data.tipo,
        quantidade: parseInt(data.quantidade),
        motivo: data.motivo || null,
        tenant_id: tenant?.id || null,
      } as any);
      if (movError) throw movError;

      // Update stock
      const stockItem = stock.find((s: any) => s.id === data.stock_id);
      if (stockItem) {
        const newQty = data.tipo === "entrada" 
          ? stockItem.quantidade_disponivel + parseInt(data.quantidade)
          : data.tipo === "saida"
          ? stockItem.quantidade_disponivel - parseInt(data.quantidade)
          : parseInt(data.quantidade); // ajuste

        const { error: updateError } = await supabase
          .from("certificate_stock")
          .update({ quantidade_disponivel: newQty })
          .eq("id", data.stock_id);
        if (updateError) throw updateError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["certificate-stock"] });
      queryClient.invalidateQueries({ queryKey: ["certificate-movements"] });
      setMovementDialogOpen(false);
      setMovementForm({ stock_id: "", tipo: "entrada", quantidade: "", motivo: "" });
      toast.success("Movimentação registrada!");
    },
    onError: () => toast.error("Erro ao registrar movimentação"),
  });

  const updateSaleStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const updates: any = { status };
      if (status === "emitido") {
        updates.data_emissao = new Date().toISOString().split("T")[0];
      }
      const { error } = await supabase.from("certificate_sales").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["certificate-sales"] });
      toast.success("Status atualizado!");
    },
  });

  // Mutation to update company certificate - also syncs with company record
  const updateCompanyCertificate = useMutation({
    mutationFn: async ({ companyId, tipo, vencimento, valor }: { companyId: string; tipo: string | null; vencimento: string | null; valor?: number | null }) => {
      const { error } = await supabase
        .from("companies")
        .update({
          certificado_digital_tipo: tipo || null,
          certificado_digital_vencimento: vencimento || null,
          certificado_digital_valor: valor || null,
        })
        .eq("id", companyId);
      if (error) throw error;
    },
    onSuccess: () => {
      // Invalidate both certificate list AND company details queries
      queryClient.invalidateQueries({ queryKey: ["companies-certificates"] });
      queryClient.invalidateQueries({ queryKey: ["company"] });
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setCompanyDialogOpen(false);
      setSelectedCompany(null);
      setCompanyForm({ certificado_digital_tipo: "", certificado_digital_vencimento: "", certificado_digital_valor: "" });
      toast.success("Certificado da empresa atualizado!");
    },
    onError: () => toast.error("Erro ao atualizar certificado"),
  });

  // Mutation to manually trigger a certificate check/action
  const triggerCertificateAction = useMutation({
    mutationFn: async ({ id, type }: { id: string; type: 'company' | 'member' }) => {
      const table = type === 'company' ? 'companies' : 'company_members';
      const { error } = await supabase
        .from(table)
        .update({
          certificado_digital_ultima_verificacao: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companies-certificates"] });
      queryClient.invalidateQueries({ queryKey: ["members-certificates"] });
      toast.success("Certificado acionado com sucesso!");
    },
    onError: () => toast.error("Erro ao acionar certificado"),
  });

  // Mutation to update member certificate
  const updateMemberCertificate = useMutation({
    mutationFn: async ({ memberId, tipo, vencimento, valor, tipoAnexo, linkExterno }: { memberId: string; tipo: string | null; vencimento: string | null; valor?: number | null; tipoAnexo?: string; linkExterno?: string }) => {
      let arquivoPath: string | null = selectedMember?.certificado_digital_arquivo_path || null;

      if (tipoAnexo === "upload" && selectedMemberFile) {
        setIsUploadingMember(true);
        const fileExt = selectedMemberFile.name.split(".").pop();
        const fileName = `cert-${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        const filePath = `members/${selectedMember.company_id}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from("company-documents")
          .upload(filePath, selectedMemberFile);

        if (uploadError) throw uploadError;
        arquivoPath = filePath;
        setIsUploadingMember(false);
      }

      const { error } = await supabase
        .from("company_members")
        .update({
          certificado_digital_tipo: tipo || null,
          certificado_digital_vencimento: vencimento || null,
          certificado_digital_valor: valor || null,
          certificado_digital_tipo_anexo: tipoAnexo || 'link',
          certificado_digital_link_externo: tipoAnexo === 'link' ? (linkExterno || null) : null,
          certificado_digital_arquivo_path: tipoAnexo === 'upload' ? arquivoPath : null,
        } as any)
        .eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["members-certificates"] });
      queryClient.invalidateQueries({ queryKey: ["company-socios"] });
      setMemberDialogOpen(false);
      setSelectedMember(null);
      setMemberForm({ 
        certificado_digital_tipo: "", 
        certificado_digital_vencimento: "", 
        certificado_digital_valor: "",
        certificado_digital_tipo_anexo: "link",
        certificado_digital_link_externo: "",
        certificado_digital_arquivo_path: "",
      });
      toast.success("Certificado do sócio atualizado!");
    },
    onError: () => toast.error("Erro ao atualizar certificado"),
  });

  // Stats
  const totalEstoque = stock.reduce((acc: number, s: any) => acc + (s.quantidade_disponivel || 0), 0);
  const estoqueBaixo = stock.filter((s: any) => s.quantidade_disponivel <= s.quantidade_minima);
  const vendasMes = sales.filter((s: any) => {
    const saleDate = new Date(s.data_venda);
    const now = new Date();
    return saleDate.getMonth() === now.getMonth() && saleDate.getFullYear() === now.getFullYear();
  });
  const receitaMes = vendasMes.reduce((acc: number, s: any) => acc + (s.valor_total || 0), 0);

  // Company certificate stats
  const companiesWithCert = companies.filter((c: any) => c.certificado_digital_tipo);
  const companiesWithoutCert = companies.filter((c: any) => !c.certificado_digital_tipo);
  const expiringCerts = companies.filter((c: any) => {
    if (!c.certificado_digital_vencimento) return false;
    const daysUntil = differenceInDays(new Date(c.certificado_digital_vencimento), new Date());
    return daysUntil >= 0 && daysUntil <= 30;
  });
  const expiredCerts = companies.filter((c: any) => {
    if (!c.certificado_digital_vencimento) return false;
    return differenceInDays(new Date(c.certificado_digital_vencimento), new Date()) < 0;
  });

  // Filtered companies
  const filteredCompanies = companies.filter((c: any) => {
    const search = companySearch.toLowerCase();
    const matchesSearch = (
      c.razao_social?.toLowerCase().includes(search) ||
      c.nome_fantasia?.toLowerCase().includes(search) ||
      c.cnpj?.includes(search)
    );
    if (!matchesSearch) return false;

    if (filterTipo !== "todos") {
      if (filterTipo === "sem" && c.certificado_digital_tipo) return false;
      if (filterTipo !== "sem" && c.certificado_digital_tipo !== filterTipo) return false;
    }

    if (filterStatus !== "todos") {
      const venc = c.certificado_digital_vencimento;
      if (filterStatus === "sem") {
        if (venc) return false;
      } else {
        if (!venc) return false;
        const days = differenceInDays(new Date(venc), new Date());
        if (filterStatus === "vencido" && days >= 0) return false;
        if (filterStatus === "vencer" && (days < 0 || days > 30)) return false;
        if (filterStatus === "valido" && days <= 30) return false;
      }
    }

    return true;
  });


  // Filtered members
  const filteredMembers = members.filter((m: any) => {
    const search = memberSearch.toLowerCase();
    const matchesSearch = (
      m.nome?.toLowerCase().includes(search) ||
      m.email?.toLowerCase().includes(search) ||
      m.cpf?.includes(search) ||
      m.companies?.razao_social?.toLowerCase().includes(search) ||
      m.companies?.nome_fantasia?.toLowerCase().includes(search)
    );
    return matchesSearch;
  });

  // Member certificate stats
  const membersWithCert = members.filter((m: any) => m.certificado_digital_tipo);
  const expiredMemberCerts = members.filter((m: any) => {
    if (!m.certificado_digital_vencimento) return false;
    return differenceInDays(new Date(m.certificado_digital_vencimento), new Date()) < 0;
  });
  const expiringMemberCerts = members.filter((m: any) => {
    if (!m.certificado_digital_vencimento) return false;
    const daysUntil = differenceInDays(new Date(m.certificado_digital_vencimento), new Date());
    return daysUntil >= 0 && daysUntil <= 30;
  });

  const getCertStatus = (vencimento: string | null) => {
    if (!vencimento) return { label: "Sem certificado", variant: "outline" as const };
    const daysUntil = differenceInDays(new Date(vencimento), new Date());
    if (daysUntil < 0) return { label: "Vencido", variant: "destructive" as const };
    if (daysUntil <= 30) return { label: `Vence em ${daysUntil} dias`, variant: "default" as const };
    return { label: "Válido", variant: "secondary" as const };
  };

  const openEditCompany = (company: any) => {
    setSelectedCompany(company);
    setCompanyForm({
      certificado_digital_tipo: company.certificado_digital_tipo || "",
      certificado_digital_vencimento: company.certificado_digital_vencimento || "",
      certificado_digital_valor: company.certificado_digital_valor?.toString() || "",
    });
    setCompanyDialogOpen(true);
  };

  const openEditMember = (member: any) => {
    setSelectedMember(member);
    setMemberForm({
      certificado_digital_tipo: member.certificado_digital_tipo || "",
      certificado_digital_vencimento: member.certificado_digital_vencimento || "",
      certificado_digital_valor: member.certificado_digital_valor?.toString() || "",
      certificado_digital_tipo_anexo: member.certificado_digital_tipo_anexo || "link",
      certificado_digital_link_externo: member.certificado_digital_link_externo || "",
      certificado_digital_arquivo_path: member.certificado_digital_arquivo_path || "",
    });
    setMemberDialogOpen(true);
  };

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Acesso restrito a administradores.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Stats compactas */}
      <div className="grid grid-cols-3 gap-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card/40">
          <Building2 className="h-4 w-4 text-blue-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-none">{companiesWithCert.length}/{companies.length}</p>
            <p className="text-[11px] text-muted-foreground">c/ Certificado</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card/40">
          <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-none">{expiredCerts.length}</p>
            <p className="text-[11px] text-muted-foreground">Vencidos</p>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-border bg-card/40">
          <Calendar className="h-4 w-4 text-orange-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-none">{expiringCerts.length}</p>
            <p className="text-[11px] text-muted-foreground">A Vencer (30d)</p>
          </div>
        </div>
      </div>



      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <ReorderableTabsList groupKey="GerenciadorCertificados">
          <TabsTrigger value="empresas">Empresas</TabsTrigger>
        </ReorderableTabsList>

        {/* Empresas Tab */}
        <TabsContent value="empresas" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por razão social, nome fantasia ou CNPJ..."
                value={companySearch}
                onChange={(e) => setCompanySearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                <SelectItem value="valido">Válido</SelectItem>
                <SelectItem value="vencer">A vencer (30d)</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="sem">Sem certificado</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterTipo} onValueChange={setFilterTipo}>
              <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Tipo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                {tiposCertificado.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
                <SelectItem value="sem">Sem tipo</SelectItem>
              </SelectContent>
            </Select>
            {(filterStatus !== "todos" || filterTipo !== "todos" || companySearch) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setFilterStatus("todos"); setFilterTipo("todos"); setCompanySearch(""); }}
              >
                Limpar
              </Button>
            )}
          </div>


          <Card>
            <ScrollArea className="h-[500px]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Empresa</TableHead>
                    <TableHead>CNPJ</TableHead>
                    <TableHead>Tipo Certificado</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCompanies.map((company: any) => {
                    const status = getCertStatus(company.certificado_digital_vencimento);
                    return (
                      <TableRow key={company.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{company.razao_social}</p>
                            {company.nome_fantasia && (
                              <p className="text-xs text-muted-foreground">{company.nome_fantasia}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-sm">{company.cnpj}</TableCell>
                        <TableCell>
                          {company.certificado_digital_tipo ? (
                            <Badge variant="secondary">
                              {tiposCertificado.find(t => t.value === company.certificado_digital_tipo)?.label || company.certificado_digital_tipo}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {company.certificado_digital_valor ? (
                            new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(company.certificado_digital_valor)
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {company.certificado_digital_vencimento ? (
                            format(new Date(company.certificado_digital_vencimento), "dd/MM/yyyy", { locale: ptBR })
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={status.variant}>{status.label}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button 
                              size="sm" 
                              variant="outline" 
                              className="text-accent hover:text-accent"
                              onClick={() => triggerCertificateAction.mutate({ id: company.id, type: 'company' })}
                              disabled={triggerCertificateAction.isPending}
                              title="Acionar Certificado"
                            >
                              <Zap className="h-4 w-4" />
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openEditCompany(company)} title="Cadastrar/Editar Certificado">
                              <Edit className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filteredCompanies.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        Nenhuma empresa encontrada
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </ScrollArea>
          </Card>

          {/* Dialog for editing company certificate */}
          <Dialog open={companyDialogOpen} onOpenChange={(open) => {
            setCompanyDialogOpen(open);
            if (!open) {
              setSelectedCompany(null);
              setCompanyForm({ certificado_digital_tipo: "", certificado_digital_vencimento: "", certificado_digital_valor: "" });
            }
          }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  Certificado Digital - {selectedCompany?.razao_social}
                </DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Tipo de Certificado</Label>
                  <Select 
                    value={companyForm.certificado_digital_tipo || ""}
                    onValueChange={(v) =>
                      setCompanyForm({
                        ...companyForm,
                        certificado_digital_tipo: v === "__clear__" ? "" : v,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__clear__">Nenhum</SelectItem>
                      {tiposCertificado.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Data de Vencimento</Label>
                  <Input 
                    type="date" 
                    value={companyForm.certificado_digital_vencimento}
                    onChange={(e) => setCompanyForm({ ...companyForm, certificado_digital_vencimento: e.target.value })}
                  />
                </div>
                <div className="grid gap-2">
                  <Label>Valor do Certificado</Label>
                  <Input 
                    type="number" 
                    step="0.01"
                    placeholder="R$ 0,00"
                    value={companyForm.certificado_digital_valor}
                    onChange={(e) => setCompanyForm({ ...companyForm, certificado_digital_valor: e.target.value })}
                  />
                </div>
                {selectedCompany?.certificado_digital_ultima_verificacao && (
                  <div className="text-xs text-muted-foreground italic">
                    Último acionamento: {format(new Date(selectedCompany.certificado_digital_ultima_verificacao), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                  </div>
                )}
                {companyForm.certificado_digital_vencimento && (
                  <div className="p-3 bg-muted rounded-lg">
                    <p className="text-sm">
                      <span className="font-medium">Status: </span>
                      {getCertStatus(companyForm.certificado_digital_vencimento).label}
                    </p>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button 
                    className="flex-1"
                    onClick={() => updateCompanyCertificate.mutate({
                      companyId: selectedCompany?.id,
                      tipo: companyForm.certificado_digital_tipo || null,
                      vencimento: companyForm.certificado_digital_vencimento || null,
                      valor: companyForm.certificado_digital_valor ? parseFloat(companyForm.certificado_digital_valor) : null,
                    })}
                    disabled={updateCompanyCertificate.isPending}
                  >
                    Salvar
                  </Button>
                  {(selectedCompany?.certificado_digital_tipo || selectedCompany?.certificado_digital_vencimento || selectedCompany?.certificado_digital_valor) && (
                    <Button 
                      variant="destructive"
                      onClick={() => updateCompanyCertificate.mutate({
                        companyId: selectedCompany?.id,
                        tipo: null,
                        vencimento: null,
                        valor: null,
                      })}
                      disabled={updateCompanyCertificate.isPending}
                    >
                      Remover
                    </Button>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </TabsContent>


      </Tabs>
    </div>
  );
};

export default GerenciadorCertificados;
