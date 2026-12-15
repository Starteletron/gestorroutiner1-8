import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Check, Loader2, Pencil, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import ChartAccountCombobox from "./ChartAccountCombobox";
import type { ChartAccount } from "./ChartAccountDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CentroCustoAnalisePanel from "@/components/app/financeiro/CentroCustoAnalisePanel";
import { CENTROS_CUSTO_PADRAO } from "@/lib/purchase-classification";

interface CostCenter {
  id: string;
  nome: string | null;
  codigo: string | null;
  chart_account_id: string | null;
  created_at?: string | null;
}

interface Props {
  companyId: string;
  accounts: ChartAccount[];
  onCreateAccount: (query: string, apply: (accountId: string) => void) => void;
}

const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const NONE = "none";

function CentrosCustoManage({ companyId, accounts, onCreateAccount }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [creating, setCreating] = useState(false);
  const [creatingDefaults, setCreatingDefaults] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<CostCenter | null>(null);

  const centersQuery = useQuery({
    queryKey: ["cost-centers", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cost_centers")
        .select("id, nome, codigo, chart_account_id, created_at")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as CostCenter[];
    },
  });
  const centers = useMemo(() => centersQuery.data ?? [], [centersQuery.data]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["cost-centers", companyId] });
    qc.invalidateQueries({ queryKey: ["chart-links", companyId] });
  };

  const flagSaved = (id: string) => {
    setSavedIds((prev) => new Set(prev).add(id));
    setTimeout(
      () =>
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        }),
      2000,
    );
  };

  const criar = async () => {
    const nome = novoNome.trim();
    if (!nome) return;
    setCreating(true);
    const { data, error } = await supabase
      .from("cost_centers")
      .insert({ company_id: companyId, nome })
      .select("id")
      .single();
    setCreating(false);
    if (error) {
      toast({ title: "Erro ao criar centro de custo", description: error.message, variant: "destructive" });
      return;
    }
    setNovoNome("");
    refresh();
    toast({ title: `Centro de custo "${nome}" criado` });
    if (data?.id) flagSaved(data.id);
  };

  const criarPadroes = async () => {
    setCreatingDefaults(true);
    const { data: existentes, error: e1 } = await supabase
      .from("cost_centers")
      .select("nome")
      .eq("company_id", companyId);
    if (e1) {
      setCreatingDefaults(false);
      toast({ title: "Erro ao verificar centros", description: e1.message, variant: "destructive" });
      return;
    }
    const existentesSet = new Set((existentes ?? []).map((c) => (c.nome ?? "").toLowerCase()));
    const novos = CENTROS_CUSTO_PADRAO.filter((n) => !existentesSet.has(norm(n)));
    if (!novos.length) {
      setCreatingDefaults(false);
      toast({ title: "Centros de custo padrão já cadastrados" });
      return;
    }
    const { error } = await supabase
      .from("cost_centers")
      .insert(novos.map((nome) => ({ company_id: companyId, nome })));
    setCreatingDefaults(false);
    if (error) {
      toast({ title: "Erro ao criar centros padrão", description: error.message, variant: "destructive" });
      return;
    }
    refresh();
    toast({ title: `${novos.length} centro(s) de custo criado(s)` });
  };

  const salvarNome = async (id: string) => {
    const nome = editNome.trim();
    if (!nome) return;
    setSavingId(id);
    const { error } = await supabase.from("cost_centers").update({ nome }).eq("id", id);
    setSavingId(null);
    if (error) {
      toast({ title: "Erro ao renomear", description: error.message, variant: "destructive" });
      return;
    }
    setEditingId(null);
    refresh();
    flagSaved(id);
  };

  const updateAccount = async (id: string, accountId: string | null) => {
    const { error } = await supabase.from("cost_centers").update({ chart_account_id: accountId }).eq("id", id);
    if (error) {
      toast({ title: "Erro ao vincular", description: error.message, variant: "destructive" });
      return;
    }
    refresh();
    flagSaved(id);
  };

  const excluir = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("cost_centers").delete().eq("id", deleting.id);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
      setDeleting(null);
      return;
    }
    refresh();
    toast({ title: "Centro de custo excluído" });
    setDeleting(null);
  };

  const terms = norm(search).split(/\s+/).filter(Boolean);
  const visible = centers.filter((c) => {
    if (!terms.length) return true;
    const hay = norm(`${c.codigo ?? ""} ${c.nome ?? ""}`);
    return terms.every((t) => hay.includes(t));
  });

  const vinculados = centers.filter((c) => c.chart_account_id).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar por código ou nome..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 md:ml-auto">
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {vinculados} de {centers.length} vinculados
          </span>
          <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${centers.length ? Math.round((vinculados / centers.length) * 100) : 0}%` }}
            />
          </div>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Centros de custo ({centers.length})</CardTitle>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <Input
              placeholder="Novo centro de custo..."
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") criar();
              }}
              className="sm:max-w-xs"
            />
            <Button onClick={criar} disabled={creating || !novoNome.trim()} className="gap-2">
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Criar
            </Button>
            <Button
              variant="outline"
              onClick={criarPadroes}
              disabled={creatingDefaults}
              className="gap-2"
            >
              {creatingDefaults ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Criar centros padrão
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {centersQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Centro de custo</TableHead>
                  <TableHead className="w-[380px]">Conta contábil</TableHead>
                  <TableHead className="w-32">Criado em</TableHead>
                  <TableHead className="w-24 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      {editingId === c.id ? (
                        <div className="flex items-center gap-2">
                          <Input
                            value={editNome}
                            onChange={(e) => setEditNome(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") salvarNome(c.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            className="max-w-xs"
                            autoFocus
                          />
                          <Button size="sm" onClick={() => salvarNome(c.id)} disabled={savingId === c.id}>
                            {savingId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          {c.codigo && (
                            <Badge variant="outline" className="text-[10px] font-mono">
                              {c.codigo}
                            </Badge>
                          )}
                          <span className="font-medium">{c.nome}</span>
                          {savedIds.has(c.id) && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <ChartAccountCombobox
                        value={c.chart_account_id}
                        options={accounts}
                        onChange={(v) => updateAccount(c.id, v === NONE ? null : v)}
                        onCreateNew={(q) => onCreateAccount(q, (accId) => updateAccount(c.id, accId))}
                      />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {c.created_at ? new Date(c.created_at).toLocaleDateString("pt-BR") : "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setEditingId(c.id);
                            setEditNome(c.nome ?? "");
                          }}
                          aria-label="Renomear"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleting(c)}
                          aria-label="Excluir"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {!visible.length && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                      {centers.length
                        ? "Nenhum centro de custo para o filtro atual"
                        : "Nenhum centro de custo cadastrado — crie manualmente ou use os centros padrão"}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir centro de custo?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.nome}. Lançamentos que usam este centro ficarão sem centro de custo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={excluir}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function CentrosCustoTab(props: Props) {
  return (
    <Tabs defaultValue="cadastro" className="space-y-4">
      <TabsList className="flex flex-wrap h-auto gap-1">
        <TabsTrigger value="cadastro">Cadastro</TabsTrigger>
        <TabsTrigger value="analise">Análise</TabsTrigger>
      </TabsList>
      <TabsContent value="cadastro" className="mt-0">
        <CentrosCustoManage {...props} />
      </TabsContent>
      <TabsContent value="analise" className="mt-0">
        <CentroCustoAnalisePanel companyIds={[props.companyId]} />
      </TabsContent>
    </Tabs>
  );
}
