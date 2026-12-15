import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FileCheck,
  FileText,
  CreditCard,
  Receipt,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  ListTree,
} from "lucide-react";
import { toast } from "sonner";
import { SubtasksManagerDialog } from "./SubtasksManagerDialog";

type CatalogType = "obligations" | "documents" | "installments" | "taxes";

interface CatalogItem {
  id: string;
  codigo: string;
  nome: string;
  orgao: string;
  descricao?: string | null;
  ativo: boolean;
}

const ORGAO_LABELS: Record<string, string> = {
  federal: "Federal",
  estadual: "Estadual",
  municipal: "Municipal",
  outro: "Outro",
};

const PERIODICIDADE_LABELS: Record<string, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
  anual: "Anual",
  eventual: "Eventual",
};

const DEPARTAMENTO_LABELS: Record<string, string> = {
  fiscal: "Fiscal",
  dp: "Departamento Pessoal",
  contabil: "Contábil",
  processual: "Processual",
  financeiro: "Financeiro",
};

export function CatalogManagement() {
  const { tenant } = useTenant();
  const [activeTab, setActiveTab] = useState<CatalogType>("obligations");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [subtasksDialogOpen, setSubtasksDialogOpen] = useState(false);
  const [selectedObligation, setSelectedObligation] = useState<{ id: string; nome: string } | null>(null);
  const queryClient = useQueryClient();

  // Form state
  const [formData, setFormData] = useState({
    codigo: "",
    nome: "",
    // Usado por Documentos e Parcelamentos
    orgao: "federal",
    // Usado por Impostos (tax_catalog.tipo)
    tipo: "federal",
    periodicidade: "mensal",
    departamento: "fiscal",
    descricao: "",
    validade_meses: "",
    tipo_debito: "",
    vencimento_padrao: "",
    ativo: true,
  });

  // Fetch obligations catalog for current tenant
  const { data: obligations, isLoading: loadingObligations } = useQuery({
    queryKey: ["obligation-catalog", tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return [];
      const { data, error } = await supabase
        .from("obligation_catalog")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!tenant?.id,
  });

  // Fetch document types catalog for current tenant
  const { data: documentTypes, isLoading: loadingDocuments } = useQuery({
    queryKey: ["document-type-catalog", tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return [];
      const { data, error } = await supabase
        .from("document_type_catalog")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!tenant?.id,
  });

  // Fetch installment types catalog for current tenant
  const { data: installmentTypes, isLoading: loadingInstallments } = useQuery({
    queryKey: ["installment-type-catalog", tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return [];
      const { data, error } = await supabase
        .from("installment_type_catalog")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!tenant?.id,
  });

  // Fetch taxes catalog for current tenant
  const { data: taxes, isLoading: loadingTaxes } = useQuery({
    queryKey: ["tax-catalog", tenant?.id],
    queryFn: async () => {
      if (!tenant?.id) return [];
      const { data, error } = await supabase
        .from("tax_catalog")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!tenant?.id,
  });

  // Generic save mutation with tenant_id
  const saveMutation = useMutation({
    mutationFn: async ({ type, data, id }: { type: CatalogType; data: Record<string, unknown>; id?: string }) => {
      if (!tenant?.id) throw new Error("Tenant not found");
      const dataWithTenant = { ...data, tenant_id: tenant.id };
      if (type === "obligations") {
        if (id) {
          const { error } = await supabase.from("obligation_catalog").update(data as never).eq("id", id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("obligation_catalog").insert(dataWithTenant as never);
          if (error) throw error;
        }
      } else if (type === "documents") {
        if (id) {
          const { error } = await supabase.from("document_type_catalog").update(data as never).eq("id", id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("document_type_catalog").insert(dataWithTenant as never);
          if (error) throw error;
        }
      } else if (type === "installments") {
        if (id) {
          const { error } = await supabase.from("installment_type_catalog").update(data as never).eq("id", id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("installment_type_catalog").insert(dataWithTenant as never);
          if (error) throw error;
        }
      } else if (type === "taxes") {
        if (id) {
          const { error } = await supabase.from("tax_catalog").update(data as never).eq("id", id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("tax_catalog").insert(dataWithTenant as never);
          if (error) throw error;
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["obligation-catalog", tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ["document-type-catalog", tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ["installment-type-catalog", tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ["tax-catalog", tenant?.id] });
      setIsDialogOpen(false);
      resetForm();
      toast.success(editingItem ? "Item atualizado!" : "Item cadastrado!");
    },
    onError: (error: Error) => {
      toast.error(`Erro: ${error.message}`);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async ({ type, id }: { type: CatalogType; id: string }) => {
      const tableMap: Record<CatalogType, string> = {
        obligations: "obligation_catalog",
        documents: "document_type_catalog",
        installments: "installment_type_catalog",
        taxes: "tax_catalog",
      };

      const table = tableMap[type] as "obligation_catalog" | "document_type_catalog" | "installment_type_catalog" | "tax_catalog";
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["obligation-catalog", tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ["document-type-catalog", tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ["installment-type-catalog", tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ["tax-catalog", tenant?.id] });
      toast.success("Item removido!");
    },
    onError: (error: Error) => {
      toast.error(`Erro ao remover: ${error.message}`);
    },
  });

  const resetForm = () => {
    setFormData({
      codigo: "",
      nome: "",
      orgao: "federal",
      tipo: "federal",
      periodicidade: "mensal",
      departamento: "fiscal",
      descricao: "",
      validade_meses: "",
      tipo_debito: "",
      vencimento_padrao: "",
      ativo: true,
    });
    setEditingItem(null);
  };

  const generateAutoCode = (type: CatalogType): string => {
    const prefixMap: Record<CatalogType, string> = {
      obligations: "OBR",
      documents: "DOC",
      installments: "PAR",
      taxes: "IMP",
    };
    const listMap: Record<CatalogType, any[] | undefined> = {
      obligations: obligations,
      documents: documentTypes,
      installments: installmentTypes,
      taxes: taxes,
    };
    const prefix = prefixMap[type];
    const items = listMap[type] || [];
    let max = 0;
    items.forEach((it: any) => {
      const m = String(it.codigo || "").match(new RegExp(`^${prefix}-(\\d+)$`));
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > max) max = n;
      }
    });
    return `${prefix}-${String(max + 1).padStart(4, "0")}`;
  };

  const handleOpenDialog = (item?: any) => {
    if (item) {
      setEditingItem(item);
      setFormData({
        codigo: item.codigo || "",
        nome: item.nome || "",
        orgao: item.orgao || "federal",
        tipo: item.tipo || "federal",
        periodicidade: item.periodicidade || "mensal",
        departamento: item.departamento || "fiscal",
        descricao: item.descricao || "",
        validade_meses: item.validade_meses?.toString() || "",
        tipo_debito: item.tipo_debito || "",
        vencimento_padrao: item.vencimento_padrao?.toString() || "",
        ativo: item.ativo ?? true,
      });
    } else {
      resetForm();
      setFormData((prev) => ({ ...prev, codigo: generateAutoCode(activeTab) }));
    }
    setIsDialogOpen(true);
  };

  const handleSave = () => {
    if (!formData.codigo || !formData.nome) {
      toast.error("Código e Nome são obrigatórios");
      return;
    }

    let data: any = {
      codigo: formData.codigo.toUpperCase(),
      nome: formData.nome,
      ativo: formData.ativo,
    };

    if (formData.descricao) data.descricao = formData.descricao;

    // Type-specific fields (cada tabela tem colunas diferentes)
    if (activeTab === "obligations") {
      data.departamento = formData.departamento;
      data.periodicidade = formData.periodicidade;
      if (formData.vencimento_padrao) data.vencimento_padrao = parseInt(formData.vencimento_padrao);
    } else if (activeTab === "documents") {
      data.orgao = formData.orgao;
      data.departamento = formData.departamento;
      data.periodicidade = formData.periodicidade;
      if (formData.validade_meses) data.validade_meses = parseInt(formData.validade_meses);
    } else if (activeTab === "installments") {
      data.orgao = formData.orgao;
      data.tipo_debito = formData.tipo_debito || formData.codigo.toLowerCase();
    } else if (activeTab === "taxes") {
      // tax_catalog não possui 'orgao' nem 'departamento'. Usa 'tipo'
      data.tipo = formData.tipo;
      data.periodicidade = formData.periodicidade;
      if (formData.vencimento_padrao) data.vencimento_padrao = parseInt(formData.vencimento_padrao);
    }

    saveMutation.mutate({
      type: activeTab,
      data,
      id: editingItem?.id,
    });
  };

  const renderTable = (items: any[] | undefined, isLoading: boolean, type: CatalogType) => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      );
    }

    if (!items || items.length === 0) {
      return (
        <div className="text-center py-8 text-muted-foreground">
          Nenhum item cadastrado
        </div>
      );
    }

    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Nome</TableHead>
            <TableHead>{type === "taxes" ? "Tipo" : "Órgão"}</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell className="font-mono text-sm">{item.codigo}</TableCell>
              <TableCell className="font-medium">{item.nome}</TableCell>
              <TableCell>
                <Badge variant="outline">
                  {type === "taxes"
                    ? item.tipo || "-"
                    : ORGAO_LABELS[item.orgao] || item.orgao || "-"}
                </Badge>
              </TableCell>
              <TableCell>
                <Badge variant={item.ativo ? "default" : "secondary"}>
                  {item.ativo ? "Ativo" : "Inativo"}
                </Badge>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleOpenDialog(item)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {type === "obligations" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setSelectedObligation({ id: item.id, nome: item.nome });
                        setSubtasksDialogOpen(true);
                      }}
                      title="Gerenciar Subobrigações"
                    >
                      <ListTree className="h-4 w-4 text-blue-500" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      if (confirm("Deseja remover este item?")) {
                        deleteMutation.mutate({ type, id: item.id });
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  };

  const getDialogTitle = () => {
    const titles: Record<CatalogType, string> = {
      obligations: "Obrigação Acessória",
      documents: "Tipo de Documento",
      installments: "Tipo de Parcelamento",
      taxes: "Imposto",
    };
    return `${editingItem ? "Editar" : "Novo"} ${titles[activeTab]}`;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Catálogos do Sistema</CardTitle>
        <CardDescription>
          Gerencie os modelos padrão de obrigações, documentos, parcelamentos e impostos
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as CatalogType)}>
          <div className="flex items-center justify-between mb-4">
            <TabsList className="overflow-x-auto">
              <TabsTrigger value="obligations" className="gap-2">
                <FileCheck className="h-4 w-4" />
                <span className="hidden sm:inline">Obrigações</span>
              </TabsTrigger>
              <TabsTrigger value="documents" className="gap-2">
                <FileText className="h-4 w-4" />
                <span className="hidden sm:inline">Documentos</span>
              </TabsTrigger>
              <TabsTrigger value="installments" className="gap-2">
                <CreditCard className="h-4 w-4" />
                <span className="hidden sm:inline">Parcelamentos</span>
              </TabsTrigger>
              <TabsTrigger value="taxes" className="gap-2">
                <Receipt className="h-4 w-4" />
                <span className="hidden sm:inline">Impostos</span>
              </TabsTrigger>
            </TabsList>
            <Button size="sm" className="btn-gold" onClick={() => handleOpenDialog()}>
              <Plus className="h-4 w-4 mr-2" />
              Novo
            </Button>
          </div>

          <TabsContent value="obligations">
            {renderTable(obligations, loadingObligations, "obligations")}
          </TabsContent>

          <TabsContent value="documents">
            {renderTable(documentTypes, loadingDocuments, "documents")}
          </TabsContent>

          <TabsContent value="installments">
            {renderTable(installmentTypes, loadingInstallments, "installments")}
          </TabsContent>

          <TabsContent value="taxes">
            {renderTable(taxes, loadingTaxes, "taxes")}
          </TabsContent>
        </Tabs>

        <SubtasksManagerDialog
          open={subtasksDialogOpen}
          onOpenChange={setSubtasksDialogOpen}
          obligationId={selectedObligation?.id || null}
          obligationName={selectedObligation?.nome || null}
        />

        {/* Add/Edit Dialog */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{getDialogTitle()}</DialogTitle>
              <DialogDescription>
                Preencha os dados do item. Campos com * são obrigatórios.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Código *</Label>
                  <Input
                    value={formData.codigo}
                    readOnly
                    disabled
                    placeholder="Gerado automaticamente"
                    className="uppercase bg-muted/40"
                  />
                  {!editingItem && (
                    <p className="text-xs text-muted-foreground">
                      Código gerado automaticamente
                    </p>
                  )}
                </div>
                {(activeTab === "documents" || activeTab === "installments") && (
                  <div className="space-y-2">
                    <Label>Órgão *</Label>
                    <Select
                      value={formData.orgao}
                      onValueChange={(v) => setFormData({ ...formData, orgao: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="federal">Federal</SelectItem>
                        <SelectItem value="estadual">Estadual</SelectItem>
                        <SelectItem value="municipal">Municipal</SelectItem>
                        {activeTab === "documents" && (
                          <SelectItem value="outro">Outro</SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {activeTab === "taxes" && (
                  <div className="space-y-2">
                    <Label>Tipo *</Label>
                    <Select
                      value={formData.tipo}
                      onValueChange={(v) => setFormData({ ...formData, tipo: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="federal">Federal</SelectItem>
                        <SelectItem value="estadual">Estadual</SelectItem>
                        <SelectItem value="municipal">Municipal</SelectItem>
                        <SelectItem value="folha">Folha</SelectItem>
                        <SelectItem value="outro">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label>Nome *</Label>
                <Input
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                  placeholder="Nome completo"
                />
              </div>

              {(activeTab === "obligations" || activeTab === "documents") && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Departamento</Label>
                    <Select
                      value={formData.departamento}
                      onValueChange={(v) => setFormData({ ...formData, departamento: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fiscal">Fiscal</SelectItem>
                        <SelectItem value="dp">Dept. Pessoal</SelectItem>
                        <SelectItem value="contabil">Contábil</SelectItem>
                        <SelectItem value="processual">Processual</SelectItem>
                        <SelectItem value="financeiro">Financeiro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Periodicidade</Label>
                    <Select
                      value={formData.periodicidade}
                      onValueChange={(v) => setFormData({ ...formData, periodicidade: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mensal">Mensal</SelectItem>
                        <SelectItem value="trimestral">Trimestral</SelectItem>
                        <SelectItem value="anual">Anual</SelectItem>
                        <SelectItem value="eventual">Eventual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {activeTab === "taxes" && (
                <div className="space-y-2">
                  <Label>Periodicidade</Label>
                  <Select
                    value={formData.periodicidade}
                    onValueChange={(v) => setFormData({ ...formData, periodicidade: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mensal">Mensal</SelectItem>
                      <SelectItem value="trimestral">Trimestral</SelectItem>
                      <SelectItem value="anual">Anual</SelectItem>
                      <SelectItem value="eventual">Eventual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {activeTab === "documents" && (
                <div className="space-y-2">
                  <Label>Validade (meses)</Label>
                  <Input
                    type="number"
                    value={formData.validade_meses}
                    onChange={(e) => setFormData({ ...formData, validade_meses: e.target.value })}
                    placeholder="Ex: 6"
                  />
                </div>
              )}

              {activeTab === "installments" && (
                <div className="space-y-2">
                  <Label>Tipo de Débito</Label>
                  <Input
                    value={formData.tipo_debito}
                    onChange={(e) => setFormData({ ...formData, tipo_debito: e.target.value })}
                    placeholder="Ex: previdenciario"
                  />
                </div>
              )}

              {(activeTab === "obligations" || activeTab === "taxes") && (
                <div className="space-y-2">
                  <Label>Dia de Vencimento Padrão</Label>
                  <Input
                    type="number"
                    min="1"
                    max="31"
                    value={formData.vencimento_padrao}
                    onChange={(e) => setFormData({ ...formData, vencimento_padrao: e.target.value })}
                    placeholder="Ex: 20"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea
                  value={formData.descricao}
                  onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                  placeholder="Descrição opcional..."
                  rows={2}
                />
              </div>

              <div className="flex items-center justify-between">
                <Label>Status Ativo</Label>
                <Switch
                  checked={formData.ativo}
                  onCheckedChange={(checked) => setFormData({ ...formData, ativo: checked })}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancelar
              </Button>
              <Button className="btn-gold" onClick={handleSave} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                Salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
