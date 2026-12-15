import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Pencil, Power, Trash2, ArrowUpDown, Loader2 } from "lucide-react";
import { ACTIVITY_TYPES, NATUREZAS_OPERACAO } from "@/lib/fiscal/catalogs";
import { useFiscalScenarios, useFiscalScenarioMutations, FiscalScenarioWithUsers } from "@/hooks/useFiscalScenarios";

const PAGE_SIZE = 10;

const activityLabel = (v: string) => ACTIVITY_TYPES.find((a) => a.value === v)?.label ?? v;
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("pt-BR") : "—");

interface Props {
  companyId: string;
  onOpen: (id: string) => void;
}

export function FiscalScenarioList({ companyId, onOpen }: Props) {
  const { data: scenarios = [], isLoading } = useFiscalScenarios(companyId);
  const { create, update, remove } = useFiscalScenarioMutations(companyId);

  const [busca, setBusca] = useState("");
  const [filtroSituacao, setFiltroSituacao] = useState<string>("todos");
  const [ordem, setOrdem] = useState<{ campo: "nome" | "created_at"; asc: boolean }>({ campo: "created_at", asc: false });
  const [pagina, setPagina] = useState(0);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [novoOpen, setNovoOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tipos, setTipos] = useState<string[]>([]);
  const [natureza, setNatureza] = useState("");
  const [excluirId, setExcluirId] = useState<string | null>(null);

  const filtrados = useMemo(() => {
    let list = [...scenarios];
    const q = busca.trim().toLowerCase();
    if (q)
      list = list.filter(
        (s) =>
          s.nome.toLowerCase().includes(q) ||
          (s.natureza_operacao ?? "").toLowerCase().includes(q),
      );
    if (filtroSituacao !== "todos") list = list.filter((s) => s.ativo === (filtroSituacao === "ativo"));
    list.sort((a, b) => {
      const va = ordem.campo === "nome" ? a.nome : a.created_at;
      const vb = ordem.campo === "nome" ? b.nome : b.created_at;
      return (va > vb ? 1 : va < vb ? -1 : 0) * (ordem.asc ? 1 : -1);
    });
    return list;
  }, [scenarios, busca, filtroSituacao, ordem]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const pageItems = filtrados.slice(pagina * PAGE_SIZE, pagina * PAGE_SIZE + PAGE_SIZE);
  const atual = scenarios.find((s) => s.id === selecionado) ?? null;

  const criar = async () => {
    if (!nome.trim()) return;
    const created = await create.mutateAsync({
      nome: nome.trim(),
      descricao,
      tipos_atividade: tipos,
      natureza_operacao: natureza.trim() || null,
    });
    setNovoOpen(false);
    setNome(""); setDescricao(""); setTipos([]); setNatureza("");
    if (created?.id) onOpen(created.id);
  };

  const toggleTipo = (v: string) =>
    setTipos((t) => (t.includes(v) ? t.filter((x) => x !== v) : [...t, v]));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8 h-9"
                placeholder="Buscar cenário..."
                value={busca}
                onChange={(e) => { setBusca(e.target.value); setPagina(0); }}
              />
            </div>
            <Select value={filtroSituacao} onValueChange={(v) => { setFiltroSituacao(v); setPagina(0); }}>
              <SelectTrigger className="h-9 w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todas as situações</SelectItem>
                <SelectItem value="ativo">Ativos</SelectItem>
                <SelectItem value="inativo">Inativos</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-none border border-border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[90px]">Situação</TableHead>
                  <TableHead>
                    <button
                      className="inline-flex items-center gap-1"
                      onClick={() => setOrdem((o) => ({ campo: "nome", asc: o.campo === "nome" ? !o.asc : true }))}
                    >
                      Nome do Cenário <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead>Natureza da Operação</TableHead>
                  <TableHead>Tipos de Atividade</TableHead>
                  <TableHead className="w-[100px]">
                    <button
                      className="inline-flex items-center gap-1"
                      onClick={() => setOrdem((o) => ({ campo: "created_at", asc: o.campo === "created_at" ? !o.asc : true }))}
                    >
                      Inclusão <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                  <TableHead className="w-[100px]">Alteração</TableHead>
                  <TableHead className="w-[140px]">Incluído por</TableHead>
                  <TableHead className="w-[140px]">Alterado por</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> Carregando...
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading && pageItems.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-10 text-sm text-muted-foreground">
                      Nenhum cenário de impostos cadastrado.
                    </TableCell>
                  </TableRow>
                )}
                {pageItems.map((s: FiscalScenarioWithUsers) => (
                  <TableRow
                    key={s.id}
                    data-state={selecionado === s.id ? "selected" : undefined}
                    className="cursor-pointer"
                    onClick={() => setSelecionado(s.id)}
                    onDoubleClick={() => onOpen(s.id)}
                  >
                    <TableCell>
                      <Badge variant={s.ativo ? "default" : "outline"} className="text-[10px]">
                        {s.ativo ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-medium">{s.nome}</TableCell>
                    <TableCell className="text-xs">{s.natureza_operacao || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {(s.tipos_atividade || []).map(activityLabel).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-xs">{fmt(s.created_at)}</TableCell>
                    <TableCell className="text-xs">{fmt(s.updated_at)}</TableCell>
                    <TableCell className="text-xs truncate">{s.criado_por_nome ?? "—"}</TableCell>
                    <TableCell className="text-xs truncate">{s.alterado_por_nome ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{filtrados.length} cenário(s)</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
                Anterior
              </Button>
              <span>{pagina + 1} / {totalPaginas}</span>
              <Button
                variant="outline" size="sm"
                disabled={pagina + 1 >= totalPaginas}
                onClick={() => setPagina((p) => p + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardContent className="pt-6 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">Ações</div>
          <Button className="w-full justify-start" size="sm" onClick={() => setNovoOpen(true)}>
            <Plus className="h-4 w-4 mr-2" /> Novo cenário
          </Button>
          <Button
            className="w-full justify-start" variant="outline" size="sm"
            disabled={!atual} onClick={() => atual && onOpen(atual.id)}
          >
            <Pencil className="h-4 w-4 mr-2" /> Editar
          </Button>
          <Button
            className="w-full justify-start" variant="outline" size="sm"
            disabled={!atual}
            onClick={() => atual && update.mutate({ id: atual.id, ativo: !atual.ativo })}
          >
            <Power className="h-4 w-4 mr-2" /> {atual?.ativo ? "Inativar" : "Ativar"}
          </Button>
          <Button
            className="w-full justify-start text-destructive hover:text-destructive"
            variant="outline" size="sm"
            disabled={!atual} onClick={() => atual && setExcluirId(atual.id)}
          >
            <Trash2 className="h-4 w-4 mr-2" /> Excluir
          </Button>
          <p className="text-[11px] text-muted-foreground pt-2">
            Selecione uma linha para habilitar as ações. Duplo clique abre o cenário.
          </p>
        </CardContent>
      </Card>

      <Dialog open={novoOpen} onOpenChange={setNovoOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>Novo cenário de impostos</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Nome do cenário</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Venda de mercadorias" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Descrição</Label>
              <Textarea rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Natureza da operação</Label>
              <Input
                list="naturezas-operacao-novo"
                value={natureza}
                onChange={(e) => setNatureza(e.target.value)}
                placeholder="Ex.: Bonificação, Remessa em consignação"
              />
              <datalist id="naturezas-operacao-novo">
                {NATUREZAS_OPERACAO.map((n) => (
                  <option key={n.value} value={n.value} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Tipos de atividade</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {ACTIVITY_TYPES.map((a) => (
                  <label key={a.value} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox checked={tipos.includes(a.value)} onCheckedChange={() => toggleTipo(a.value)} />
                    {a.label}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovoOpen(false)}>Cancelar</Button>
            <Button onClick={criar} disabled={!nome.trim() || create.isPending}>Criar cenário</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!excluirId} onOpenChange={(v) => !v && setExcluirId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cenário?</AlertDialogTitle>
            <AlertDialogDescription>
              Todas as configurações de impostos deste cenário serão removidas. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (excluirId) remove.mutate(excluirId);
                setSelecionado(null);
                setExcluirId(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
