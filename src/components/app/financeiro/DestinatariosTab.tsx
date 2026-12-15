import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Save,
  X,
  User,
  Building2,
  ChevronDown,
  ChevronRight,
  Tag,
  GripVertical,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Recipient {
  id: string;
  company_id: string;
  nome: string;
  documento: string | null;
  tipo: string;
  termos_busca: string[];
  ativo: boolean;
  observacao: string | null;
  companies?: { razao_social: string } | null;
}

interface Subcategory {
  id: string;
  recipient_id: string;
  nome: string;
  categoria_id: string | null;
  descricao: string | null;
  cor: string | null;
  ordem: number;
  ativo: boolean;
  financial_categories?: { nome: string } | null;
}

interface FinancialCategory {
  id: string;
  nome: string;
  tipo: string;
}

interface Company {
  id: string;
  razao_social: string;
}

const COLORS = [
  { name: "blue", class: "bg-blue-500" },
  { name: "green", class: "bg-green-500" },
  { name: "red", class: "bg-red-500" },
  { name: "yellow", class: "bg-yellow-500" },
  { name: "purple", class: "bg-purple-500" },
  { name: "orange", class: "bg-orange-500" },
  { name: "pink", class: "bg-pink-500" },
  { name: "cyan", class: "bg-cyan-500" },
  { name: "gray", class: "bg-gray-500" },
];

const getColorClass = (c: string | null) => COLORS.find(x => x.name === c)?.class || "bg-gray-500";

const DestinatariosTab = () => {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = usePersistentFilter("DestinatariosTab:searchTerm", "");
  const [filterCompany, setFilterCompany] = useState("all");
  const [expandedRecipient, setExpandedRecipient] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRecipient, setEditingRecipient] = useState<Recipient | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Subcategory dialog
  const [isSubDialogOpen, setIsSubDialogOpen] = useState(false);
  const [editingSubcategory, setEditingSubcategory] = useState<Subcategory | null>(null);
  const [subRecipientId, setSubRecipientId] = useState<string | null>(null);
  const [deleteSubConfirm, setDeleteSubConfirm] = useState<string | null>(null);

  // Recipient form
  const [formNome, setFormNome] = useState("");
  const [formDocumento, setFormDocumento] = useState("");
  const [formTipo, setFormTipo] = useState("pessoa_fisica");
  const [formTermos, setFormTermos] = useState("");
  const [formCompanyId, setFormCompanyId] = useState("");
  const [formAtivo, setFormAtivo] = useState(true);
  const [formObservacao, setFormObservacao] = useState("");

  // Subcategory form
  const [subNome, setSubNome] = useState("");
  const [subCategoriaId, setSubCategoriaId] = useState("");
  const [subDescricao, setSubDescricao] = useState("");
  const [subCor, setSubCor] = useState("blue");
  const [subAtivo, setSubAtivo] = useState(true);

  // Fetch recipients
  const { data: recipients = [], isLoading } = useQuery({
    queryKey: ["payment-recipients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_recipients")
        .select("*, companies(razao_social)")
        .order("nome");
      if (error) throw error;
      return data as Recipient[];
    },
  });

  // Fetch subcategories for expanded recipient
  const { data: subcategories = [] } = useQuery({
    queryKey: ["recipient-subcategories", expandedRecipient],
    queryFn: async () => {
      if (!expandedRecipient) return [];
      const { data, error } = await supabase
        .from("recipient_subcategories")
        .select("*, financial_categories(nome)")
        .eq("recipient_id", expandedRecipient)
        .order("ordem");
      if (error) throw error;
      return data as Subcategory[];
    },
    enabled: !!expandedRecipient,
  });

  // Fetch companies and categories
  const { data: companies = [] } = useQuery({
    queryKey: ["companies-for-recipients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, razao_social")
        .eq("status", "ativo")
        .order("razao_social");
      if (error) throw error;
      return data as Company[];
    },
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data as FinancialCategory[];
    },
  });

  // --- Recipient CRUD ---
  const resetRecipientForm = () => {
    setFormNome(""); setFormDocumento(""); setFormTipo("pessoa_fisica");
    setFormTermos(""); setFormCompanyId(""); setFormAtivo(true); setFormObservacao("");
    setEditingRecipient(null);
    setIsDialogOpen(false);
  };

  const openRecipientDialog = (r?: Recipient) => {
    if (r) {
      setEditingRecipient(r);
      setFormNome(r.nome);
      setFormDocumento(r.documento || "");
      setFormTipo(r.tipo);
      setFormTermos(r.termos_busca.join(", "));
      setFormCompanyId(r.company_id);
      setFormAtivo(r.ativo);
      setFormObservacao(r.observacao || "");
    } else {
      setEditingRecipient(null);
      setFormNome(""); setFormDocumento(""); setFormTipo("pessoa_fisica");
      setFormTermos(""); setFormCompanyId(""); setFormAtivo(true); setFormObservacao("");
    }
    setIsDialogOpen(true);
  };

  const saveRecipientMutation = useMutation({
    mutationFn: async () => {
      const termos = formTermos.split(",").map(t => t.trim()).filter(Boolean);
      const data = {
        nome: formNome.trim(),
        documento: formDocumento.trim() || null,
        tipo: formTipo,
        termos_busca: termos,
        company_id: formCompanyId,
        ativo: formAtivo,
        observacao: formObservacao.trim() || null,
      };

      if (editingRecipient) {
        const { error } = await supabase.from("payment_recipients").update(data).eq("id", editingRecipient.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("payment_recipients").insert(data);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payment-recipients"] });
      toast.success(editingRecipient ? "Destinatário atualizado!" : "Destinatário criado!");
      resetRecipientForm();
    },
    onError: () => toast.error("Erro ao salvar destinatário"),
  });

  const deleteRecipientMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("payment_recipients").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payment-recipients"] });
      toast.success("Destinatário excluído!");
      setDeleteConfirm(null);
    },
    onError: () => toast.error("Erro ao excluir destinatário"),
  });

  // --- Subcategory CRUD ---
  const resetSubForm = () => {
    setSubNome(""); setSubCategoriaId(""); setSubDescricao(""); setSubCor("blue"); setSubAtivo(true);
    setEditingSubcategory(null);
    setIsSubDialogOpen(false);
  };

  const openSubDialog = (recipientId: string, sub?: Subcategory) => {
    setSubRecipientId(recipientId);
    if (sub) {
      setEditingSubcategory(sub);
      setSubNome(sub.nome);
      setSubCategoriaId(sub.categoria_id || "");
      setSubDescricao(sub.descricao || "");
      setSubCor(sub.cor || "blue");
      setSubAtivo(sub.ativo);
    } else {
      setEditingSubcategory(null);
      setSubNome(""); setSubCategoriaId(""); setSubDescricao(""); setSubCor("blue"); setSubAtivo(true);
    }
    setIsSubDialogOpen(true);
  };

  const saveSubMutation = useMutation({
    mutationFn: async () => {
      const data = {
        recipient_id: subRecipientId!,
        nome: subNome.trim(),
        categoria_id: subCategoriaId || null,
        descricao: subDescricao.trim() || null,
        cor: subCor,
        ativo: subAtivo,
        ordem: editingSubcategory?.ordem ?? subcategories.length,
      };

      if (editingSubcategory) {
        const { error } = await supabase.from("recipient_subcategories").update(data).eq("id", editingSubcategory.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("recipient_subcategories").insert(data);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recipient-subcategories", expandedRecipient] });
      toast.success(editingSubcategory ? "Subcategoria atualizada!" : "Subcategoria criada!");
      resetSubForm();
    },
    onError: () => toast.error("Erro ao salvar subcategoria"),
  });

  const deleteSubMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recipient_subcategories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recipient-subcategories", expandedRecipient] });
      toast.success("Subcategoria excluída!");
      setDeleteSubConfirm(null);
    },
    onError: () => toast.error("Erro ao excluir subcategoria"),
  });

  const getCompanyName = (r: Recipient) => {
    const c = r.companies;
    if (!c) return "—";
    return Array.isArray(c) ? (c as any)[0]?.razao_social : c.razao_social;
  };

  const filtered = recipients.filter(r => {
    const matchSearch = r.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.termos_busca.some(t => t.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchCompany = filterCompany === "all" || r.company_id === filterCompany;
    return matchSearch && matchCompany;
  });

  const companiesWithRecipients = Array.from(new Set(recipients.map(r => r.company_id)));

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar destinatários por nome ou termo..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filterCompany} onValueChange={setFilterCompany}>
          <SelectTrigger className="w-[250px]">
            <SelectValue placeholder="Filtrar por empresa" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as empresas</SelectItem>
            {companies.filter(c => companiesWithRecipients.includes(c.id)).map(c => (
              <SelectItem key={c.id} value={c.id}>{c.razao_social}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => openRecipientDialog()}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Destinatário
        </Button>
      </div>

      {/* Recipients list */}
      <ScrollArea className="h-[500px]">
        <div className="space-y-2">
          {isLoading ? (
            <p className="text-center text-muted-foreground py-8">Carregando...</p>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                {searchTerm || filterCompany !== "all"
                  ? "Nenhum destinatário encontrado"
                  : "Nenhum destinatário cadastrado. Clique em \"Novo Destinatário\" para começar."}
              </CardContent>
            </Card>
          ) : (
            filtered.map(r => {
              const isExpanded = expandedRecipient === r.id;
              return (
                <Card key={r.id} className="overflow-hidden">
                  <div
                    className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => setExpandedRecipient(isExpanded ? null : r.id)}
                  >
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      {r.tipo === "pessoa_juridica" ? (
                        <Building2 className="h-4 w-4 text-primary" />
                      ) : (
                        <User className="h-4 w-4 text-primary" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{r.nome}</span>
                        {!r.ativo && <Badge variant="secondary" className="text-xs">Inativo</Badge>}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                        <span className="truncate">{getCompanyName(r)}</span>
                        {r.documento && <span>• {r.documento}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap justify-end max-w-[300px]">
                      {r.termos_busca.slice(0, 3).map((t, i) => (
                        <Badge key={i} variant="outline" className="text-xs">{t}</Badge>
                      ))}
                      {r.termos_busca.length > 3 && (
                        <Badge variant="outline" className="text-xs">+{r.termos_busca.length - 3}</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={e => { e.stopPropagation(); openRecipientDialog(r); }}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={e => { e.stopPropagation(); setDeleteConfirm(r.id); }}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                      {isExpanded ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    </div>
                  </div>

                  {/* Subcategories */}
                  {isExpanded && (
                    <div className="border-t bg-muted/30 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-medium flex items-center gap-2">
                          <Tag className="h-4 w-4" />
                          Subcategorias de Gastos
                        </h4>
                        <Button size="sm" variant="outline" onClick={() => openSubDialog(r.id)}>
                          <Plus className="h-3 w-3 mr-1" />
                          Subcategoria
                        </Button>
                      </div>

                      {subcategories.length === 0 ? (
                        <p className="text-sm text-muted-foreground text-center py-4">
                          Nenhuma subcategoria. Adicione subcategorias como Salário, Reembolso, Metas etc.
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {subcategories.map(sub => {
                            const fc = sub.financial_categories;
                            const catNome = fc ? (Array.isArray(fc) ? (fc as any)[0]?.nome : fc.nome) : null;
                            return (
                              <div key={sub.id} className="flex items-center gap-3 p-2 rounded-md hover:bg-background transition-colors">
                                <div className={`w-3 h-3 rounded-full ${getColorClass(sub.cor)} shrink-0`} />
                                <span className="font-medium text-sm flex-1">{sub.nome}</span>
                                {catNome && <Badge variant="outline" className="text-xs">{catNome}</Badge>}
                                {sub.descricao && <span className="text-xs text-muted-foreground truncate max-w-[200px]">{sub.descricao}</span>}
                                {!sub.ativo && <Badge variant="secondary" className="text-xs">Inativo</Badge>}
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openSubDialog(r.id, sub)}>
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleteSubConfirm(sub.id)}>
                                  <Trash2 className="h-3 w-3 text-destructive" />
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </ScrollArea>

      <p className="text-sm text-muted-foreground">
        💡 Vincule termos de busca ao destinatário (ex: nome, CPF) para que o sistema identifique automaticamente os pagamentos no extrato e distribua nas subcategorias.
      </p>

      {/* Recipient Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={v => { if (!v) resetRecipientForm(); }}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingRecipient ? "Editar Destinatário" : "Novo Destinatário"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Empresa *</Label>
                <Select value={formCompanyId} onValueChange={setFormCompanyId}>
                  <SelectTrigger><SelectValue placeholder="Selecionar..." /></SelectTrigger>
                  <SelectContent>
                    {companies.map(c => <SelectItem key={c.id} value={c.id}>{c.razao_social}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={formTipo} onValueChange={setFormTipo}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pessoa_fisica">Pessoa Física</SelectItem>
                    <SelectItem value="pessoa_juridica">Pessoa Jurídica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Nome *</Label>
              <Input value={formNome} onChange={e => setFormNome(e.target.value)} placeholder="Nome do destinatário" />
            </div>
            <div className="space-y-2">
              <Label>CPF/CNPJ</Label>
              <Input value={formDocumento} onChange={e => setFormDocumento(e.target.value)} placeholder="Documento (opcional)" />
            </div>
            <div className="space-y-2">
              <Label>Termos de Busca *</Label>
              <Input value={formTermos} onChange={e => setFormTermos(e.target.value)} placeholder="Ex: FELYPE, 12345678900 (separados por vírgula)" />
              <p className="text-xs text-muted-foreground">Textos que identificam este destinatário no extrato bancário</p>
            </div>
            <div className="space-y-2">
              <Label>Observação</Label>
              <Textarea value={formObservacao} onChange={e => setFormObservacao(e.target.value)} placeholder="Notas sobre este destinatário..." rows={2} />
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={formAtivo} onCheckedChange={setFormAtivo} />
              <Label>Ativo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetRecipientForm}>Cancelar</Button>
            <Button onClick={() => saveRecipientMutation.mutate()} disabled={!formNome.trim() || !formCompanyId || saveRecipientMutation.isPending}>
              <Save className="h-4 w-4 mr-2" />
              {saveRecipientMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Subcategory Dialog */}
      <Dialog open={isSubDialogOpen} onOpenChange={v => { if (!v) resetSubForm(); }}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>{editingSubcategory ? "Editar Subcategoria" : "Nova Subcategoria"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome *</Label>
              <Input value={subNome} onChange={e => setSubNome(e.target.value)} placeholder="Ex: Salário, Reembolso, Metas" />
            </div>
            <div className="space-y-2">
              <Label>Categoria Financeira</Label>
              <Select value={subCategoriaId} onValueChange={setSubCategoriaId}>
                <SelectTrigger><SelectValue placeholder="Vincular a uma categoria..." /></SelectTrigger>
                <SelectContent>
                  {categories.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      <span className={c.tipo === "receita" ? "text-green-600" : "text-red-600"}>{c.nome}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Opcional: vincule a uma categoria para categorização automática</p>
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={subDescricao} onChange={e => setSubDescricao(e.target.value)} placeholder="Descrição (opcional)" />
            </div>
            <div className="space-y-2">
              <Label>Cor</Label>
              <div className="flex gap-2">
                {COLORS.map(c => (
                  <button key={c.name} type="button" className={`w-7 h-7 rounded-full ${c.class} ${subCor === c.name ? "ring-2 ring-offset-2 ring-primary" : ""}`} onClick={() => setSubCor(c.name)} />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={subAtivo} onCheckedChange={setSubAtivo} />
              <Label>Ativa</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={resetSubForm}>Cancelar</Button>
            <Button onClick={() => saveSubMutation.mutate()} disabled={!subNome.trim() || saveSubMutation.isPending}>
              <Save className="h-4 w-4 mr-2" />
              {saveSubMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Recipient Confirm */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Destinatário</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza? Todas as subcategorias vinculadas serão excluídas também.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteConfirm && deleteRecipientMutation.mutate(deleteConfirm)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Subcategory Confirm */}
      <AlertDialog open={!!deleteSubConfirm} onOpenChange={() => setDeleteSubConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Subcategoria</AlertDialogTitle>
            <AlertDialogDescription>Tem certeza que deseja excluir esta subcategoria?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteSubConfirm && deleteSubMutation.mutate(deleteSubConfirm)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DestinatariosTab;
