import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Users,
  Search,
  Mail,
  Phone,
  MapPin,
  Building2,
  DollarSign,
  UserCheck,
  Plus,
  Pencil,
  Trash2,
  Download,
  FileSpreadsheet,
  CheckSquare,
  FileText,
  Loader2,
  X,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import CustomerImportDialog from "@/components/cliente/CustomerImportDialog";
import { CustomerIrregularitiesPanel } from "@/components/cliente/CustomerIrregularitiesPanel";
import { useCustomerIrregularities } from "@/hooks/useCustomerIrregularities";
import * as XLSX from "xlsx";
import { parseCNPJCard, isValidCNPJCardText } from "@/lib/cnpj-card-parser";
import { loadPdfJs } from "@/lib/pdf-worker";

interface ClientesTabProps {
  companyId: string;
}

interface Customer {
  id: string;
  nome: string;
  razao: string | null;
  cpf_cnpj: string | null;
  tipo_pessoa?: string | null;
  inscricao_estadual?: string | null;
  indicador_ie?: string | null;
  inscricao_municipal?: string | null;
  suframa?: string | null;
  regime_tributario?: string | null;
  codigo_ibge?: string | null;
  telefone: string | null;
  email: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_complemento: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_cep: string | null;
  data_nascimento: string | null;
  observacoes: string | null;
  coordenadas: string | null;
  vendedor_id: string | null;
  ativo: boolean;
  created_at: string;
  categoria: string | null;
  cargo: string | null;
  responsavel: string | null;
  tipo_loja: string | null;
  data_qualificacao: string | null;
  cod_prm_matriz: string | null;
  cod_prm_filial: string | null;
  asc_field: string | null;
  categorias_produto_visiveis: string[] | null;
}

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

const formatCPFCNPJ = (value: string | null) => {
  if (!value) return "-";
  const cleaned = value.replace(/\D/g, "");
  if (cleaned.length === 11) return cleaned.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (cleaned.length === 14) return cleaned.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return value;
};

const emptyForm = {
  nome: "",
  razao: "",
  cpf_cnpj: "",
  tipo_pessoa: "",
  inscricao_estadual: "",
  indicador_ie: "9",
  inscricao_municipal: "",
  suframa: "",
  regime_tributario: "",
  codigo_ibge: "",
  telefone: "",
  email: "",
  endereco_rua: "",
  endereco_numero: "",
  endereco_complemento: "",
  endereco_bairro: "",
  endereco_cidade: "",
  endereco_uf: "",
  endereco_cep: "",
  data_nascimento: "",
  observacoes: "",
  coordenadas: "",
  vendedor_id: "",
  categoria: "",
  cargo: "",
  responsavel: "",
  tipo_loja: "",
  data_qualificacao: "",
  cod_prm_matriz: "",
  cod_prm_filial: "",
  asc_field: "",
  categorias_produto_visiveis: [] as string[],
};

export default function ClientesTab({ companyId }: ClientesTabProps) {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = usePersistentFilter("ClientesTab:searchTerm", "");
  const [statusFilter, setStatusFilter] = usePersistentFilter<string>("ClientesTab:statusFilter", "todos");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkField, setBulkField] = useState("");
  const [bulkValue, setBulkValue] = useState("");
  const [formData, setFormData] = useState({ ...emptyForm });
  const [parsingPdf, setParsingPdf] = useState(false);
  const cnpjPdfRef = useRef<HTMLInputElement>(null);

  // ── CNPJ Card PDF Import ──
  const handleCnpjPdfImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (cnpjPdfRef.current) cnpjPdfRef.current.value = "";

    setParsingPdf(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfjsLib = await loadPdfJs();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        fullText += content.items.map((item: any) => item.str).join(" ") + "\n";
      }

      if (!isValidCNPJCardText(fullText)) {
        toast.error("O PDF não parece ser um Cartão CNPJ válido");
        return;
      }

      const parsed = parseCNPJCard(fullText);
      if (!parsed) {
        toast.error("Não foi possível extrair dados do Cartão CNPJ");
        return;
      }

      setFormData((prev) => ({
        ...prev,
        nome: parsed.razao_social || prev.nome,
        cpf_cnpj: parsed.cnpj?.replace(/\D/g, "") || prev.cpf_cnpj,
        telefone: parsed.telefone || prev.telefone,
        email: parsed.email || prev.email,
        endereco_rua: parsed.endereco_rua || prev.endereco_rua,
        endereco_numero: parsed.endereco_numero || prev.endereco_numero,
        endereco_complemento: parsed.endereco_complemento || prev.endereco_complemento,
        endereco_bairro: parsed.endereco_bairro || prev.endereco_bairro,
        endereco_cidade: parsed.endereco_cidade || prev.endereco_cidade,
        endereco_uf: parsed.endereco_uf || prev.endereco_uf,
        endereco_cep: parsed.endereco_cep || prev.endereco_cep,
      }));

      toast.success("Dados do Cartão CNPJ importados com sucesso!");
    } catch (err) {
      console.error("Erro ao processar PDF:", err);
      toast.error("Erro ao processar o PDF");
    } finally {
      setParsingPdf(false);
    }
  };
  const { data: customers = [], isLoading } = useQuery({
    queryKey: ["fin-pdv-customers", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pdv_customers")
        .select("*")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return data as Customer[];
    },
    enabled: !!companyId,
  });

  const { data: members } = useQuery({
    queryKey: ["company-members-sellers-fin", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, role_cliente")
        .eq("company_id", companyId)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });
  const { data: productCategories = [] } = useQuery({
    queryKey: ["product-categories-for-customers", companyId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("product_categories" as any)
        .select("id, name")
        .eq("company_id", companyId)
        .order("name") as any);
      if (error) throw error;
      return (data || []) as { id: string; name: string }[];
    },
    enabled: !!companyId,
  });

  // ── Mutations ──
  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const saveData: Record<string, any> = {
        nome: data.nome,
        razao: data.razao || null,
        cpf_cnpj: data.cpf_cnpj || null,
        tipo_pessoa: data.tipo_pessoa || null,
        inscricao_estadual: data.inscricao_estadual || null,
        indicador_ie: data.indicador_ie || (data.inscricao_estadual ? "1" : "9"),
        inscricao_municipal: data.inscricao_municipal || null,
        suframa: data.suframa || null,
        regime_tributario: data.regime_tributario || null,
        codigo_ibge: data.codigo_ibge || null,
        telefone: data.telefone || null,
        email: data.email || null,
        endereco_rua: data.endereco_rua || null,
        endereco_numero: data.endereco_numero || null,
        endereco_complemento: data.endereco_complemento || null,
        endereco_bairro: data.endereco_bairro || null,
        endereco_cidade: data.endereco_cidade || null,
        endereco_uf: data.endereco_uf || null,
        endereco_cep: data.endereco_cep || null,
        data_nascimento: data.data_nascimento || null,
        observacoes: data.observacoes || null,
        coordenadas: data.coordenadas || null,
        vendedor_id: data.vendedor_id || null,
        categoria: data.categoria || null,
        cargo: data.cargo || null,
        responsavel: data.responsavel || null,
        tipo_loja: data.tipo_loja || null,
        data_qualificacao: data.data_qualificacao || null,
        cod_prm_matriz: data.cod_prm_matriz || null,
        cod_prm_filial: data.cod_prm_filial || null,
        asc_field: data.asc_field || null,
        categorias_produto_visiveis: data.categorias_produto_visiveis?.length ? data.categorias_produto_visiveis : null,
      };
      if (editingCustomer) {
        const { error } = await (supabase.from("pdv_customers").update(saveData as any).eq("id", editingCustomer.id) as any);
        if (error) throw error;
      } else {
        const { error } = await (supabase.from("pdv_customers").insert({ ...saveData, company_id: companyId } as any) as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fin-pdv-customers"] });
      toast.success(editingCustomer ? "Cliente atualizado!" : "Cliente cadastrado!");
      resetForm();
    },
    onError: () => toast.error("Erro ao salvar cliente"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("pdv_customers").update({ ativo: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fin-pdv-customers"] });
      toast.success("Cliente removido");
    },
    onError: () => toast.error("Erro ao remover cliente"),
  });

  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ field, value, ids }: { field: string; value: string; ids: string[] }) => {
      const { error } = await supabase.from("pdv_customers").update({ [field]: value || null } as any).in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fin-pdv-customers"] });
      toast.success("Clientes atualizados!");
      setSelectedIds(new Set());
      setBulkField("");
      setBulkValue("");
    },
    onError: () => toast.error("Erro ao atualizar clientes"),
  });

  // ── Helpers ──
  const resetForm = () => {
    setFormData({ ...emptyForm });
    setEditingCustomer(null);
    setDialogOpen(false);
  };

  const handleEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormData({
      nome: customer.nome,
      razao: customer.razao || "",
      cpf_cnpj: customer.cpf_cnpj || "",
      tipo_pessoa:
        customer.tipo_pessoa ||
        ((customer.cpf_cnpj || "").replace(/\D/g, "").length === 14 ? "juridica" : "fisica"),
      inscricao_estadual: customer.inscricao_estadual || "",
      indicador_ie: customer.indicador_ie || (customer.inscricao_estadual ? "1" : "9"),
      inscricao_municipal: customer.inscricao_municipal || "",
      suframa: customer.suframa || "",
      regime_tributario: customer.regime_tributario || "",
      codigo_ibge: customer.codigo_ibge || "",
      telefone: customer.telefone || "",
      email: customer.email || "",
      endereco_rua: customer.endereco_rua || "",
      endereco_numero: customer.endereco_numero || "",
      endereco_complemento: customer.endereco_complemento || "",
      endereco_bairro: customer.endereco_bairro || "",
      endereco_cidade: customer.endereco_cidade || "",
      endereco_uf: customer.endereco_uf || "",
      endereco_cep: customer.endereco_cep || "",
      data_nascimento: customer.data_nascimento || "",
      observacoes: customer.observacoes || "",
      coordenadas: customer.coordenadas || "",
      vendedor_id: customer.vendedor_id || "",
      categoria: customer.categoria || "",
      cargo: customer.cargo || "",
      responsavel: customer.responsavel || "",
      tipo_loja: customer.tipo_loja || "",
      data_qualificacao: customer.data_qualificacao || "",
      cod_prm_matriz: customer.cod_prm_matriz || "",
      cod_prm_filial: customer.cod_prm_filial || "",
      asc_field: customer.asc_field || "",
      categorias_produto_visiveis: customer.categorias_produto_visiveis || [],
    });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nome.trim()) {
      toast.error("Nome é obrigatório");
      return;
    }
    saveMutation.mutate(formData);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredCustomers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCustomers.map((c) => c.id)));
    }
  };

  const handleExport = () => {
    const activeCustomers = customers.filter((c) => c.ativo);
    if (!activeCustomers.length) {
      toast.error("Nenhum cliente para exportar");
      return;
    }
    const ws = XLSX.utils.json_to_sheet(
      activeCustomers.map((c) => ({
        Nome: c.nome,
        "CPF/CNPJ": c.cpf_cnpj || "",
        Telefone: c.telefone || "",
        Email: c.email || "",
        "Data Nascimento": c.data_nascimento || "",
        CEP: c.endereco_cep || "",
        Rua: c.endereco_rua || "",
        Número: c.endereco_numero || "",
        Complemento: c.endereco_complemento || "",
        Bairro: c.endereco_bairro || "",
        Cidade: c.endereco_cidade || "",
        UF: c.endereco_uf || "",
        Observações: c.observacoes || "",
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Clientes");
    XLSX.writeFile(wb, "clientes.xlsx");
    toast.success("Planilha exportada!");
  };

  // ── Filters ── busca em qualquer informação do cliente (nome, documento, contato, endereço, observações...)
  const filteredCustomers = customers.filter((c) => {
    const normalize = (value?: string | null) =>
      (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const onlyDigits = (value?: string | null) => (value ?? "").replace(/\D/g, "");
    const tokens = normalize(searchTerm).split(" ").filter(Boolean);
    const any = c as any;
    const haystack = normalize([
      c.nome,
      c.razao,
      c.cpf_cnpj,
      c.email,
      c.telefone,
      any.endereco_cidade,
      any.endereco_uf,
      any.endereco_bairro,
      any.endereco_rua,
      any.endereco_cep,
      any.observacoes,
      any.inscricao_estadual,
      any.inscricao_municipal,
      c.ativo ? "ativo" : "inativo",
    ].filter(Boolean).join(" "));
    const digitsHaystack = [onlyDigits(c.cpf_cnpj), onlyDigits(c.telefone), onlyDigits(any.endereco_cep)].join(" ");

    const matchesSearch = tokens.every((t) => {
      if (haystack.includes(t)) return true;
      const d = onlyDigits(t);
      return d.length >= 2 && /^[\d.\-/()+]+$/.test(t) && digitsHaystack.includes(d);
    });

    const matchesStatus =
      statusFilter === "todos" ||
      (statusFilter === "ativos" && c.ativo) ||
      (statusFilter === "inativos" && !c.ativo);

    return matchesSearch && matchesStatus;
  });

  const allFilteredSelected =
    filteredCustomers.length > 0 && filteredCustomers.every((c) => selectedIds.has(c.id));

  // ── Avisos de irregularidades (números inválidos, placas sem cliente etc.) ──
  const { irregularities, isLoading: loadingIrregularities } = useCustomerIrregularities(companyId, customers);
  const irregularCustomerIds = new Set(
    irregularities.map((i) => i.customerId).filter((id): id is string => !!id),
  );
  const handleOpenCustomerById = (customerId: string) => {
    const customer = customers.find((c) => c.id === customerId);
    if (customer) handleEdit(customer);
  };

  // ── Stats ──
  const totalClientes = customers.length;
  const clientesAtivos = customers.filter((c) => c.ativo).length;

  const bulkFieldOptions = [
    { value: "telefone", label: "Telefone" },
    { value: "email", label: "E-mail" },
    { value: "endereco_cidade", label: "Cidade" },
    { value: "endereco_uf", label: "UF" },
    { value: "endereco_bairro", label: "Bairro" },
    { value: "observacoes", label: "Observações" },
    { value: "vendedor_id", label: "Vendedor" },
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">Carregando clientes...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total de Clientes</CardTitle>
            <div className="p-2 bg-primary/20 rounded-full">
              <Users className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalClientes}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ativos</CardTitle>
            <div className="p-2 bg-green-500/20 rounded-full">
              <UserCheck className="h-4 w-4 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{clientesAtivos}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Inativos</CardTitle>
            <div className="p-2 bg-muted rounded-full">
              <Users className="h-4 w-4 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-muted-foreground">{totalClientes - clientesAtivos}</div>
          </CardContent>
        </Card>
      </div>

      {/* Avisos de irregularidades no cadastro */}
      <CustomerIrregularitiesPanel
        irregularities={irregularities}
        isLoading={loadingIrregularities}
        onOpenCustomer={handleOpenCustomerById}
      />

      {/* Toolbar */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" /> Clientes
            </CardTitle>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full md:w-auto">
              <div className="relative w-full sm:w-[320px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nome, CPF/CNPJ, telefone, e-mail, cidade..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-9 w-full"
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
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[130px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="ativos">Ativos</SelectItem>
                  <SelectItem value="inativos">Inativos</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={handleExport}>
                <Download className="h-4 w-4 mr-2" /> Exportar
              </Button>
              <Button variant="outline" onClick={() => setImportDialogOpen(true)}>
                <FileSpreadsheet className="h-4 w-4 mr-2" /> Importar
              </Button>
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button onClick={() => { resetForm(); setDialogOpen(true); }}>
                    <Plus className="h-4 w-4 mr-2" /> Novo Cliente
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>{editingCustomer ? "Editar Cliente" : "Novo Cliente"}</DialogTitle>
                  </DialogHeader>

                  {/* CNPJ Card PDF Import */}
                  {!editingCustomer && (
                    <div className="flex items-center gap-2 p-3 rounded-lg border border-dashed border-border bg-muted/30">
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="text-sm text-muted-foreground">Importar dados do Cartão CNPJ (PDF):</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={parsingPdf}
                        onClick={() => cnpjPdfRef.current?.click()}
                      >
                        {parsingPdf ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                            Processando...
                          </>
                        ) : (
                          <>
                            <FileText className="h-4 w-4 mr-1" />
                            Selecionar PDF
                          </>
                        )}
                      </Button>
                      <input
                        ref={cnpjPdfRef}
                        type="file"
                        accept=".pdf"
                        onChange={handleCnpjPdfImport}
                        className="hidden"
                      />
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <Label>Nome / Nome Fantasia *</Label>
                        <Input value={formData.nome} onChange={(e) => setFormData({ ...formData, nome: e.target.value })} required />
                      </div>
                      <div className="md:col-span-2">
                        <Label>Razão Social</Label>
                        <Input value={formData.razao} onChange={(e) => setFormData({ ...formData, razao: e.target.value })} />
                      </div>
                      <div>
                        <Label>CPF/CNPJ</Label>
                        <Input value={formData.cpf_cnpj} onChange={(e) => setFormData({ ...formData, cpf_cnpj: e.target.value })} />
                      </div>
                      <div>
                        <Label>Telefone</Label>
                        <Input value={formData.telefone} onChange={(e) => setFormData({ ...formData, telefone: e.target.value })} />
                      </div>
                      <div>
                        <Label>E-mail</Label>
                        <Input type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} />
                      </div>
                      <div>
                        <Label>Data Nascimento</Label>
                        <Input type="date" value={formData.data_nascimento} onChange={(e) => setFormData({ ...formData, data_nascimento: e.target.value })} />
                      </div>
                    </div>

                    {/* Dados Fiscais / Cadastrais */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-3">Dados Fiscais / Cadastrais</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <Label>Tipo de Pessoa</Label>
                          <Select
                            value={formData.tipo_pessoa || "fisica"}
                            onValueChange={(v) => setFormData({ ...formData, tipo_pessoa: v })}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="fisica">Pessoa Física</SelectItem>
                              <SelectItem value="juridica">Pessoa Jurídica</SelectItem>
                              <SelectItem value="estrangeiro">Estrangeiro</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Indicador de IE</Label>
                          <Select
                            value={formData.indicador_ie || "9"}
                            onValueChange={(v) => setFormData({ ...formData, indicador_ie: v })}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="1">1 - Contribuinte ICMS</SelectItem>
                              <SelectItem value="2">2 - Isento de IE</SelectItem>
                              <SelectItem value="9">9 - Não contribuinte</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Inscrição Estadual</Label>
                          <Input value={formData.inscricao_estadual} onChange={(e) => setFormData({ ...formData, inscricao_estadual: e.target.value })} />
                        </div>
                        <div>
                          <Label>Inscrição Municipal</Label>
                          <Input value={formData.inscricao_municipal} onChange={(e) => setFormData({ ...formData, inscricao_municipal: e.target.value })} />
                        </div>
                        <div>
                          <Label>SUFRAMA</Label>
                          <Input value={formData.suframa} onChange={(e) => setFormData({ ...formData, suframa: e.target.value })} />
                        </div>
                        <div>
                          <Label>Regime Tributário</Label>
                          <Select
                            value={formData.regime_tributario || "nenhum"}
                            onValueChange={(v) => setFormData({ ...formData, regime_tributario: v === "nenhum" ? "" : v })}
                          >
                            <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="nenhum">Não informado</SelectItem>
                              <SelectItem value="simples_nacional">Simples Nacional</SelectItem>
                              <SelectItem value="lucro_presumido">Lucro Presumido</SelectItem>
                              <SelectItem value="lucro_real">Lucro Real</SelectItem>
                              <SelectItem value="mei">MEI</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Código IBGE do município</Label>
                          <Input value={formData.codigo_ibge} onChange={(e) => setFormData({ ...formData, codigo_ibge: e.target.value })} placeholder="Ex: 3550308" />
                        </div>
                      </div>
                    </div>



                    {/* Informações Comerciais */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-3">Informações Comerciais</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <Label>Categoria</Label>
                          <Input value={formData.categoria} onChange={(e) => setFormData({ ...formData, categoria: e.target.value })} placeholder="Ex: Varejo, Atacado..." />
                        </div>
                        <div>
                          <Label>Tipo de Loja</Label>
                          <Input value={formData.tipo_loja} onChange={(e) => setFormData({ ...formData, tipo_loja: e.target.value })} placeholder="Ex: Física, Online..." />
                        </div>
                        <div>
                          <Label>Cargo / Contato</Label>
                          <Input value={formData.cargo} onChange={(e) => setFormData({ ...formData, cargo: e.target.value })} />
                        </div>
                        <div>
                          <Label>Responsável</Label>
                          <Input value={formData.responsavel} onChange={(e) => setFormData({ ...formData, responsavel: e.target.value })} />
                        </div>
                        <div>
                          <Label>Data de Qualificação</Label>
                          <Input type="date" value={formData.data_qualificacao} onChange={(e) => setFormData({ ...formData, data_qualificacao: e.target.value })} />
                        </div>
                      </div>
                    </div>

                    {/* Códigos e Referências */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-3">Códigos e Referências</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <Label>Cód. PRM Matriz</Label>
                          <Input value={formData.cod_prm_matriz} onChange={(e) => setFormData({ ...formData, cod_prm_matriz: e.target.value })} />
                        </div>
                        <div>
                          <Label>Cód. PRM Filial</Label>
                          <Input value={formData.cod_prm_filial} onChange={(e) => setFormData({ ...formData, cod_prm_filial: e.target.value })} />
                        </div>
                        <div>
                          <Label>ASC Field</Label>
                          <Input value={formData.asc_field} onChange={(e) => setFormData({ ...formData, asc_field: e.target.value })} />
                        </div>
                      </div>
                    </div>

                    {/* Endereço */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-3">Endereço</h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <Label>CEP</Label>
                          <Input value={formData.endereco_cep} onChange={(e) => setFormData({ ...formData, endereco_cep: e.target.value })} />
                        </div>
                        <div className="md:col-span-2">
                          <Label>Rua</Label>
                          <Input value={formData.endereco_rua} onChange={(e) => setFormData({ ...formData, endereco_rua: e.target.value })} />
                        </div>
                        <div>
                          <Label>Número</Label>
                          <Input value={formData.endereco_numero} onChange={(e) => setFormData({ ...formData, endereco_numero: e.target.value })} />
                        </div>
                        <div>
                          <Label>Complemento</Label>
                          <Input value={formData.endereco_complemento} onChange={(e) => setFormData({ ...formData, endereco_complemento: e.target.value })} />
                        </div>
                        <div>
                          <Label>Bairro</Label>
                          <Input value={formData.endereco_bairro} onChange={(e) => setFormData({ ...formData, endereco_bairro: e.target.value })} />
                        </div>
                        <div>
                          <Label>Cidade</Label>
                          <Input value={formData.endereco_cidade} onChange={(e) => setFormData({ ...formData, endereco_cidade: e.target.value })} />
                        </div>
                        <div>
                          <Label>UF</Label>
                          <Input value={formData.endereco_uf} onChange={(e) => setFormData({ ...formData, endereco_uf: e.target.value })} maxLength={2} />
                        </div>
                        <div>
                          <Label>Coordenadas</Label>
                          <Input value={formData.coordenadas} onChange={(e) => setFormData({ ...formData, coordenadas: e.target.value })} placeholder="Lat, Long" />
                        </div>
                      </div>
                    </div>

                    {/* Vendedor */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-3">Vendedor</h4>
                      <Select value={formData.vendedor_id || "none"} onValueChange={(v) => setFormData({ ...formData, vendedor_id: v === "none" ? "" : v })}>
                        <SelectTrigger>
                          <SelectValue placeholder="Nenhum" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Nenhum</SelectItem>
                          {members?.map((m) => (
                            <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Categorias de Produtos Visíveis */}
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-2">Categorias de Produtos Visíveis no Site</h4>
                      <p className="text-sm text-muted-foreground mb-3">
                        Selecione quais categorias de produtos este cliente pode visualizar na loja. Se nenhuma for selecionada, o cliente verá todas.
                      </p>
                      {productCategories.length > 0 ? (
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                          {productCategories.map((cat) => (
                            <label key={cat.id} className="flex items-center gap-2 p-2 rounded-lg border border-border hover:bg-muted/50 cursor-pointer transition-colors">
                              <Checkbox
                                checked={formData.categorias_produto_visiveis?.includes(cat.id) || false}
                                onCheckedChange={(checked) => {
                                  const current = formData.categorias_produto_visiveis || [];
                                  const updated = checked
                                    ? [...current, cat.id]
                                    : current.filter((id) => id !== cat.id);
                                  setFormData({ ...formData, categorias_produto_visiveis: updated });
                                }}
                              />
                              <span className="text-sm">{cat.name}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground italic bg-muted/50 rounded-lg p-3">
                          Nenhuma categoria de produto cadastrada. Cadastre categorias em PDV → Produtos → Categorias para poder restringir a visualização por cliente.
                        </p>
                      )}
                    </div>

                    <div>
                      <Label>Observações</Label>
                      <Textarea value={formData.observacoes} onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })} rows={3} />
                    </div>

                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
                      <Button type="submit" disabled={saveMutation.isPending}>
                        {saveMutation.isPending ? "Salvando..." : "Salvar"}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>

        {/* Bulk Edit Bar */}
        {selectedIds.size > 0 && (
          <div className="px-6 pb-3">
            <Card className="border-2 border-primary/50">
              <CardContent className="p-3 flex flex-wrap items-center gap-3">
                <Badge variant="secondary" className="text-sm">{selectedIds.size} selecionados</Badge>
                <Select value={bulkField} onValueChange={(v) => { setBulkField(v); setBulkValue(""); }}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Selecionar campo" />
                  </SelectTrigger>
                  <SelectContent>
                    {bulkFieldOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {bulkField === "vendedor_id" ? (
                  <Select value={bulkValue || "none"} onValueChange={(v) => setBulkValue(v === "none" ? "" : v)}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Vendedor" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Nenhum</SelectItem>
                      {members?.map((m) => (
                        <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    placeholder="Novo valor"
                    value={bulkValue}
                    onChange={(e) => setBulkValue(e.target.value)}
                    className="w-[200px]"
                  />
                )}
                <Button
                  size="sm"
                  disabled={!bulkField || bulkUpdateMutation.isPending}
                  onClick={() => bulkUpdateMutation.mutate({ field: bulkField, value: bulkValue, ids: Array.from(selectedIds) })}
                >
                  <CheckSquare className="h-4 w-4 mr-1" /> Aplicar
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button size="sm" variant="destructive">
                      <Trash2 className="h-4 w-4 mr-1" /> Desativar ({selectedIds.size})
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Desativar {selectedIds.size} clientes?</AlertDialogTitle>
                      <AlertDialogDescription>Os clientes selecionados serão desativados.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={async () => {
                          const ids = Array.from(selectedIds);
                          const { error } = await supabase.from("pdv_customers").update({ ativo: false }).in("id", ids);
                          if (error) {
                            toast.error("Erro ao desativar clientes");
                          } else {
                            queryClient.invalidateQueries({ queryKey: ["fin-pdv-customers"] });
                            toast.success(`${ids.length} clientes desativados`);
                            setSelectedIds(new Set());
                          }
                        }}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Confirmar
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button size="sm" variant="outline" onClick={() => setSelectedIds(new Set())}>
                  Cancelar
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        <CardContent>
          {filteredCustomers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground">
                {customers.length === 0
                  ? "Nenhum cliente cadastrado. Clique em 'Novo Cliente' para começar."
                  : "Nenhum cliente encontrado com os filtros aplicados."}
              </p>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40px]">
                      <Checkbox checked={allFilteredSelected} onCheckedChange={toggleSelectAll} />
                    </TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>CPF/CNPJ</TableHead>
                    <TableHead>Contato</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>Vendedor</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="w-[100px]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCustomers.map((customer) => (
                    <TableRow key={customer.id} className={selectedIds.has(customer.id) ? "bg-primary/5" : undefined}>
                      <TableCell>
                        <Checkbox checked={selectedIds.has(customer.id)} onCheckedChange={() => toggleSelect(customer.id)} />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 bg-muted rounded-full">
                            <Building2 className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div>
                            <p className="font-medium flex items-center gap-1.5">
                              {customer.nome}
                              {irregularCustomerIds.has(customer.id) && (
                                <span title="Este cliente possui avisos de irregularidade no cadastro">
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                                </span>
                              )}
                            </p>
                            {customer.observacoes && (
                              <p className="text-xs text-muted-foreground truncate max-w-[200px]">{customer.observacoes}</p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{formatCPFCNPJ(customer.cpf_cnpj)}</TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          {customer.telefone && (
                            <span className="flex items-center gap-1 text-sm">
                              <Phone className="h-3 w-3 text-muted-foreground" /> {customer.telefone}
                            </span>
                          )}
                          {customer.email && (
                            <span className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Mail className="h-3 w-3" /> {customer.email}
                            </span>
                          )}
                          {!customer.telefone && !customer.email && <span className="text-muted-foreground">-</span>}
                        </div>
                      </TableCell>
                      <TableCell>
                        {customer.endereco_cidade && customer.endereco_uf
                          ? `${customer.endereco_cidade}/${customer.endereco_uf}`
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {customer.vendedor_id ? members?.find((m) => m.id === customer.vendedor_id)?.nome || "-" : "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant={customer.ativo ? "default" : "secondary"}>
                          {customer.ativo ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon" onClick={() => handleEdit(customer)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remover cliente?</AlertDialogTitle>
                                <AlertDialogDescription>O cliente será desativado.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteMutation.mutate(customer.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Confirmar
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {filteredCustomers.length > 0 && (
            <div className="flex items-center justify-between mt-4 text-sm text-muted-foreground">
              <span>Exibindo {filteredCustomers.length} de {customers.length} cliente(s)</span>
              <span>
                Ativos: {filteredCustomers.filter((c) => c.ativo).length} | Inativos: {filteredCustomers.filter((c) => !c.ativo).length}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Import Dialog - reuse the same component from PDV */}
      <CustomerImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        companyId={companyId}
        isDark={false}
        theme={{
          cardClass: "",
          textPrimary: "",
          textSecondary: "text-muted-foreground",
          inputBg: "",
          border: "",
          accent: "text-primary",
          accentBg: "bg-primary",
          tableRowHover: "",
        }}
      />
    </div>
  );
}
