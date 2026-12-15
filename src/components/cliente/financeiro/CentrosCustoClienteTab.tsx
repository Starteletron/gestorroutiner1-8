import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import { Check, Loader2, Pencil, Plus, Search, Sparkles, Trash2, Building2 } from "lucide-react";
import { CENTROS_CUSTO_PADRAO } from "@/lib/purchase-classification";

interface CostCenter {
  id: string;
  nome: string | null;
  codigo: string | null;
  ativo: boolean | null;
  created_at: string | null;
}

interface Props {
  companyId: string;
}

const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function CentrosCustoClienteTab({ companyId }: Props) {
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
        .select("id, nome, codigo, ativo, created_at")
        .eq("company_id", companyId)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as CostCenter[];
    },
    enabled: !!companyId,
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
    if (centers.some((c) => norm(c.nome ?? "") === norm(nome))) {
      toast({ title: "Já existe um centro de custo com esse nome", variant: "destructive" });
      return;
    }
    setCreating(true);
    const { data: userRes } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("cost_centers")
      .insert({ company_id: companyId, nome, created_by: userRes?.user?.id ?? null })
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
    const existentesSet = new Set(centers.map((c) => norm(c.nome ?? "")));
    const novos = CENTROS_CUSTO_PADRAO.filter((n) => !existentesSet.has(norm(n)));
    if (!novos.length) {
      setCreatingDefaults(false);
      toast({ title: "Centros de custo padrão já cadastrados" });
      return;
    }
    const { data: userRes } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("cost_centers")
      .insert(novos.map((nome) => ({ company_id: companyId, nome, created_by: userRes?.user?.id ?? null })));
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

  const toggleAtivo = async (c: CostCenter) => {
    const { error } = await supabase
      .from("cost_centers")
      .update({ ativo: !(c.ativo ?? true) })
      .eq("id", c.id);
    if (error) {
      toast({ title: "Erro ao atualizar", description: error.message, variant: "destructive" });
      return;
    }
    refresh();
    flagSaved(c.id);
  };

  const excluir = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("cost_centers").delete().eq("id", deleting.id);
    if (error) {
      toast({
        title: "Não foi possível excluir",
        description:
          "Este centro de custo provavelmente está em uso em lançamentos. Você pode inativá-lo em vez de excluir.",
        variant: "destructive",
      });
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

  const ativos = centers.filter((c) => c.ativo ?? true).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Building2 className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Centros cadastrados</p>
              <p className="text-xl font-bold">{centers.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Check className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Ativos</p>
              <p className="text-xl font-bold">{ativos}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Centros de custo</CardTitle>
          <p className="text-xs text-muted-foreground">
            Os centros criados aqui ficam disponíveis nos lançamentos, na classificação de notas de compra e também
            para a sua contabilidade.
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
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
            <Button variant="outline" onClick={criarPadroes} disabled={creatingDefaults} className="gap-2">
              {creatingDefaults ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Criar centros padrão
            </Button>
          </div>
          <div className="relative pt-2 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar por código ou nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {centersQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Centro de custo</TableHead>
                    <TableHead className="w-28">Ativo</TableHead>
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
                              {savingId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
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
                        <Switch checked={c.ativo ?? true} onCheckedChange={() => toggleAtivo(c)} />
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
                      <TableCell colSpan={3} className="text-center text-muted-foreground py-6">
                        {centers.length
                          ? "Nenhum centro encontrado para a busca."
                          : "Nenhum centro de custo cadastrado ainda."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir centro de custo?</AlertDialogTitle>
            <AlertDialogDescription>
              O centro "{deleting?.nome}" será removido. Se ele já estiver em uso em lançamentos, a exclusão será
              bloqueada — nesse caso, inative-o.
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
