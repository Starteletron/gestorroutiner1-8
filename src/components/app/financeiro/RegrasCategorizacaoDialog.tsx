import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Settings2,
  Search,
  Save,
  X,
  ListChecks,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

interface RegrasCategorizacaoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyName: string;
  prefilledTermo?: string;
  prefilledTermos?: string[];
}

interface Rule {
  id: string;
  termo_busca: string;
  categoria_id: string | null;
  tipo: string;
  prioridade: number;
  ativo: boolean;
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
}

const RegrasCategorizacaoDialog = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  prefilledTermo = "",
  prefilledTermos,
}: RegrasCategorizacaoDialogProps) => {
  const queryClient = useQueryClient();
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isBatchCreating, setIsBatchCreating] = useState(false);
  const [batchTermos, setBatchTermos] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = usePersistentFilter("RegrasCategorizacaoDialog:searchTerm", "");
  
  // Form state
  const [formTermoBusca, setFormTermoBusca] = useState("");
  const [formCategoriaId, setFormCategoriaId] = useState("");
  const [formTipo, setFormTipo] = useState<string>("despesa");
  const [formCondicaoTipo, setFormCondicaoTipo] = useState<string>("qualquer");
  const [formCondicaoMovimento, setFormCondicaoMovimento] = useState<string>("qualquer");
  const [formCondicaoValor, setFormCondicaoValor] = useState<string>("qualquer");
  const [formValorMin, setFormValorMin] = useState<string>("");
  const [formValorMax, setFormValorMax] = useState<string>("");
  const [formNaturezaContabil, setFormNaturezaContabil] = useState<string>("");
  const [formPrioridade, setFormPrioridade] = useState(0);
  const [formAtivo, setFormAtivo] = useState(true);
  const [formSemVinculo, setFormSemVinculo] = useState(false);

  // Auto-open create form when prefilledTermo is provided
  useEffect(() => {
    if (open && prefilledTermo && !prefilledTermos?.length) {
      setIsCreating(true);
      setIsBatchCreating(false);
      setFormTermoBusca(prefilledTermo);
      setEditingRule(null);
    }
  }, [open, prefilledTermo]);

  // Auto-open batch create when prefilledTermos is provided
  useEffect(() => {
    if (open && prefilledTermos && prefilledTermos.length > 0) {
      setIsBatchCreating(true);
      setIsCreating(false);
      setBatchTermos([...prefilledTermos]);
      setEditingRule(null);
    }
  }, [open, prefilledTermos]);

  // Fetch rules
  const { data: rules = [], isLoading } = useQuery({
    queryKey: ["categorization-rules", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_categorization_rules")
        .select("*")
        .eq("company_id", companyId)
        .order("prioridade", { ascending: false });

      if (error) throw error;
      return data as Rule[];
    },
    enabled: open,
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
    enabled: open,
  });

  const resetForm = () => {
    setFormTermoBusca("");
    setFormCategoriaId("");
    setFormTipo("despesa");
    setFormCondicaoTipo("qualquer");
    setFormCondicaoMovimento("qualquer");
    setFormCondicaoValor("qualquer");
    setFormValorMin("");
    setFormValorMax("");
    setFormNaturezaContabil("");
    setFormPrioridade(0);
    setFormAtivo(true);
    setFormSemVinculo(false);
    setEditingRule(null);
    setIsCreating(false);
    setIsBatchCreating(false);
    setBatchTermos([]);
  };

  const startEditing = (rule: Rule) => {
    setEditingRule(rule);
    setFormTermoBusca(rule.termo_busca);
    setFormCategoriaId(rule.categoria_id || "");
    setFormTipo(rule.tipo);
    setFormCondicaoTipo((rule as any).condicao_tipo || "qualquer");
    setFormCondicaoMovimento((rule as any).condicao_movimento || "qualquer");
    setFormCondicaoValor((rule as any).condicao_valor || "qualquer");
    setFormValorMin((rule as any).valor_min != null ? String((rule as any).valor_min) : "");
    setFormValorMax((rule as any).valor_max != null ? String((rule as any).valor_max) : "");
    setFormNaturezaContabil((rule as any).natureza_contabil || "");
    setFormPrioridade(rule.prioridade);
    setFormAtivo(rule.ativo);
    setFormSemVinculo((rule as any).sem_vinculo || false);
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
        company_id: companyId,
        termo_busca: formTermoBusca.trim(),
        categoria_id: formCategoriaId || null,
        tipo: formTipo,
        condicao_tipo: formCondicaoTipo,
        condicao_movimento: formCondicaoMovimento,
        condicao_valor: formCondicaoValor,
        valor_min: formCondicaoValor !== 'qualquer' && formValorMin ? parseFloat(formValorMin) : null,
        valor_max: formCondicaoValor === 'entre' && formValorMax ? parseFloat(formValorMax) : null,
        natureza_contabil: formNaturezaContabil || null,
        prioridade: formPrioridade,
        ativo: formAtivo,
        sem_vinculo: formSemVinculo,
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
      queryClient.invalidateQueries({ queryKey: ["categorization-rules", companyId] });
      toast.success(editingRule ? "Regra atualizada!" : "Regra criada!");
      resetForm();
    },
    onError: (error) => {
      console.error("Error saving rule:", error);
      toast.error("Erro ao salvar regra");
    },
  });

  // Batch save mutation - creates one rule per termo
  const batchSaveMutation = useMutation({
    mutationFn: async () => {
      const validTermos = batchTermos.filter(t => t.trim());
      if (validTermos.length === 0) throw new Error("Nenhum termo válido");
      
      const rules = validTermos.map(termo => ({
        company_id: companyId,
        termo_busca: termo.trim(),
        categoria_id: formCategoriaId || null,
        tipo: formTipo,
        condicao_tipo: formCondicaoTipo,
        condicao_movimento: formCondicaoMovimento,
        condicao_valor: formCondicaoValor,
        valor_min: formCondicaoValor !== 'qualquer' && formValorMin ? parseFloat(formValorMin) : null,
        valor_max: formCondicaoValor === 'entre' && formValorMax ? parseFloat(formValorMax) : null,
        natureza_contabil: formNaturezaContabil || null,
        prioridade: formPrioridade,
        ativo: formAtivo,
        sem_vinculo: formSemVinculo,
      }));

      const { error } = await supabase
        .from("company_categorization_rules")
        .insert(rules);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categorization-rules", companyId] });
      const count = batchTermos.filter(t => t.trim()).length;
      toast.success(`${count} regra${count !== 1 ? "s" : ""} criada${count !== 1 ? "s" : ""}!`);
      resetForm();
    },
    onError: (error) => {
      console.error("Error saving batch rules:", error);
      toast.error("Erro ao salvar regras em lote");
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
      queryClient.invalidateQueries({ queryKey: ["categorization-rules", companyId] });
      toast.success("Regra excluída!");
      setDeleteConfirm(null);
    },
    onError: (error) => {
      console.error("Error deleting rule:", error);
      toast.error("Erro ao excluir regra");
    },
  });

  const filteredRules = rules.filter(
    (rule) =>
      rule.termo_busca.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getCategoryName = (categoryId: string | null) => {
    if (!categoryId) return "—";
    return categories.find((c) => c.id === categoryId)?.nome || "—";
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="h-5 w-5" />
              Regras de Categorização Automática
            </DialogTitle>
            <DialogDescription>
              Configure regras para categorizar automaticamente transações de {companyName}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Form for creating/editing */}
            {(isCreating || editingRule) && (
              <div className="border rounded-lg p-4 bg-muted/50 space-y-4">
                <h4 className="font-medium">
                  {editingRule ? "Editar Regra" : "Nova Regra"}
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Termo de Busca *</Label>
                    <Input
                      placeholder="Ex: ENEL, COELCE, Energia"
                      value={formTermoBusca}
                      onChange={(e) => setFormTermoBusca(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Texto que será buscado na descrição da transação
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
                    <Label>Condição: Valor</Label>
                    <Select value={formCondicaoValor} onValueChange={(v) => { setFormCondicaoValor(v); if (v === 'qualquer') { setFormValorMin(''); setFormValorMax(''); } }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="qualquer">Qualquer valor</SelectItem>
                        <SelectItem value="acima">Valor acima de</SelectItem>
                        <SelectItem value="abaixo">Valor abaixo de</SelectItem>
                        <SelectItem value="igual">Valor igual a</SelectItem>
                        <SelectItem value="entre">Valor entre</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {formCondicaoValor !== 'qualquer' && (
                    <div className="space-y-2">
                      <Label>{formCondicaoValor === 'entre' ? 'Valor mínimo' : formCondicaoValor === 'acima' ? 'Acima de (R$)' : formCondicaoValor === 'abaixo' ? 'Abaixo de (R$)' : 'Valor (R$)'}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0,00"
                        value={formValorMin}
                        onChange={(e) => setFormValorMin(e.target.value)}
                      />
                    </div>
                  )}
                  {formCondicaoValor === 'entre' && (
                    <div className="space-y-2">
                      <Label>Valor máximo (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0,00"
                        value={formValorMax}
                        onChange={(e) => setFormValorMax(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label>Classificar como (tipo)</Label>
                    <Select value={formTipo} onValueChange={setFormTipo}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="qualquer">Não se aplica</SelectItem>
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
                    <Label htmlFor="rule-priority">Prioridade</Label>
                    <Input
                      id="rule-priority"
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
                  <div className="flex items-center gap-2">
                    <Switch checked={formSemVinculo} onCheckedChange={setFormSemVinculo} />
                    <Label className="text-xs">Sem vínculo bancário</Label>
                  </div>
                  <div className="flex-1" />
                  <Button variant="outline" onClick={resetForm}>
                    <X className="h-4 w-4 mr-2" />
                    Cancelar
                  </Button>
                  <Button 
                    onClick={() => saveMutation.mutate()}
                    disabled={!formTermoBusca.trim() || saveMutation.isPending}
                  >
                    <Save className="h-4 w-4 mr-2" />
                    {saveMutation.isPending ? "Salvando..." : "Salvar"}
                  </Button>
                </div>
              </div>
            )}

            {/* Batch creation form */}
            {isBatchCreating && (
              <div className="border rounded-lg p-4 bg-muted/50 space-y-4">
                <h4 className="font-medium flex items-center gap-2">
                  <ListChecks className="h-4 w-4" />
                  Criar Regras em Lote ({batchTermos.length} descrições)
                </h4>
                
                {/* Editable list of descriptions */}
                <div className="space-y-2">
                  <Label>Termos de Busca (editáveis)</Label>
                  <ScrollArea className="max-h-[180px] border rounded-md bg-background p-2">
                    <div className="space-y-1.5">
                      {batchTermos.map((termo, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground w-5 shrink-0 text-right">{idx + 1}.</span>
                          <Input
                            value={termo}
                            onChange={(e) => {
                              setBatchTermos(prev => {
                                const next = [...prev];
                                next[idx] = e.target.value;
                                return next;
                              });
                            }}
                            className="h-7 text-xs flex-1"
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0"
                            onClick={() => setBatchTermos(prev => prev.filter((_, i) => i !== idx))}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                  <p className="text-xs text-muted-foreground">
                    Edite os termos individualmente. Cada termo gerará uma regra separada com as configurações abaixo.
                  </p>
                </div>

                {/* Shared configuration */}
                <div className="grid grid-cols-2 gap-4">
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
                    <Label>Classificar como (tipo)</Label>
                    <Select value={formTipo} onValueChange={setFormTipo}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="qualquer">Não se aplica</SelectItem>
                        <SelectItem value="receita">Receita</SelectItem>
                        <SelectItem value="despesa">Despesa</SelectItem>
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
                    <Label>Condição: Valor</Label>
                    <Select value={formCondicaoValor} onValueChange={(v) => { setFormCondicaoValor(v); if (v === 'qualquer') { setFormValorMin(''); setFormValorMax(''); } }}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="qualquer">Qualquer valor</SelectItem>
                        <SelectItem value="acima">Valor acima de</SelectItem>
                        <SelectItem value="abaixo">Valor abaixo de</SelectItem>
                        <SelectItem value="igual">Valor igual a</SelectItem>
                        <SelectItem value="entre">Valor entre</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="batch-rule-priority">Prioridade</Label>
                    <Input
                      id="batch-rule-priority"
                      type="number"
                      min={0}
                      step={1}
                      value={formPrioridade}
                      onChange={(event) => setFormPrioridade(Math.max(0, Number.parseInt(event.target.value, 10) || 0))}
                    />
                    <p className="text-xs text-muted-foreground">
                      Quanto maior o número, primeiro as regras serão aplicadas.
                    </p>
                  </div>
                  {formCondicaoValor !== 'qualquer' && (
                    <div className="space-y-2">
                      <Label>{formCondicaoValor === 'entre' ? 'Valor mínimo (R$)' : formCondicaoValor === 'acima' ? 'Acima de (R$)' : formCondicaoValor === 'abaixo' ? 'Abaixo de (R$)' : 'Valor (R$)'}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0,00"
                        value={formValorMin}
                        onChange={(e) => setFormValorMin(e.target.value)}
                      />
                    </div>
                  )}
                  {formCondicaoValor === 'entre' && (
                    <div className="space-y-2">
                      <Label>Valor máximo (R$)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0,00"
                        value={formValorMax}
                        onChange={(e) => setFormValorMax(e.target.value)}
                      />
                    </div>
                  )}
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
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Switch checked={formAtivo} onCheckedChange={setFormAtivo} />
                    <Label>Ativas</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={formSemVinculo} onCheckedChange={setFormSemVinculo} />
                    <Label className="text-xs">Sem vínculo bancário</Label>
                  </div>
                  <div className="flex-1" />
                  <Button variant="outline" onClick={resetForm}>
                    <X className="h-4 w-4 mr-2" />
                    Cancelar
                  </Button>
                  <Button 
                    onClick={() => batchSaveMutation.mutate()}
                    disabled={batchTermos.filter(t => t.trim()).length === 0 || batchSaveMutation.isPending}
                  >
                    <Save className="h-4 w-4 mr-2" />
                    {batchSaveMutation.isPending ? "Salvando..." : `Criar ${batchTermos.filter(t => t.trim()).length} Regras`}
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar regras..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
              {!isCreating && !editingRule && (
                <Button onClick={startCreating}>
                  <Plus className="h-4 w-4 mr-2" />
                  Nova Regra
                </Button>
              )}
            </div>

            {/* Rules list */}
            <ScrollArea className="h-[350px] border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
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
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        Carregando...
                      </TableCell>
                    </TableRow>
                  ) : filteredRules.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        {searchTerm ? "Nenhuma regra encontrada" : "Nenhuma regra cadastrada"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRules.map((rule) => (
                      <TableRow key={rule.id}>
                        <TableCell className="font-medium text-xs">
                          {rule.termo_busca}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5 text-[10px] text-muted-foreground">
                            {(rule as any).condicao_tipo !== 'qualquer' && (
                              <span>{(rule as any).condicao_tipo === 'receita' ? '📥 Receita' : '📤 Despesa'}</span>
                            )}
                            {(rule as any).condicao_movimento !== 'qualquer' && (
                              <span>{(rule as any).condicao_movimento === 'entrada' ? '⬆ Entrada' : '⬇ Saída'}</span>
                            )}
                            {(rule as any).condicao_valor && (rule as any).condicao_valor !== 'qualquer' && (
                              <span>
                                💰 {
                                  (rule as any).condicao_valor === 'acima' ? `> R$${(rule as any).valor_min}` :
                                  (rule as any).condicao_valor === 'abaixo' ? `< R$${(rule as any).valor_min}` :
                                  (rule as any).condicao_valor === 'igual' ? `= R$${(rule as any).valor_min}` :
                                  `R$${(rule as any).valor_min} - R$${(rule as any).valor_max}`
                                }
                              </span>
                            )}
                            {(rule as any).condicao_tipo === 'qualquer' && (rule as any).condicao_movimento === 'qualquer' && (!(rule as any).condicao_valor || (rule as any).condicao_valor === 'qualquer') && (
                              <span>🔄 Qualquer</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">{getCategoryName(rule.categoria_id)}</TableCell>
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
                          <div className="flex flex-col gap-0.5">
                            <Badge variant={rule.ativo ? "default" : "secondary"}>
                              {rule.ativo ? "Ativa" : "Inativa"}
                            </Badge>
                            {(rule as any).sem_vinculo && (
                              <Badge variant="outline" className="text-[10px]">
                                S/ vínculo
                              </Badge>
                            )}
                          </div>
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
          </div>
        </DialogContent>
      </Dialog>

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
    </>
  );
};

export default RegrasCategorizacaoDialog;
