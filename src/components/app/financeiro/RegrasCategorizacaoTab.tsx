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
  Settings2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface Rule {
  id: string;
  termo_busca: string;
  categoria_id: string | null;
  tipo: string;
  prioridade: number;
  ativo: boolean;
  company_id: string;
  companies?: { razao_social: string } | null;
  financial_categories?: { nome: string } | null;
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
}

interface Company {
  id: string;
  razao_social: string;
}

const RegrasCategorizacaoTab = () => {
  const queryClient = useQueryClient();
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("RegrasCategorizacaoTab:searchTerm", "");
  const [filterCompany, setFilterCompany] = useState<string>("all");

  // Form state
  const [formTermoBusca, setFormTermoBusca] = useState("");
  const [formCategoriaId, setFormCategoriaId] = useState("");
  const [formTipo, setFormTipo] = useState<string>("despesa");
  const [formCondicaoTipo, setFormCondicaoTipo] = useState<string>("qualquer");
  const [formCondicaoMovimento, setFormCondicaoMovimento] = useState<string>("qualquer");
  const [formNaturezaContabil, setFormNaturezaContabil] = useState<string>("");
  const [formPrioridade, setFormPrioridade] = useState(0);
  const [formAtivo, setFormAtivo] = useState(true);
  const [formCompanyId, setFormCompanyId] = useState("");

  // Fetch all rules with joins
  const { data: rules = [], isLoading } = useQuery({
    queryKey: ["all-categorization-rules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_categorization_rules")
        .select("*, companies(razao_social), financial_categories(nome)")
        .order("prioridade", { ascending: false });

      if (error) throw error;
      return data as Rule[];
    },
  });

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ["financial-categories"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("*")
        .eq("ativo", true)
        .order("nome");

      if (error) throw error;
      return data as Category[];
    },
  });

  // Fetch companies for filter and form
  const { data: companies = [] } = useQuery({
    queryKey: ["companies-for-rules"],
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

  const resetForm = () => {
    setFormTermoBusca("");
    setFormCategoriaId("");
    setFormTipo("despesa");
    setFormCondicaoTipo("qualquer");
    setFormCondicaoMovimento("qualquer");
    setFormNaturezaContabil("");
    setFormPrioridade(0);
    setFormAtivo(true);
    setFormCompanyId("");
    setEditingRule(null);
    setIsCreating(false);
  };

  const startEditing = (rule: Rule) => {
    setEditingRule(rule);
    setFormTermoBusca(rule.termo_busca);
    setFormCategoriaId(rule.categoria_id || "");
    setFormTipo(rule.tipo);
    setFormCondicaoTipo((rule as any).condicao_tipo || "qualquer");
    setFormCondicaoMovimento((rule as any).condicao_movimento || "qualquer");
    setFormNaturezaContabil((rule as any).natureza_contabil || "");
    setFormPrioridade(rule.prioridade);
    setFormAtivo(rule.ativo);
    setFormCompanyId(rule.company_id);
    setIsCreating(false);
  };

  const startCreating = () => {
    resetForm();
    setIsCreating(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const category = categories.find(c => c.id === formCategoriaId);

      const ruleData = {
        company_id: formCompanyId,
        termo_busca: formTermoBusca.trim(),
        categoria_id: formCategoriaId || null,
        tipo: category?.tipo || formTipo,
        condicao_tipo: formCondicaoTipo,
        condicao_movimento: formCondicaoMovimento,
        natureza_contabil: formNaturezaContabil || null,
        prioridade: formPrioridade,
        ativo: formAtivo,
      };

      if (editingRule) {
        const { error } = await supabase
          .from("company_categorization_rules")
          .update(ruleData)
          .eq("id", editingRule.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("company_categorization_rules")
          .insert(ruleData);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-categorization-rules"] });
      toast.success(editingRule ? "Regra atualizada!" : "Regra criada!");
      resetForm();
    },
    onError: (error) => {
      console.error("Error saving rule:", error);
      toast.error("Erro ao salvar regra");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("company_categorization_rules")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-categorization-rules"] });
      toast.success("Regra excluída!");
      setDeleteConfirm(null);
    },
    onError: (error) => {
      console.error("Error deleting rule:", error);
      toast.error("Erro ao excluir regra");
    },
  });

  const filteredRules = rules.filter((rule) => {
    const matchesSearch = rule.termo_busca.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCompany = filterCompany === "all" || rule.company_id === filterCompany;
    return matchesSearch && matchesCompany;
  });

  const getCompanyName = (rule: Rule) => {
    const c = rule.companies;
    if (!c) return "—";
    return Array.isArray(c) ? (c as any)[0]?.razao_social : c.razao_social;
  };

  const getCategoryName = (rule: Rule) => {
    const fc = rule.financial_categories;
    if (!fc) return "—";
    return Array.isArray(fc) ? (fc as any)[0]?.nome : fc.nome;
  };

  // Unique companies that have rules
  const companiesWithRules = Array.from(
    new Set(rules.map(r => r.company_id))
  );

  return (
    <div className="space-y-4">
      {/* Form for creating/editing */}
      {(isCreating || editingRule) && (
        <div className="border rounded-lg p-4 bg-muted/50 space-y-4">
          <h4 className="font-medium flex items-center gap-2">
            <Settings2 className="h-4 w-4" />
            {editingRule ? "Editar Regra" : "Nova Regra"}
          </h4>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Empresa *</Label>
              <Select value={formCompanyId} onValueChange={setFormCompanyId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar empresa..." />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.razao_social}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Termo de Busca *</Label>
              <Input
                placeholder="Ex: ENEL, COELCE, Energia"
                value={formTermoBusca}
                onChange={(e) => setFormTermoBusca(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Texto buscado na descrição da transação
              </p>
            </div>
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={formCategoriaId} onValueChange={setFormCategoriaId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar categoria..." />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      <span className={cat.tipo === "receita" ? "text-green-600" : "text-red-600"}>
                        {cat.nome}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Condição: Tipo contábil</Label>
              <Select value={formCondicaoTipo} onValueChange={setFormCondicaoTipo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="qualquer">Qualquer tipo</SelectItem>
                  <SelectItem value="receita">Somente Receita</SelectItem>
                  <SelectItem value="despesa">Somente Despesa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Condição: Movimento</Label>
              <Select value={formCondicaoMovimento} onValueChange={setFormCondicaoMovimento}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="qualquer">Qualquer movimento</SelectItem>
                  <SelectItem value="entrada">Somente Entrada (valor positivo)</SelectItem>
                  <SelectItem value="saida">Somente Saída (valor negativo)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Classificar como (tipo)</Label>
              <Select value={formTipo} onValueChange={setFormTipo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="receita">Receita</SelectItem>
                  <SelectItem value="despesa">Despesa</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Natureza contábil</Label>
              <Select value={formNaturezaContabil} onValueChange={setFormNaturezaContabil}>
                <SelectTrigger>
                  <SelectValue placeholder="Operacional (padrão)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="operacional">Operacional</SelectItem>
                  <SelectItem value="transferencia">Transferência entre contas</SelectItem>
                  <SelectItem value="emprestimo">Empréstimo</SelectItem>
                  <SelectItem value="reembolso">Reembolso</SelectItem>
                  <SelectItem value="aporte_retirada">Aporte / Retirada de sócios</SelectItem>
                  <SelectItem value="devolucao">Devolução</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Nem toda entrada é receita — use para classificar transferências, empréstimos, etc.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="categorization-rule-priority">Prioridade</Label>
              <Input
                id="categorization-rule-priority"
                type="number"
                min={0}
                step={1}
                value={formPrioridade}
                onChange={(event) => setFormPrioridade(Math.max(0, Number.parseInt(event.target.value, 10) || 0))}
              />
              <p className="text-xs text-muted-foreground">
                Quanto maior o número, primeiro a regra será aplicada.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch checked={formAtivo} onCheckedChange={setFormAtivo} />
              <Label>Ativa</Label>
            </div>
            <div className="flex-1" />
            <Button variant="outline" onClick={resetForm}>
              <X className="h-4 w-4 mr-2" />
              Cancelar
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!formTermoBusca.trim() || !formCompanyId || saveMutation.isPending}
            >
              <Save className="h-4 w-4 mr-2" />
              {saveMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>
      )}

      {/* Filters bar */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar regras por termo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filterCompany} onValueChange={setFilterCompany}>
          <SelectTrigger className="w-[250px]">
            <SelectValue placeholder="Filtrar por empresa" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as empresas</SelectItem>
            {companies
              .filter(c => companiesWithRules.includes(c.id))
              .map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.razao_social}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        {!isCreating && !editingRule && (
          <Button onClick={startCreating}>
            <Plus className="h-4 w-4 mr-2" />
            Nova Regra
          </Button>
        )}
      </div>

      {/* Rules list */}
      <ScrollArea className="h-[400px] border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Empresa</TableHead>
              <TableHead>Termo</TableHead>
              <TableHead>Condições</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Natureza</TableHead>
              <TableHead className="w-16">Prior.</TableHead>
              <TableHead className="w-16">Status</TableHead>
              <TableHead className="w-20">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground">
                  Carregando...
                </TableCell>
              </TableRow>
            ) : filteredRules.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground">
                  {searchTerm || filterCompany !== "all"
                    ? "Nenhuma regra encontrada"
                    : "Nenhuma regra cadastrada"}
                </TableCell>
              </TableRow>
            ) : (
              filteredRules.map((rule) => (
                <TableRow key={rule.id}>
                  <TableCell className="text-sm max-w-[200px] truncate">
                    {getCompanyName(rule)}
                  </TableCell>
                  <TableCell className="font-medium text-xs">{rule.termo_busca}</TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5 text-[10px] text-muted-foreground">
                      {(rule as any).condicao_tipo !== 'qualquer' && (
                        <span>{(rule as any).condicao_tipo === 'receita' ? '📥 Receita' : '📤 Despesa'}</span>
                      )}
                      {(rule as any).condicao_movimento !== 'qualquer' && (
                        <span>{(rule as any).condicao_movimento === 'entrada' ? '⬆ Entrada' : '⬇ Saída'}</span>
                      )}
                      {(rule as any).condicao_tipo === 'qualquer' && ((rule as any).condicao_movimento === 'qualquer' || !(rule as any).condicao_movimento) && (
                        <span>🔄 Qualquer</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">{getCategoryName(rule)}</TableCell>
                  <TableCell>
                    <Badge variant={rule.tipo === "receita" ? "default" : "destructive"} className="text-[10px]">
                      {rule.tipo}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-[10px] text-muted-foreground">
                    {(rule as any).natureza_contabil ? {
                      operacional: 'Operacional',
                      transferencia: 'Transferência',
                      emprestimo: 'Empréstimo',
                      reembolso: 'Reembolso',
                      aporte_retirada: 'Aporte/Retirada',
                      devolucao: 'Devolução',
                    }[(rule as any).natureza_contabil] || '—' : '—'}
                  </TableCell>
                  <TableCell>{rule.prioridade}</TableCell>
                  <TableCell>
                    <Badge variant={rule.ativo ? "default" : "secondary"}>
                      {rule.ativo ? "Ativa" : "Inativa"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => startEditing(rule)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteConfirm(rule.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </ScrollArea>

      <p className="text-sm text-muted-foreground">
        💡 As regras são aplicadas antes da análise por IA. Transações que correspondem a uma regra
        receberão 100% de confiança na categorização.
      </p>

      <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Regra</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir esta regra? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteConfirm && deleteMutation.mutate(deleteConfirm)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default RegrasCategorizacaoTab;
