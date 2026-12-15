import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import {
  FileText,
  Plus,
  Trash2,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Package,
} from "lucide-react";

interface NFeItem {
  codigo: string;
  descricao: string;
  unidade: string;
  quantidade: number;
  valor: number;
  ncm: string;
  cfop: string;
  origem: number;
  pesoBruto: number;
  pesoLiquido: number;
}

interface NFeFormData {
  tipo: number;
  numero: string;
  dataOperacao: string;
  finalidade: number;
  naturezaOperacaoId: string;
  // Contato
  contatoNome: string;
  contatoTipoPessoa: string;
  contatoDocumento: string;
  contatoIe: string;
  contatoContribuinte: number;
  contatoTelefone: string;
  contatoEmail: string;
  contatoEndereco: string;
  contatoNumero: string;
  contatoComplemento: string;
  contatoBairro: string;
  contatoCep: string;
  contatoMunicipio: string;
  contatoUf: string;
  // Items
  itens: NFeItem[];
  // Parcelas
  parcelaData: string;
  parcelaValor: string;
  formaPagamentoId: string;
  // Transporte
  fretePorConta: number;
  frete: string;
  // Extras
  seguro: string;
  despesas: string;
  desconto: string;
  observacoes: string;
}

const emptyItem: NFeItem = {
  codigo: "",
  descricao: "",
  unidade: "UN",
  quantidade: 1,
  valor: 0,
  ncm: "",
  cfop: "",
  origem: 0,
  pesoBruto: 0,
  pesoLiquido: 0,
};

const initialFormData: NFeFormData = {
  tipo: 1,
  numero: "",
  dataOperacao: new Date().toISOString().slice(0, 16).replace("T", " "),
  finalidade: 1,
  naturezaOperacaoId: "",
  contatoNome: "",
  contatoTipoPessoa: "J",
  contatoDocumento: "",
  contatoIe: "",
  contatoContribuinte: 1,
  contatoTelefone: "",
  contatoEmail: "",
  contatoEndereco: "",
  contatoNumero: "",
  contatoComplemento: "",
  contatoBairro: "",
  contatoCep: "",
  contatoMunicipio: "",
  contatoUf: "",
  itens: [{ ...emptyItem }],
  parcelaData: new Date().toISOString().slice(0, 10),
  parcelaValor: "",
  formaPagamentoId: "",
  fretePorConta: 9,
  frete: "0",
  seguro: "0",
  despesas: "0",
  desconto: "0",
  observacoes: "",
};

const UF_OPTIONS = [
  "AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG",
  "PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO",
];

const NFeEmissionTab = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState<NFeFormData>({ ...initialFormData });
  const [showForm, setShowForm] = useState(false);
  const [emittedNotes, setEmittedNotes] = useState<any[]>([]);
  const [blingContactSearch, setBlingContactSearch] = usePersistentFilter("NFeEmissionTab:blingContactSearch", "");

  // Check if Bling is connected
  const { data: blingIntegration, isLoading: loadingBling } = useQuery({
    queryKey: ["bling-integration-status", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return null;
      const { data } = await supabase
        .from("bling_integrations")
        .select("is_active, last_test_status, client_id, access_token")
        .eq("company_id", selectedCompany.id)
        .maybeSingle();
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const isBlingConnected = blingIntegration?.is_active && blingIntegration?.client_id;
  const hasAccessToken = !!blingIntegration?.access_token;

  // Load Bling contacts (only if OAuth token exists)
  const { data: blingContacts = [], isLoading: loadingBlingContacts } = useQuery({
    queryKey: ["bling-contacts", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      try {
        const { data, error } = await supabase.functions.invoke("bling-api", {
          body: { action: "list_contacts", company_id: selectedCompany.id },
        });
        if (error || !data?.success) return [];
        return data.contacts || [];
      } catch {
        return [];
      }
    },
    enabled: !!selectedCompany?.id && !!isBlingConnected && hasAccessToken,
    retry: false,
  });

  // Load tomadores for auto-fill
  const { data: tomadores = [] } = useQuery({
    queryKey: ["tomadores-nfe", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      const { data } = await supabase
        .from("tomadores")
        .select("id, nome, cpf_cnpj, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, telefone, email")
        .eq("company_id", selectedCompany.id)
        .eq("ativo", true)
        .order("nome");
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  const updateField = (field: keyof NFeFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const updateItem = (index: number, field: keyof NFeItem, value: any) => {
    setFormData(prev => {
      const newItens = [...prev.itens];
      newItens[index] = { ...newItens[index], [field]: value };
      return { ...prev, itens: newItens };
    });
  };

  const addItem = () => {
    setFormData(prev => ({ ...prev, itens: [...prev.itens, { ...emptyItem }] }));
  };

  const removeItem = (index: number) => {
    if (formData.itens.length <= 1) return;
    setFormData(prev => ({ ...prev, itens: prev.itens.filter((_, i) => i !== index) }));
  };

  const fillFromTomador = (tomadorId: string) => {
    const tom = tomadores.find(t => t.id === tomadorId);
    if (!tom) return;
    setFormData(prev => ({
      ...prev,
      contatoNome: tom.nome || "",
      contatoDocumento: tom.cpf_cnpj || "",
      contatoTelefone: tom.telefone || "",
      contatoEmail: tom.email || "",
      contatoEndereco: tom.endereco_rua || "",
      contatoNumero: tom.endereco_numero || "",
      contatoBairro: tom.endereco_bairro || "",
      contatoMunicipio: tom.endereco_cidade || "",
      contatoUf: tom.endereco_uf || "",
      contatoCep: tom.endereco_cep || "",
      contatoTipoPessoa: (tom.cpf_cnpj || "").replace(/\D/g, "").length > 11 ? "J" : "F",
    }));
  };

  const fillFromBlingContact = (contactId: string) => {
    const contact = blingContacts.find((c: any) => String(c.id) === contactId);
    if (!contact) return;
    setFormData(prev => ({
      ...prev,
      contatoNome: contact.nome || "",
      contatoDocumento: contact.numeroDocumento || "",
      contatoTelefone: contact.telefone || contact.celular || "",
      contatoEmail: contact.email || "",
      contatoEndereco: contact.endereco?.endereco || "",
      contatoNumero: contact.endereco?.numero || "",
      contatoComplemento: contact.endereco?.complemento || "",
      contatoBairro: contact.endereco?.bairro || "",
      contatoMunicipio: contact.endereco?.municipio || "",
      contatoUf: contact.endereco?.uf || "",
      contatoCep: contact.endereco?.cep || "",
      contatoIe: contact.ie || "",
      contatoTipoPessoa: contact.tipoPessoa || (contact.numeroDocumento || "").replace(/\D/g, "").length > 11 ? "J" : "F",
      contatoContribuinte: contact.contribuinte || 9,
    }));
  };

  const filteredBlingContacts = blingContacts.filter((c: any) => {
    if (!blingContactSearch) return true;
    const s = blingContactSearch.toLowerCase();
    return (c.nome || "").toLowerCase().includes(s) || (c.numeroDocumento || "").includes(s);
  });
  const totalItens = formData.itens.reduce((sum, item) => sum + item.quantidade * item.valor, 0);
  const totalNota = totalItens + parseFloat(formData.seguro || "0") + parseFloat(formData.despesas || "0") + parseFloat(formData.frete || "0") - parseFloat(formData.desconto || "0");

  // Emit NF-e mutation
  const emitMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        action: "emit_nfe",
        company_id: selectedCompany?.id,
        nfe_data: {
          tipo: formData.tipo,
          numero: formData.numero,
          dataOperacao: formData.dataOperacao,
          finalidade: formData.finalidade,
          naturezaOperacao: formData.naturezaOperacaoId ? { id: parseInt(formData.naturezaOperacaoId) } : undefined,
          contato: {
            nome: formData.contatoNome,
            tipoPessoa: formData.contatoTipoPessoa,
            numeroDocumento: formData.contatoDocumento.replace(/\D/g, ""),
            ie: formData.contatoIe || undefined,
            contribuinte: formData.contatoContribuinte,
            telefone: formData.contatoTelefone,
            email: formData.contatoEmail,
            endereco: {
              endereco: formData.contatoEndereco,
              numero: formData.contatoNumero,
              complemento: formData.contatoComplemento || undefined,
              bairro: formData.contatoBairro,
              cep: formData.contatoCep.replace(/\D/g, ""),
              municipio: formData.contatoMunicipio,
              uf: formData.contatoUf,
              pais: "",
            },
          },
          itens: formData.itens.map(item => ({
            codigo: item.codigo,
            descricao: item.descricao,
            unidade: item.unidade,
            quantidade: item.quantidade,
            valor: item.valor,
            tipo: "P",
            pesoBruto: item.pesoBruto,
            pesoLiquido: item.pesoLiquido,
            classificacaoFiscal: item.ncm,
            origem: item.origem,
          })),
          parcelas: totalNota > 0 ? [{
            data: formData.parcelaData,
            valor: totalNota,
            formaPagamento: formData.formaPagamentoId ? { id: parseInt(formData.formaPagamentoId) } : undefined,
          }] : [],
          transporte: {
            fretePorConta: formData.fretePorConta,
            frete: parseFloat(formData.frete || "0"),
          },
          seguro: parseFloat(formData.seguro || "0"),
          despesas: parseFloat(formData.despesas || "0"),
          desconto: parseFloat(formData.desconto || "0"),
          observacoes: formData.observacoes || undefined,
        },
      };

      const { data, error } = await supabase.functions.invoke("bling-api", { body: payload });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Falha ao emitir NF-e");
      return data;
    },
    onSuccess: (data) => {
      toast({ title: "✅ NF-e criada com sucesso!", description: `Nota #${data.nfe_id || ""} criada no Bling.` });
      setShowForm(false);
      setFormData({ ...initialFormData });
    },
    onError: (err: any) => {
      toast({ title: "Erro ao emitir NF-e", description: err.message, variant: "destructive" });
    },
  });

  const formatCurrency = (v: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  if (loadingBling) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isBlingConnected) {
    return (
      <Card className={cn("rounded-none2xl", theme.cardClass)}>
        <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
          <AlertTriangle className="h-12 w-12 text-amber-500" />
          <div className="text-center space-y-2">
            <h3 className={cn("text-lg font-semibold", theme.textPrimary)}>
              Integração Bling não configurada
            </h3>
            <p className={cn("text-sm max-w-md", theme.textSecondary)}>
              Para emitir notas fiscais, é necessário configurar e autorizar a integração com o Bling
              nas configurações do PDV. Certifique-se de que o OAuth foi concluído com sucesso.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className={cn("h-5 w-5", isDark ? "text-blue-400" : "text-blue-600")} />
          <h2 className={cn("text-lg font-semibold", theme.textPrimary)}>
            Emissão de NF-e (Bling)
          </h2>
          <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/30 gap-1">
            <CheckCircle2 className="h-3 w-3" /> Conectado
          </Badge>
        </div>
        <Button
          onClick={() => setShowForm(true)}
          className="gap-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white hover:from-blue-600 hover:to-blue-700"
        >
          <Plus className="h-4 w-4" />
          Nova NF-e
        </Button>
      </div>

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className={cn("max-w-4xl max-h-[90vh] overflow-y-auto", isDark && "bg-[#0f1b2e] border-white/10")}>
          <DialogHeader>
            <DialogTitle className={cn("flex items-center gap-2", theme.textPrimary)}>
              <FileText className="h-5 w-5" />
              Emitir Nota Fiscal Eletrônica (NF-e)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Dados Gerais */}
            <div>
              <h3 className={cn("text-sm font-semibold mb-3 flex items-center gap-2", theme.textPrimary)}>
                <Package className="h-4 w-4" /> Dados Gerais
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Tipo</Label>
                  <Select value={String(formData.tipo)} onValueChange={v => updateField("tipo", parseInt(v))}>
                    <SelectTrigger className={cn("h-9", theme.inputBg, theme.border)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Saída</SelectItem>
                      <SelectItem value="0">Entrada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Número</Label>
                  <Input value={formData.numero} onChange={e => updateField("numero", e.target.value)} placeholder="Auto" className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Finalidade</Label>
                  <Select value={String(formData.finalidade)} onValueChange={v => updateField("finalidade", parseInt(v))}>
                    <SelectTrigger className={cn("h-9", theme.inputBg, theme.border)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Normal</SelectItem>
                      <SelectItem value="2">Complementar</SelectItem>
                      <SelectItem value="3">Ajuste</SelectItem>
                      <SelectItem value="4">Devolução</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>ID Natureza Op. (Bling)</Label>
                  <Input value={formData.naturezaOperacaoId} onChange={e => updateField("naturezaOperacaoId", e.target.value)} placeholder="ID no Bling" className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
              </div>
            </div>

            <Separator className={isDark ? "bg-white/10" : ""} />

            {/* Destinatário */}
            <div>
              <div className="flex flex-col gap-2 mb-3">
                <div className="flex items-center justify-between">
                  <h3 className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                    👤 Destinatário
                  </h3>
                  <div className="flex items-center gap-2">
                    {tomadores.length > 0 && (
                      <Select onValueChange={fillFromTomador}>
                        <SelectTrigger className={cn("w-48 h-8 text-xs", theme.inputBg, theme.border)}>
                          <SelectValue placeholder="Tomador local..." />
                        </SelectTrigger>
                        <SelectContent>
                          {tomadores.map(tom => (
                            <SelectItem key={tom.id} value={tom.id}>
                              {tom.nome} - {tom.cpf_cnpj}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>
                {/* Bling Contacts */}
                {hasAccessToken && blingContacts.length > 0 && (
                  <div className={cn("p-3 rounded-none border", isDark ? "bg-blue-950/30 border-blue-500/20" : "bg-blue-50 border-blue-200")}>
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className="text-xs gap-1 border-blue-500/30 text-blue-600">
                        <Package className="h-3 w-3" /> Clientes Bling ({blingContacts.length})
                      </Badge>
                      <Input
                        placeholder="Buscar cliente Bling..."
                        value={blingContactSearch}
                        onChange={e => setBlingContactSearch(e.target.value)}
                        className={cn("h-7 text-xs flex-1 max-w-xs", theme.inputBg, theme.border)}
                      />
                    </div>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {filteredBlingContacts.slice(0, 50).map((contact: any) => (
                        <button
                          key={contact.id}
                          type="button"
                          onClick={() => fillFromBlingContact(String(contact.id))}
                          className={cn(
                            "w-full text-left px-2 py-1.5 rounded text-xs flex items-center justify-between hover:bg-accent transition-colors",
                            theme.textPrimary
                          )}
                        >
                          <span className="font-medium truncate">{contact.nome}</span>
                          <span className={cn("text-[10px] ml-2 shrink-0", theme.textSecondary)}>
                            {contact.numeroDocumento || "Sem doc."}
                          </span>
                        </button>
                      ))}
                      {filteredBlingContacts.length === 0 && (
                        <p className={cn("text-xs py-1 text-center", theme.textSecondary)}>Nenhum contato encontrado</p>
                      )}
                    </div>
                  </div>
                )}
                {!hasAccessToken && isBlingConnected && (
                  <div className={cn("p-3 rounded-none border text-xs", isDark ? "bg-amber-950/30 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                      <span className={theme.textSecondary}>
                        OAuth do Bling não concluído. Para carregar clientes do Bling, finalize a autorização nas configurações do PDV (troca do código de autorização por token).
                      </span>
                    </div>
                  </div>
                )}
                {loadingBlingContacts && hasAccessToken && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" /> Carregando clientes do Bling...
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="space-y-1 col-span-2 md:col-span-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Nome / Razão Social *</Label>
                  <Input value={formData.contatoNome} onChange={e => updateField("contatoNome", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>CPF/CNPJ *</Label>
                  <Input value={formData.contatoDocumento} onChange={e => updateField("contatoDocumento", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Tipo Pessoa</Label>
                  <Select value={formData.contatoTipoPessoa} onValueChange={v => updateField("contatoTipoPessoa", v)}>
                    <SelectTrigger className={cn("h-9", theme.inputBg, theme.border)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="J">Jurídica</SelectItem>
                      <SelectItem value="F">Física</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Inscrição Estadual</Label>
                  <Input value={formData.contatoIe} onChange={e => updateField("contatoIe", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Contribuinte</Label>
                  <Select value={String(formData.contatoContribuinte)} onValueChange={v => updateField("contatoContribuinte", parseInt(v))}>
                    <SelectTrigger className={cn("h-9", theme.inputBg, theme.border)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Contribuinte</SelectItem>
                      <SelectItem value="2">Isento</SelectItem>
                      <SelectItem value="9">Não contribuinte</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Telefone</Label>
                  <Input value={formData.contatoTelefone} onChange={e => updateField("contatoTelefone", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>E-mail</Label>
                  <Input value={formData.contatoEmail} onChange={e => updateField("contatoEmail", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                <div className="space-y-1 col-span-2">
                  <Label className={cn("text-xs", theme.textSecondary)}>Endereço</Label>
                  <Input value={formData.contatoEndereco} onChange={e => updateField("contatoEndereco", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Número</Label>
                  <Input value={formData.contatoNumero} onChange={e => updateField("contatoNumero", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Complemento</Label>
                  <Input value={formData.contatoComplemento} onChange={e => updateField("contatoComplemento", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Bairro</Label>
                  <Input value={formData.contatoBairro} onChange={e => updateField("contatoBairro", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>CEP</Label>
                  <Input value={formData.contatoCep} onChange={e => updateField("contatoCep", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>Município</Label>
                  <Input value={formData.contatoMunicipio} onChange={e => updateField("contatoMunicipio", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                </div>
                <div className="space-y-1">
                  <Label className={cn("text-xs", theme.textSecondary)}>UF</Label>
                  <Select value={formData.contatoUf} onValueChange={v => updateField("contatoUf", v)}>
                    <SelectTrigger className={cn("h-9", theme.inputBg, theme.border)}>
                      <SelectValue placeholder="UF" />
                    </SelectTrigger>
                    <SelectContent>
                      {UF_OPTIONS.map(uf => (
                        <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <Separator className={isDark ? "bg-white/10" : ""} />

            {/* Itens */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className={cn("text-sm font-semibold flex items-center gap-2", theme.textPrimary)}>
                  📦 Itens / Produtos
                </h3>
                <Button variant="outline" size="sm" onClick={addItem} className="gap-1 h-7 text-xs">
                  <Plus className="h-3 w-3" /> Adicionar Item
                </Button>
              </div>
              <div className="space-y-3">
                {formData.itens.map((item, idx) => (
                  <div key={idx} className={cn("p-3 rounded-none border", isDark ? "bg-white/5 border-white/10" : "bg-muted/30 border-border")}>
                    <div className="flex items-center justify-between mb-2">
                      <span className={cn("text-xs font-medium", theme.textSecondary)}>Item {idx + 1}</span>
                      {formData.itens.length > 1 && (
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => removeItem(idx)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Código/SKU *</Label>
                        <Input value={item.codigo} onChange={e => updateItem(idx, "codigo", e.target.value)} className={cn("h-8 text-xs", theme.inputBg, theme.border)} />
                      </div>
                      <div className="space-y-1 col-span-2 md:col-span-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Descrição *</Label>
                        <Input value={item.descricao} onChange={e => updateItem(idx, "descricao", e.target.value)} className={cn("h-8 text-xs", theme.inputBg, theme.border)} />
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>NCM *</Label>
                        <Input value={item.ncm} onChange={e => updateItem(idx, "ncm", e.target.value)} placeholder="9999.99.99" className={cn("h-8 text-xs", theme.inputBg, theme.border)} />
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>CFOP</Label>
                        <Input value={item.cfop} onChange={e => updateItem(idx, "cfop", e.target.value)} placeholder="5102" className={cn("h-8 text-xs", theme.inputBg, theme.border)} />
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Unidade</Label>
                        <Select value={item.unidade} onValueChange={v => updateItem(idx, "unidade", v)}>
                          <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border)}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {["UN","KG","CX","PC","MT","LT","M2","M3","PAR","DZ","ML"].map(u => (
                              <SelectItem key={u} value={u}>{u}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Qtd *</Label>
                        <Input type="number" min="1" value={item.quantidade} onChange={e => updateItem(idx, "quantidade", parseFloat(e.target.value) || 0)} className={cn("h-8 text-xs", theme.inputBg, theme.border)} />
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Valor Unit. *</Label>
                        <Input type="number" step="0.01" min="0" value={item.valor} onChange={e => updateItem(idx, "valor", parseFloat(e.target.value) || 0)} className={cn("h-8 text-xs", theme.inputBg, theme.border)} />
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Origem</Label>
                        <Select value={String(item.origem)} onValueChange={v => updateItem(idx, "origem", parseInt(v))}>
                          <SelectTrigger className={cn("h-8 text-xs", theme.inputBg, theme.border)}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">Nacional</SelectItem>
                            <SelectItem value="1">Estrangeira - Importação direta</SelectItem>
                            <SelectItem value="2">Estrangeira - Mercado interno</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className={cn("text-xs", theme.textSecondary)}>Subtotal</Label>
                        <div className={cn("h-8 flex items-center text-xs font-medium px-2 rounded border", isDark ? "bg-white/5 border-white/10 text-green-400" : "bg-green-50 border-green-200 text-green-700")}>
                          {formatCurrency(item.quantidade * item.valor)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Separator className={isDark ? "bg-white/10" : ""} />

            {/* Pagamento & Transporte & Extras */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className={cn("text-sm font-semibold mb-3 flex items-center gap-2", theme.textPrimary)}>
                  💳 Pagamento
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>Data Vencimento</Label>
                    <Input type="date" value={formData.parcelaData} onChange={e => updateField("parcelaData", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                  </div>
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>ID Forma Pgto (Bling)</Label>
                    <Input value={formData.formaPagamentoId} onChange={e => updateField("formaPagamentoId", e.target.value)} placeholder="ID no Bling" className={cn("h-9", theme.inputBg, theme.border)} />
                  </div>
                </div>
              </div>

              <div>
                <h3 className={cn("text-sm font-semibold mb-3 flex items-center gap-2", theme.textPrimary)}>
                  🚚 Transporte
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>Frete por conta</Label>
                    <Select value={String(formData.fretePorConta)} onValueChange={v => updateField("fretePorConta", parseInt(v))}>
                      <SelectTrigger className={cn("h-9", theme.inputBg, theme.border)}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">Emitente (CIF)</SelectItem>
                        <SelectItem value="1">Destinatário (FOB)</SelectItem>
                        <SelectItem value="9">Sem frete</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className={cn("text-xs", theme.textSecondary)}>Valor Frete (R$)</Label>
                    <Input type="number" step="0.01" value={formData.frete} onChange={e => updateField("frete", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className={cn("text-xs", theme.textSecondary)}>Seguro (R$)</Label>
                <Input type="number" step="0.01" value={formData.seguro} onChange={e => updateField("seguro", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
              </div>
              <div className="space-y-1">
                <Label className={cn("text-xs", theme.textSecondary)}>Outras Despesas (R$)</Label>
                <Input type="number" step="0.01" value={formData.despesas} onChange={e => updateField("despesas", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
              </div>
              <div className="space-y-1">
                <Label className={cn("text-xs", theme.textSecondary)}>Desconto (R$)</Label>
                <Input type="number" step="0.01" value={formData.desconto} onChange={e => updateField("desconto", e.target.value)} className={cn("h-9", theme.inputBg, theme.border)} />
              </div>
              <div className="space-y-1">
                <Label className={cn("text-xs", theme.textSecondary)}>Total NF-e</Label>
                <div className={cn("h-9 flex items-center text-sm font-bold px-3 rounded border", isDark ? "bg-blue-500/10 border-blue-500/30 text-blue-400" : "bg-blue-50 border-blue-200 text-blue-700")}>
                  {formatCurrency(totalNota)}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <Label className={cn("text-xs", theme.textSecondary)}>Observações</Label>
              <Textarea value={formData.observacoes} onChange={e => updateField("observacoes", e.target.value)} placeholder="Observações da nota fiscal..." className={cn("min-h-[60px]", theme.inputBg, theme.border)} />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button
              onClick={() => emitMutation.mutate()}
              disabled={emitMutation.isPending || !formData.contatoNome || !formData.contatoDocumento || formData.itens.some(i => !i.codigo || !i.descricao || i.valor <= 0)}
              className="gap-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white"
            >
              {emitMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {emitMutation.isPending ? "Emitindo..." : "Criar NF-e no Bling"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Empty state */}
      {!showForm && (
        <Card className={cn("rounded-none2xl", theme.cardClass)}>
          <CardContent className="flex flex-col items-center justify-center py-12 gap-3">
            <FileText className={cn("h-12 w-12", isDark ? "text-blue-400/40" : "text-blue-300")} />
            <p className={cn("text-sm", theme.textSecondary)}>
              Clique em "Nova NF-e" para emitir uma nota fiscal de produto via Bling.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default NFeEmissionTab;
