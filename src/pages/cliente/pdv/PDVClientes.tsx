import { isValidBrPhone, formatBrPhone, PHONE_ERROR } from "@/lib/phone-validation";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useModuleWriteAccess } from "@/hooks/useModuleWriteAccess";
import { useLanguage } from "@/contexts/LanguageContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Search, User, Phone, Mail, MapPin, FileSpreadsheet, Download, CheckSquare, Tags, MoreVertical } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import CustomerImportDialog from "@/components/cliente/CustomerImportDialog";
import { generateCustomerImportTemplate } from "@/lib/customer-import-template";
import { getAllTrustLevels, getTrustLevelDisplay, extractTrustConfig } from "@/lib/trust-levels";
import * as XLSX from "xlsx";
import { TomadorFormDialog } from "@/components/cliente/TomadorFormDialog";

interface Customer {
  id: string;
  nome: string;
  cpf_cnpj: string | null;
  inscricao_estadual?: string | null;
  indicador_ie?: string | null;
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
  nivel_confianca: string | null;
  status_financeiro: string | null;
  plano_servico?: string | null;
  dia_vencimento?: number | null;
  usuario_acesso?: string | null;
  senha_acesso?: string | null;
  mac_dispositivo?: string | null;
  ativo: boolean;
  created_at: string;
}

const STATUS_FINANCEIRO_OPTIONS = [
  { value: "em_dia", label: "Em dia", color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" },
  { value: "pendente", label: "Pendente", color: "bg-amber-500/10 text-amber-500 border-amber-500/30" },
  { value: "parcelamento", label: "Em parcelamento", color: "bg-blue-500/10 text-blue-500 border-blue-500/30" },
  { value: "suspenso", label: "Suspenso", color: "bg-purple-500/10 text-purple-500 border-purple-500/30" },
  { value: "cancelado", label: "Cancelado", color: "bg-rose-500/10 text-rose-500 border-rose-500/30" },
];

const PDVClientes = () => {
  const { selectedCompany } = useClient();
  const { user, roles } = useAuth();
  const { canWrite } = useModuleWriteAccess();
  const isAdmin = roles.includes("cliente_admin") || roles.includes("cliente_gerente");
  const canManageClients = canWrite("pdv_clientes") || canWrite("pdv") || canWrite("clientes");
  const { isDark, theme } = useClientThemeClasses();
  const trustConfig = extractTrustConfig(selectedCompany?.configuracoes);
  const trustLevels = getAllTrustLevels(trustConfig);
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = usePersistentFilter("PDVClientes:searchTerm", "");
  const [onlyInvalidPhones, setOnlyInvalidPhones] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkField, setBulkField] = useState("");
  const [bulkValue, setBulkValue] = useState("");
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [tomadorDialogOpen, setTomadorDialogOpen] = useState(false);
  const [editingTomador, setEditingTomador] = useState<any | null>(null);
  const [editingPdvCustomerId, setEditingPdvCustomerId] = useState<string | null>(null);
  const [activeCustomerTab, setActiveCustomerTab] = useState<string>("dados");
  const [formData, setFormData] = useState({
    nome: "",
    razao: "",
    cpf_cnpj: "",
    tipo_pessoa: "fisica",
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
    nivel_confianca: "",
    status_financeiro: "em_dia",
    disparo_habilitado: true,
    tags_disparo: "",
    plano_servico: "",
    dia_vencimento: "",
    usuario_acesso: "",
    senha_acesso: "",
    mac_dispositivo: "",
  });

  // Get current user's member ID for filtering
  const { data: currentMemberId } = useQuery({
    queryKey: ["current-member-id", selectedCompany?.id, user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("company_members")
        .select("id")
        .eq("company_id", selectedCompany!.id)
        .eq("user_id", user!.id)
        .eq("status", "ativo")
        .maybeSingle();
      return data?.id || null;
    },
    enabled: !!selectedCompany?.id && !!user?.id && !isAdmin,
  });

  const { data: customers, isLoading } = useQuery({
    queryKey: ["pdv-customers-unified", selectedCompany?.id, isAdmin, currentMemberId],
    queryFn: async () => {
      let query = supabase
        .from("pdv_customers")
        .select("*")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true)
        .order("nome");

      // Non-admin sellers only see their own customers, unless they have broad access
      const hasFullAccess = isAdmin || canWrite("clientes") || canWrite("pdv_clientes");

      if (!hasFullAccess && currentMemberId) {
        query = query.eq("vendedor_id", currentMemberId);
      }

      const [{ data: pdvData, error: pdvErr }, { data: tomData, error: tomErr }] = await Promise.all([
        query,
        supabase
          .from("tomadores")
          .select("*")
          .eq("company_id", selectedCompany!.id)
          .eq("ativo", true)
          .order("nome"),
      ]);
      if (pdvErr) throw pdvErr;
      if (tomErr) throw tomErr;

      const mappedTomadores: Customer[] = ((tomData as any[]) || []).map((t) => ({
        id: `tomador_${t.id}`,
        nome: t.nome,
        cpf_cnpj: t.cpf_cnpj ?? null,
        inscricao_estadual: t.inscricao_estadual ?? null,
        indicador_ie: t.indicador_ie ?? null,
        telefone: t.telefone ?? null,
        email: t.email ?? null,
        endereco_rua: t.endereco_rua ?? t.endereco ?? null,
        endereco_numero: t.endereco_numero ?? null,
        endereco_complemento: t.endereco_complemento ?? null,
        endereco_bairro: t.endereco_bairro ?? null,
        endereco_cidade: t.endereco_cidade ?? null,
        endereco_uf: t.endereco_uf ?? null,
        endereco_cep: t.endereco_cep ?? null,
        data_nascimento: null,
        observacoes: t.observacoes ?? t.descricao_servico_padrao ?? null,
        coordenadas: null,
        vendedor_id: null,
        nivel_confianca: null,
        status_financeiro: null,
        ativo: t.ativo ?? true,
        created_at: t.created_at,
        _source: "tomador",
        _originalId: t.id,
        _tomadorId: t.id,
      } as any));

      // Unifica PDV + tomadores por CPF/CNPJ (ou nome, quando não há documento)
      // para que o mesmo cliente não apareça duas vezes na lista.
      const dedupeKey = (c: any) => {
        const doc = String(c.cpf_cnpj || "").replace(/\D/g, "");
        return doc ? `doc:${doc}` : `nome:${String(c.nome || "").trim().toLowerCase()}`;
      };

      const unified: any[] = [];
      const indexByKey = new Map<string, number>();

      for (const c of (pdvData as any[]) || []) {
        const row = { ...c, _source: "pdv", _pdvId: c.id, _tomadorId: null as string | null };
        const key = dedupeKey(row);
        const existing = indexByKey.get(key);
        if (existing === undefined) {
          indexByKey.set(key, unified.length);
          unified.push(row);
        } else {
          // Duplicado dentro do próprio PDV: mantém o primeiro e completa campos vazios
          const target = unified[existing];
          for (const [k, v] of Object.entries(row)) {
            if ((target[k] === null || target[k] === undefined || target[k] === "") && v !== null && v !== undefined && v !== "") {
              target[k] = v;
            }
          }
        }
      }

      for (const tRow of mappedTomadores as any[]) {
        const key = dedupeKey(tRow);
        const existing = indexByKey.get(key);
        if (existing === undefined) {
          indexByKey.set(key, unified.length);
          unified.push({ ...tRow, _pdvId: null });
        } else {
          const target = unified[existing];
          target._tomadorId = tRow._tomadorId;
          for (const [k, v] of Object.entries(tRow)) {
            if (k.startsWith("_") || k === "id") continue;
            if ((target[k] === null || target[k] === undefined || target[k] === "") && v !== null && v !== undefined && v !== "") {
              target[k] = v;
            }
          }
        }
      }

      return unified.sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""))) as Customer[];
    },
    enabled: !!selectedCompany?.id && (isAdmin || !!currentMemberId || canWrite("clientes") || canWrite("pdv_clientes")),
  });


  // Fetch company members (vendedores)
  const { data: members } = useQuery({
    queryKey: ["company-members-sellers", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, role_cliente")
        .eq("company_id", selectedCompany!.id)
        .eq("status", "ativo")
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch registered services for plano_servico
  const { data: registeredServices = [] } = useQuery({
    queryKey: ["registered-services-customers", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select("id, nome, valor_venda")
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true)
        .order("nome");
      if (error) return [];
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  // Fetch product categories
  const { data: productCategories = [] } = useQuery({
    queryKey: ["product-categories-for-customers", selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("product_categories" as any)
        .select("id, name")
        .eq("company_id", selectedCompany!.id)
        .order("name") as any);
      if (error) throw error;
      return (data || []) as { id: string; name: string }[];
    },
    enabled: !!selectedCompany?.id,
  });

  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const saveData: Record<string, any> = {};
      for (const [key, value] of Object.entries(data)) {
        saveData[key] = value === "" ? null : value;
      }
      const ieDigits = String(data.inscricao_estadual || "").replace(/\D/g, "");
      if (ieDigits) {
        saveData.inscricao_estadual = ieDigits;
        saveData.indicador_ie = "1";
      }
      if (saveData.dia_vencimento) {
        saveData.dia_vencimento = parseInt(String(saveData.dia_vencimento), 10) || null;
      }
      
      if (editingCustomer) {
        const { error } = await supabase
          .from("pdv_customers")
          .update(saveData as any)
          .eq("id", editingCustomer.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("pdv_customers")
          .insert({ ...saveData, company_id: selectedCompany!.id } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
      toast.success(editingCustomer ? t.customerUpdated : t.customerSaved);
      resetForm();
    },
    onError: () => {
      toast.error("Erro ao salvar cliente");
    },
  });

  // Separa os ids de acordo com a tabela de origem (PDV x tomadores)
  const splitIdsBySource = (rows: any[]) => {
    const pdvIds: string[] = [];
    const tomadorIds: string[] = [];
    for (const row of rows) {
      if (!row) continue;
      if (row._pdvId) pdvIds.push(row._pdvId);
      else if (row._source !== "tomador" && row.id && !String(row.id).startsWith("tomador_")) pdvIds.push(row.id);
      if (row._tomadorId) tomadorIds.push(row._tomadorId);
    }
    return { pdvIds, tomadorIds };
  };

  const deactivateRows = async (rows: any[]) => {
    const { pdvIds, tomadorIds } = splitIdsBySource(rows);
    if (pdvIds.length) {
      const { error } = await supabase.from("pdv_customers").update({ ativo: false }).in("id", pdvIds);
      if (error) throw error;
    }
    if (tomadorIds.length) {
      const { error } = await supabase.from("tomadores").update({ ativo: false } as any).in("id", tomadorIds);
      if (error) throw error;
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (customer: any) => {
      await deactivateRows([customer]);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
      toast.success(t.customerRemoved);
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao remover cliente");
    },
  });

  const bulkUpdateMutation = useMutation({
    mutationFn: async ({ field, value, rows }: { field: string; value: string; rows: any[] }) => {
      const { pdvIds } = splitIdsBySource(rows);
      if (!pdvIds.length) return;
      const { error } = await supabase
        .from("pdv_customers")
        .update({ [field]: value || null } as any)
        .in("id", pdvIds);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
      toast.success(t.customerUpdated);
      setSelectedIds(new Set());
      setBulkDialogOpen(false);
      setBulkField("");
      setBulkValue("");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao atualizar clientes");
    },
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!filteredCustomers) return;
    if (selectedIds.size === filteredCustomers.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredCustomers.map((c) => c.id)));
    }
  };

  const bulkFieldOptions = [
    { value: "telefone", label: t.phone },
    { value: "email", label: t.email },
    { value: "endereco_cidade", label: t.city },
    { value: "endereco_uf", label: t.state },
    { value: "endereco_bairro", label: t.neighborhood },
    { value: "observacoes", label: t.notes },
    { value: "vendedor_id", label: t.sellers },
    { value: "status_financeiro", label: "Status Financeiro" },
  ];

  const resetForm = () => {
    setFormData({
      ...({} as any),
      nome: "",
      razao: "",
      cpf_cnpj: "",
      tipo_pessoa: "fisica",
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
      nivel_confianca: "",
      status_financeiro: "em_dia",
      // categorias_produto_visiveis removed as requested
    });
    setEditingCustomer(null);
    setDialogOpen(false);
  };

  const handleEdit = async (customer: Customer) => {
    // Route ALL edits through the full Tomador form so every fiscal field is available.
    let tomador: any = null;
    const tomadorId = (customer as any)._tomadorId || (((customer as any)._source === "tomador") ? (customer as any)._originalId : null);

    if (tomadorId) {
      const { data } = await supabase
        .from("tomadores")
        .select("*")
        .eq("id", tomadorId)
        .maybeSingle();
      tomador = data;
    } else if (customer.cpf_cnpj && selectedCompany?.id) {
      // Try to find an existing tomador with the same CPF/CNPJ for this company
      const { data } = await supabase
        .from("tomadores")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .eq("cpf_cnpj", customer.cpf_cnpj)
        .maybeSingle();
      tomador = data;
    }

    // If no tomador exists yet, prefill from the PDV customer so the form opens complete.
    if (!tomador) {
      tomador = {
        nome: customer.nome,
        cpf_cnpj: customer.cpf_cnpj || "",
        tipo_pessoa: (customer as any).tipo_pessoa || undefined,
        inscricao_estadual: customer.inscricao_estadual || "",
        inscricao_municipal: (customer as any).inscricao_municipal || "",
        email: customer.email || "",
        telefone: customer.telefone || "",
        endereco_rua: customer.endereco_rua || "",
        endereco_numero: customer.endereco_numero || "",
        endereco_complemento: customer.endereco_complemento || "",
        endereco_bairro: customer.endereco_bairro || "",
        endereco_cidade: customer.endereco_cidade || "",
        endereco_uf: customer.endereco_uf || "",
        endereco_cep: customer.endereco_cep || "",
        observacoes: customer.observacoes || "",
      };
    }

    setEditingTomador(tomador);
    setEditingPdvCustomerId((customer as any)._pdvId || (((customer as any)._source === "tomador" || String(customer.id).startsWith("tomador_")) ? null : customer.id));
    setTomadorDialogOpen(true);
    return;

    // Legacy PDV-only edit path kept below for reference (unreachable):
    setEditingCustomer(customer);
    setFormData({
      ...({} as any),
      nome: customer.nome,
      razao: (customer as any).razao || "",
      cpf_cnpj: customer.cpf_cnpj || "",
      tipo_pessoa: (customer as any).tipo_pessoa || "fisica",
      inscricao_estadual: customer.inscricao_estadual || "",
      indicador_ie: customer.indicador_ie || "9",
      inscricao_municipal: (customer as any).inscricao_municipal || "",
      suframa: (customer as any).suframa || "",
      regime_tributario: (customer as any).regime_tributario || "",
      codigo_ibge: (customer as any).codigo_ibge || "",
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
      nivel_confianca: customer.nivel_confianca || "",
      status_financeiro: customer.status_financeiro || "em_dia",
      disparo_habilitado: (customer as any).disparo_habilitado ?? true,
      tags_disparo: (customer as any).tags_disparo || "",
      // categorias_produto_visiveis removed as requested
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

  const invalidPhoneCount = customers?.filter((c) => c.telefone && !isValidBrPhone(c.telefone)).length || 0;
  const filteredCustomers = customers?.filter((c) => {
    if (onlyInvalidPhones && !(c.telefone && !isValidBrPhone(c.telefone))) return false;
    const term = searchTerm.toLowerCase().trim();
    if (!term) return true;
    const vendedorNome = members?.find((m) => m.id === (c as any).vendedor_id)?.nome?.toLowerCase() || "";
    const posvendaNome = members?.find((m) => m.id === (c as any).posvenda_id)?.nome?.toLowerCase() || "";
    return (
      c.nome.toLowerCase().includes(term) ||
      c.cpf_cnpj?.toLowerCase().includes(term) ||
      c.telefone?.toLowerCase().includes(term) ||
      vendedorNome.includes(term) ||
      posvendaNome.includes(term)
    );
  });

  // Clear selection when filter changes
  const allFilteredSelected = filteredCustomers && filteredCustomers.length > 0 && filteredCustomers.every(c => selectedIds.has(c.id));

  const exportCustomers = () => {
    if (!customers?.length) {
      toast.error(t.noCustomersToExport);
      return;
    }
    const ws = XLSX.utils.json_to_sheet(
      customers.map((c) => ({
        Nome: c.nome,
        "CPF/CNPJ": c.cpf_cnpj || "",
        Telefone: c.telefone || "",
        Email: c.email || "",
        "Data Nascimento": c.data_nascimento || "",
        CEP: c.endereco_cep || "",
        Rua: c.endereco_rua || "",
        "Número": c.endereco_numero || "",
        Complemento: c.endereco_complemento || "",
        Bairro: c.endereco_bairro || "",
        Cidade: c.endereco_cidade || "",
        UF: c.endereco_uf || "",
        "Observações": c.observacoes || "",
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Clientes");
    XLSX.writeFile(wb, "clientes.xlsx");
    toast.success(t.spreadsheetExported);
  };

  const openNewCustomer = () => {
    setEditingTomador({ __new: true } as any);
    setEditingPdvCustomerId(null);
    setTomadorDialogOpen(true);
  };

  if (!selectedCompany) {
    return (
      <Card className={theme.cardClass}>
        <CardContent className={cn("p-6 text-center", theme.textSecondary)}>
          {t.selectCompanyToManage}
        </CardContent>
      </Card>
    );
  }

  return (
    <>
    <div className="mobile-native-page space-y-3 sm:space-y-4">
      <div className="p-2 sm:p-4">
          <div className="hidden gap-3 lg:flex lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-md">
          <Search className={cn("absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4", theme.textSecondary)} />
          <Input
            placeholder={t.searchByNameCpfPhone}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={cn("pl-10", theme.inputBg, theme.border, theme.textPrimary)}
          />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-row sm:flex-wrap lg:justify-end">
          <Button
            variant="outline"
            onClick={exportCustomers}
            className={cn("h-10 w-full px-2 sm:w-auto sm:px-4", isDark && "bg-card border-border text-foreground hover:bg-accent")}
          >
            <Download className="h-4 w-4 sm:mr-2" />
            <span className="sr-only sm:not-sr-only">{t.export}</span>
          </Button>
          {canManageClients && (
          <>
          <Button
            variant="outline"
            onClick={() => setImportDialogOpen(true)}
            className={cn("h-10 w-full px-2 sm:w-auto sm:px-4", isDark && "bg-card border-border text-foreground hover:bg-accent")}
          >
            <FileSpreadsheet className="h-4 w-4 sm:mr-2" />
            <span className="sr-only sm:not-sr-only">{t.import}</span>
          </Button>
          <Button
            onClick={openNewCustomer}
            className={cn("h-10 w-full px-2 sm:w-auto sm:px-4", theme.accentBg, "text-primary-foreground hover:opacity-90")}
          >
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="sr-only sm:not-sr-only">{t.newCustomer}</span>
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>

          <DialogContent className={cn("max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#161b22] border-white/10")}>
            <DialogHeader>
              <DialogTitle className={theme.textPrimary}>{editingCustomer ? t.editCustomer : t.newCustomer}</DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div className="md:col-span-2">
                   <Label className={theme.textSecondary}>{t.name} *</Label>
                  <Input
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    required
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>{t.cpfCnpj}</Label>
                  <Input
                    value={formData.cpf_cnpj}
                    onChange={(e) => setFormData({ ...formData, cpf_cnpj: e.target.value })}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>Indicador IE</Label>
                  <Select
                    value={formData.indicador_ie}
                    onValueChange={(v) => setFormData({ ...formData, indicador_ie: v })}
                  >
                    <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - Contribuinte ICMS</SelectItem>
                      <SelectItem value="2">2 - Contribuinte Isento</SelectItem>
                      <SelectItem value="9">9 - Não Contribuinte</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className={theme.textSecondary}>Inscrição Estadual</Label>
                  <Input
                    value={formData.inscricao_estadual}
                    onChange={(e) => setFormData({ ...formData, inscricao_estadual: e.target.value })}
                    placeholder="Somente números"
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>{t.phone}</Label>
                  <Input
                    value={formData.telefone}
                    onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>{t.email}</Label>
                  <Input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
                <div>
                  <Label className={theme.textSecondary}>{t.birthDate}</Label>
                  <Input
                    type="date"
                    value={formData.data_nascimento}
                    onChange={(e) => setFormData({ ...formData, data_nascimento: e.target.value })}
                    className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                  />
                </div>
              </div>

              <div className={cn("border-t pt-4", theme.border)}>
                <h4 className={cn("font-medium mb-3", theme.textPrimary)}>{t.addressSection}</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className={theme.textSecondary}>{t.zipCode}</Label>
                    <Input
                      value={formData.endereco_cep}
                      onChange={(e) => setFormData({ ...formData, endereco_cep: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <Label className={theme.textSecondary}>{t.street}</Label>
                    <Input
                      value={formData.endereco_rua}
                      onChange={(e) => setFormData({ ...formData, endereco_rua: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>{t.number}</Label>
                    <Input
                      value={formData.endereco_numero}
                      maxLength={10}
                      placeholder="Ex.: 123 ou S/N"
                      onChange={(e) => setFormData({ ...formData, endereco_numero: e.target.value.slice(0, 10) })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                    {formData.endereco_numero.replace(/\D/g, "").length >= 10 && (
                      <p className="text-xs text-destructive mt-1">
                        Isso parece um telefone. Informe apenas o número do endereço (máx. 10 caracteres).
                      </p>
                    )}
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>{t.complement}</Label>
                    <Input
                      value={formData.endereco_complemento}
                      onChange={(e) => setFormData({ ...formData, endereco_complemento: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>{t.neighborhood}</Label>
                    <Input
                      value={formData.endereco_bairro}
                      onChange={(e) => setFormData({ ...formData, endereco_bairro: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>{t.city}</Label>
                    <Input
                      value={formData.endereco_cidade}
                      onChange={(e) => setFormData({ ...formData, endereco_cidade: e.target.value })}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>{t.state}</Label>
                    <Input
                      value={formData.endereco_uf}
                      onChange={(e) => setFormData({ ...formData, endereco_uf: e.target.value })}
                      maxLength={2}
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                </div>
              </div>

              <div className={cn("border-t pt-4", theme.border)}>
                <h4 className={cn("font-medium mb-3", theme.textPrimary)}>{t.coordinates}</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className={theme.textSecondary}>{t.latitude}</Label>
                    <Input
                      value={formData.coordenadas ? formData.coordenadas.split(",")[0]?.trim() || "" : ""}
                      onChange={(e) => {
                        const lng = formData.coordenadas ? formData.coordenadas.split(",")[1]?.trim() || "" : "";
                        const lat = e.target.value;
                        setFormData({ ...formData, coordenadas: lat || lng ? `${lat},${lng}` : "" });
                      }}
                      placeholder="-23.5505"
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                  <div>
                    <Label className={theme.textSecondary}>{t.longitude}</Label>
                    <Input
                      value={formData.coordenadas ? formData.coordenadas.split(",")[1]?.trim() || "" : ""}
                      onChange={(e) => {
                        const lat = formData.coordenadas ? formData.coordenadas.split(",")[0]?.trim() || "" : "";
                        const lng = e.target.value;
                        setFormData({ ...formData, coordenadas: lat || lng ? `${lat},${lng}` : "" });
                      }}
                      placeholder="-46.6333"
                      className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                    />
                  </div>
                </div>
              </div>

              <div className={cn("border-t pt-4", theme.border)}>
                <h4 className={cn("font-medium mb-3", theme.textPrimary)}>{t.sellers}</h4>
                <Select value={formData.vendedor_id || "none"} onValueChange={(v) => setFormData({ ...formData, vendedor_id: v === "none" ? "" : v })}>
                  <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue placeholder={t.sellers} />
                  </SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    <SelectItem value="none" className={cn(isDark && "text-white/50 focus:bg-[#1e3a5f] focus:text-white")}>{t.none || "Nenhum"}</SelectItem>
                    {members?.map((m) => (
                      <SelectItem key={m.id} value={m.id} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{m.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className={cn("border-t pt-4", theme.border)}>
                <h4 className={cn("font-medium mb-3", theme.textPrimary)}>{t.trustLevel}</h4>
                <Select value={formData.nivel_confianca || "none"} onValueChange={(v) => setFormData({ ...formData, nivel_confianca: v === "none" ? "" : v })}>
                  <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue placeholder={t.selectLevel} />
                  </SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    <SelectItem value="none" className={cn(isDark && "text-white/50 focus:bg-[#1e3a5f] focus:text-white")}>{t.none}</SelectItem>
                    {trustLevels.map((lvl) => (
                      <SelectItem key={lvl.key} value={lvl.key} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{lvl.emoji} {lvl.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className={cn("border-t pt-4", theme.border)}>
                <h4 className={cn("font-medium mb-3", theme.textPrimary)}>Status Financeiro</h4>
                <Select value={formData.status_financeiro || "em_dia"} onValueChange={(v) => setFormData({ ...formData, status_financeiro: v })}>
                  <SelectTrigger className={cn(theme.inputBg, theme.border, theme.textPrimary)}>
                    <SelectValue placeholder="Selecione o status" />
                  </SelectTrigger>
                  <SelectContent className={cn(isDark && "bg-[#111111] border-white/10")}>
                    {STATUS_FINANCEIRO_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#1e3a5f] focus:text-white")}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="border-t pt-4 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                  <button
                    type="button"
                    onClick={() => setActiveCustomerTab("dados")}
                    className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-colors", activeCustomerTab === "dados" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}
                  >
                    Dados do cliente
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveCustomerTab("acesso")}
                    className={cn("px-3 py-1.5 text-xs font-medium rounded-md transition-colors", activeCustomerTab === "acesso" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/50")}
                  >
                    Plano e Acesso
                  </button>
                </div>

                {activeCustomerTab === "acesso" && (
                <div className={cn("p-3 rounded-lg border bg-muted/20 space-y-3", theme.border)}>
                  <h4 className={cn("text-sm font-semibold", theme.textPrimary)}>Acesso do Usuário e Assinatura</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className={theme.textSecondary}>Plano / Serviço</Label>
                      <Input
                        value={formData.plano_servico}
                        onChange={(e) => setFormData({ ...formData, plano_servico: e.target.value })}
                        placeholder="Ex: Fibra 500MB, Mensalidade"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div>
                      <Label className={theme.textSecondary}>Dia de Vencimento</Label>
                      <Input
                        type="number"
                        min="1"
                        max="31"
                        value={formData.dia_vencimento}
                        onChange={(e) => setFormData({ ...formData, dia_vencimento: e.target.value })}
                        placeholder="Ex: 10"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div>
                      <Label className={theme.textSecondary}>Usuário de Acesso (Login / PPPoE)</Label>
                      <Input
                        value={formData.usuario_acesso}
                        onChange={(e) => setFormData({ ...formData, usuario_acesso: e.target.value })}
                        placeholder="login.cliente"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div>
                      <Label className={theme.textSecondary}>Senha de Acesso / Provisória</Label>
                      <Input
                        value={formData.senha_acesso}
                        onChange={(e) => setFormData({ ...formData, senha_acesso: e.target.value })}
                        placeholder="••••••••"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label className={theme.textSecondary}>MAC do Dispositivo / Equipamento</Label>
                      <Input
                        value={formData.mac_dispositivo}
                        onChange={(e) => setFormData({ ...formData, mac_dispositivo: e.target.value })}
                        placeholder="00:1A:2B:3C:4D:5E"
                        className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                      />
                    </div>
                  </div>
                </div>
                )}
              </div>

              {/* Categorias de Produtos Visíveis no Site removed from here as requested (moved to StoreAccessManager) */}

              <div>
                <Label className={theme.textSecondary}>{t.notes}</Label>
                <Textarea
                  value={formData.observacoes}
                  onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                  rows={3}
                  className={cn(theme.inputBg, theme.border, theme.textPrimary)}
                />
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={resetForm} className={cn("w-full sm:w-auto", isDark && "bg-[#111111] border-white/15 text-white hover:bg-[#1e3050]")}>
                   {t.cancel}
                 </Button>
                 <Button type="submit" disabled={saveMutation.isPending} className={cn("w-full sm:w-auto", theme.accentBg, "text-white hover:opacity-90")}>
                   {saveMutation.isPending ? t.saving : t.save}
                 </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        </>
        )}
          </div>

          <div className="space-y-3 lg:hidden">
            <div className="flex items-end justify-between gap-3 px-1">
              <div>
                <p className={cn("text-[10px] font-semibold uppercase text-muted-foreground", isDark && "text-muted-foreground")}>Agenda comercial</p>
                <h1 className="text-xl font-bold text-foreground">Clientes</h1>
              </div>
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">
                {filteredCustomers?.length || 0} TOTAL
              </span>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={t.searchByNameCpfPhone}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-11 rounded-xl border-border/80 bg-card/70 pl-10 text-sm text-foreground shadow-none backdrop-blur-xl placeholder:text-muted-foreground focus-visible:ring-primary/50"
              />
            </div>

            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={toggleSelectAll}
                disabled={!filteredCustomers?.length}
                className="flex min-h-9 items-center gap-2 text-xs font-medium text-muted-foreground disabled:opacity-40"
              >
                <Checkbox checked={allFilteredSelected} tabIndex={-1} aria-hidden="true" />
                {allFilteredSelected ? (t.cancel || "Limpar seleção") : (t.selectAll || "Selecionar todos")}
              </button>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon" onClick={exportCustomers} className="h-9 w-9 text-muted-foreground" title={t.export} aria-label={t.export}>
                  <Download className="h-4 w-4" />
                </Button>
                {canManageClients && (
                  <Button variant="ghost" size="icon" onClick={() => setImportDialogOpen(true)} className="h-9 w-9 text-muted-foreground" title={t.import} aria-label={t.import}>
                    <FileSpreadsheet className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

      <CustomerImportDialog
        open={importDialogOpen}
        onOpenChange={setImportDialogOpen}
        companyId={selectedCompany!.id}
        isDark={isDark}
        theme={theme}
      />

      {/* Bulk Edit Bar */}
      {selectedIds.size > 0 && (
        <div>
          <div className="p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Badge variant="secondary" className="text-sm">
              {selectedIds.size} {t.selected}
            </Badge>
            <Select value={bulkField} onValueChange={(v) => { setBulkField(v); setBulkValue(""); }}>
              <SelectTrigger className={cn("w-full sm:w-[180px]", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue placeholder={t.selectField || "Selecionar campo"} />
              </SelectTrigger>
              <SelectContent className={cn("z-[60]", isDark ? "bg-[#1c2333] border-white/10" : "bg-popover")}>
                {bulkFieldOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#2a3a5c] focus:text-white")}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {bulkField === "vendedor_id" ? (
              <Select value={bulkValue || "none"} onValueChange={(v) => setBulkValue(v === "none" ? "" : v)}>
                <SelectTrigger className={cn("w-full sm:w-[200px]", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder={t.sellers} />
                </SelectTrigger>
                <SelectContent className={cn("z-[60]", isDark ? "bg-[#1c2333] border-white/10" : "bg-popover")}>
                  <SelectItem value="none" className={cn(isDark && "text-white/60 focus:bg-[#2a3a5c] focus:text-white")}>{t.none || "Nenhum"}</SelectItem>
                  {members?.map((m) => (
                    <SelectItem key={m.id} value={m.id} className={cn(isDark && "text-white focus:bg-[#2a3a5c] focus:text-white")}>{m.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : bulkField === "status_financeiro" ? (
              <Select value={bulkValue || "em_dia"} onValueChange={(v) => setBulkValue(v)}>
                <SelectTrigger className={cn("w-full sm:w-[200px]", theme.inputBg, theme.border, theme.textPrimary)}>
                  <SelectValue placeholder="Status Financeiro" />
                </SelectTrigger>
                <SelectContent className={cn("z-[60]", isDark ? "bg-[#1c2333] border-white/10" : "bg-popover")}>
                  {STATUS_FINANCEIRO_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className={cn(isDark && "text-white focus:bg-[#2a3a5c] focus:text-white")}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                placeholder={t.newValue || "Novo valor"}
                value={bulkValue}
                onChange={(e) => setBulkValue(e.target.value)}
                className={cn("w-full sm:w-[200px]", theme.inputBg, theme.border, theme.textPrimary)}
              />
            )}
            <Button
              size="sm"
              disabled={!bulkField || bulkUpdateMutation.isPending}
              onClick={() => {
                if (!bulkField) return;
                bulkUpdateMutation.mutate({
                  field: bulkField,
                  value: bulkValue,
                  rows: (customers || []).filter((c: any) => selectedIds.has(c.id)),
                });
              }}
              className={cn("w-full sm:w-auto", theme.accentBg, "text-white hover:opacity-90")}
            >
              <CheckSquare className="h-4 w-4 mr-1" />
              {t.bulkEdit}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  className="w-full sm:w-auto"
                  size="sm"
                  variant="destructive"
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  {t.delete} ({selectedIds.size})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                <AlertDialogHeader>
                  <AlertDialogTitle className={theme.textPrimary}>
                    {t.delete} {selectedIds.size} {t.customers}?
                  </AlertDialogTitle>
                  <AlertDialogDescription className={theme.textSecondary}>
                    {t.deleteSelectedCustomersConfirm || "Os clientes selecionados serão desativados."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>{t.cancel}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={async () => {
                      const rows = (customers || []).filter((c: any) => selectedIds.has(c.id));
                      try {
                        await deactivateRows(rows);
                        queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
                        toast.success(`${rows.length} ${t.customers} ${t.customerRemoved.toLowerCase()}`);
                        setSelectedIds(new Set());
                      } catch (error: any) {
                        toast.error(error?.message || "Erro ao remover clientes");
                      }
                    }}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {t.confirm}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelectedIds(new Set())}
              className={cn("w-full sm:w-auto", isDark && "border-white/15 text-white hover:bg-white/10")}
            >
              {t.cancel}
            </Button>
            </div>
          </div>
        </div>
      )}

      <div>
        <div className="hidden flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between lg:flex">
          <h3 className={cn("text-base font-semibold flex items-center gap-2", theme.textPrimary)}>
            <User className={cn("h-5 w-5", theme.accent)} />
            {t.registeredCustomers}
          </h3>
          <div className="flex items-center gap-2 text-sm">
            {(invalidPhoneCount > 0 || onlyInvalidPhones) && (
              <Button
                type="button"
                size="sm"
                variant={onlyInvalidPhones ? "destructive" : "outline"}
                onClick={() => setOnlyInvalidPhones((v) => !v)}
                className="h-8"
              >
                {onlyInvalidPhones ? "Mostrar todos" : `${invalidPhoneCount} com número inválido`}
              </Button>
            )}
            <Badge variant="outline">{filteredCustomers?.length || 0}</Badge>
            {filteredCustomers && filteredCustomers.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={toggleSelectAll}
                className={cn("w-fit px-2", theme.textSecondary)}
              >
                {allFilteredSelected ? (t.cancel || "Limpar") : (t.selectAll || "Selecionar todos")}
              </Button>
            )}
          </div>
        </div>
        <div>
          {isLoading ? (
            <p className={cn("p-6", theme.textSecondary)}>{t.loading}</p>
          ) : !filteredCustomers?.length ? (
            <p className={cn("text-center py-8", theme.textSecondary)}>
              {t.noCustomersFound}
            </p>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className={cn(isDark && "border-white/10")}>
                      <TableHead className="w-[40px]">
                        <Checkbox
                          checked={allFilteredSelected}
                          onCheckedChange={toggleSelectAll}
                        />
                      </TableHead>
                      <TableHead className={theme.textSecondary}>{t.name}</TableHead>
                       <TableHead className={theme.textSecondary}>{t.cpfCnpj}</TableHead>
                       <TableHead className={theme.textSecondary}>{t.contact}</TableHead>
                       <TableHead className={theme.textSecondary}>{t.city}</TableHead>
                       <TableHead className={theme.textSecondary}>{t.sellers}</TableHead>
                       <TableHead className={theme.textSecondary}>{t.trustCol}</TableHead>
                       <TableHead className={theme.textSecondary}>Status Financeiro</TableHead>
                       {canManageClients && <TableHead className={cn("w-[100px]", theme.textSecondary)}>{t.actions}</TableHead>}
                     </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCustomers.map((customer) => (
                      <TableRow key={customer.id} className={cn(isDark && "border-white/10", theme.tableRowHover, selectedIds.has(customer.id) && "bg-primary/5")}>
                        <TableCell>
                          <Checkbox
                            checked={selectedIds.has(customer.id)}
                            onCheckedChange={() => toggleSelect(customer.id)}
                          />
                        </TableCell>
                        <TableCell className={cn("font-medium", theme.textPrimary)}>{customer.nome}</TableCell>
                        <TableCell className={theme.textPrimary}>{customer.cpf_cnpj || "-"}</TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            {customer.telefone && (isValidBrPhone(customer.telefone) ? (
                              <span className={cn("flex items-center gap-1 text-sm", theme.textPrimary)}>
                                <Phone className="h-3 w-3" /> {formatBrPhone(customer.telefone)}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-sm font-medium text-destructive" title={PHONE_ERROR}>
                                <Phone className="h-3 w-3" /> {customer.telefone}
                                <Badge variant="destructive" className="ml-1 h-5 px-1.5 text-[10px]">Número inválido</Badge>
                              </span>
                            ))}
                            {customer.email && (
                              <span className={cn("flex items-center gap-1 text-sm", theme.textSecondary)}>
                                <Mail className="h-3 w-3" /> {customer.email}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className={theme.textPrimary}>
                          {customer.endereco_cidade && customer.endereco_uf
                            ? `${customer.endereco_cidade}/${customer.endereco_uf}`
                            : "-"}
                        </TableCell>
                        <TableCell className={theme.textPrimary}>
                          {customer.vendedor_id ? members?.find(m => m.id === customer.vendedor_id)?.nome || "-" : "-"}
                        </TableCell>
                        <TableCell>
                          {customer.nivel_confianca ? (() => {
                            const lvl = getTrustLevelDisplay(customer.nivel_confianca, trustConfig);
                            return <Badge className={lvl.badgeClass}>{lvl.emoji} {lvl.label}</Badge>;
                          })() : <span className={theme.textSecondary}>-</span>}
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const sf = STATUS_FINANCEIRO_OPTIONS.find(o => o.value === (customer.status_financeiro || "em_dia"));
                            return sf ? <Badge variant="outline" className={sf.color}>{sf.label}</Badge> : <span className={theme.textSecondary}>-</span>;
                          })()}
                        </TableCell>
                        {canManageClients && (
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEdit(customer)}
                              className={cn(isDark && "text-white hover:bg-white/10")}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className={cn(isDark && "hover:bg-white/10")}>
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
                                <AlertDialogHeader>
                                  <AlertDialogTitle className={theme.textPrimary}>{t.removeCustomer}</AlertDialogTitle>
                                  <AlertDialogDescription className={theme.textSecondary}>
                                    {t.removeCustomerDesc}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel className={cn(isDark && "border-white/20 text-white hover:bg-white/10")}>{t.cancel}</AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => deleteMutation.mutate(customer)}
                                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  >
                                    Confirmar
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile native list */}
              <div className="space-y-2.5 pb-24 lg:hidden">
                {filteredCustomers.map((customer) => {
                  const sf = STATUS_FINANCEIRO_OPTIONS.find(o => o.value === (customer.status_financeiro || "em_dia"));
                  const initials = customer.nome.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "CL";
                  return (
                    <div
                      key={customer.id}
                      className={cn(
                        "mobile-customer-row",
                        selectedIds.has(customer.id) && "border-primary/50 bg-primary/10 ring-1 ring-primary/30"
                      )}
                    >
                      <Checkbox className="shrink-0" checked={selectedIds.has(customer.id)} onCheckedChange={() => toggleSelect(customer.id)} />
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 font-mobile-heading text-xs font-bold text-primary">
                        {initials}
                      </div>
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => canManageClients && handleEdit(customer)}>
                        <p className="truncate font-mobile-heading text-sm font-semibold text-foreground">{customer.nome}</p>
                        {customer.telefone && !isValidBrPhone(customer.telefone) && (
                          <p className="text-[10px] font-semibold text-destructive">Número inválido</p>
                        )}
                        <p className="mt-1 truncate text-[11px] text-muted-foreground">
                          {[customer.telefone || customer.cpf_cnpj, customer.endereco_cidade && customer.endereco_uf ? `${customer.endereco_cidade}/${customer.endereco_uf}` : null]
                            .filter(Boolean).join(" • ") || "Sem contato informado"}
                        </p>
                      </button>
                      {sf && (
                        <span className={cn("hidden items-center gap-1.5 text-[10px] font-semibold min-[360px]:flex", sf.value === "em_dia" ? "text-success" : sf.value === "pendente" ? "text-warning" : "text-info")}>
                          <span className={cn("h-1.5 w-1.5 rounded-full", sf.value === "em_dia" ? "bg-success" : sf.value === "pendente" ? "bg-warning" : "bg-info")} />
                          {sf.label}
                        </span>
                      )}
                      {canManageClients && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={`Ações de ${customer.nome}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className={cn(isDark && "dark")}>
                            <DropdownMenuItem onClick={() => handleEdit(customer)}><Pencil className="mr-2 h-4 w-4" />{t.edit || "Editar"}</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => deleteMutation.mutate(customer)}><Trash2 className="mr-2 h-4 w-4" />{t.delete}</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
    </div>

    {canManageClients && (
      <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 lg:hidden">
        <div className="flex items-center rounded-full border border-border/80 bg-card/80 p-1.5 shadow-lg backdrop-blur-xl">
          <Button onClick={openNewCustomer} className="h-10 rounded-full px-4 font-mobile-heading text-xs font-bold shadow-md">
            <Plus className="mr-2 h-4 w-4" />
            {t.newCustomer}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="ml-1 h-10 w-10 rounded-full text-muted-foreground" aria-label="Mais ações">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={cn(isDark && "dark")}>
              <DropdownMenuItem onClick={() => setImportDialogOpen(true)}><FileSpreadsheet className="mr-2 h-4 w-4" />{t.import}</DropdownMenuItem>
              <DropdownMenuItem onClick={exportCustomers}><Download className="mr-2 h-4 w-4" />{t.export}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    )}

    {tomadorDialogOpen && editingTomador && (
      <TomadorFormDialog
        key={editingTomador.id || editingTomador.cpf_cnpj || "new"}
        open={tomadorDialogOpen}
        onOpenChange={(open) => {
          setTomadorDialogOpen(open);
          if (!open) {
            setEditingTomador(null);
            setEditingPdvCustomerId(null);
          }
        }}
        tomador={(editingTomador as any)?.__new ? null : editingTomador}
        pdvCustomerId={editingPdvCustomerId}
        createPdvCustomer={!!(editingTomador as any)?.__new}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
        }}
      />
    )}
    </>
  );
};

export default PDVClientes;
