import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Pencil, Plus, Search, Tag, Trash2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  companyId: string;
}

interface Category {
  id: string;
  nome: string;
  tipo: string;
  icone: string | null;
  cor: string | null;
  ativo: boolean | null;
  company_id: string | null;
}

const COLORS = [
  { name: "gray", class: "bg-gray-500" },
  { name: "red", class: "bg-red-500" },
  { name: "orange", class: "bg-orange-500" },
  { name: "amber", class: "bg-amber-500" },
  { name: "green", class: "bg-emerald-500" },
  { name: "teal", class: "bg-teal-500" },
  { name: "blue", class: "bg-blue-500" },
  { name: "indigo", class: "bg-indigo-500" },
  { name: "purple", class: "bg-purple-500" },
  { name: "pink", class: "bg-pink-500" },
];

const colorClass = (cor: string | null) => COLORS.find((c) => c.name === cor)?.class || "bg-gray-500";

const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const emptyForm = { nome: "", tipo: "despesa", cor: "gray", ativo: true };

export default function CategoriasFinanceirasTab({ companyId }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [tipo, setTipo] = useState("despesa");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const catsQuery = useQuery({
    queryKey: ["client-financial-categories", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("financial_categories")
        .select("id, nome, tipo, icone, cor, ativo, company_id")
        .or(`company_id.is.null,company_id.eq.${companyId}`)
        .order("nome");
      if (error) throw error;
      return (data ?? []) as Category[];
    },
    enabled: !!companyId,
  });

  const cats = useMemo(() => catsQuery.data ?? [], [catsQuery.data]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["client-financial-categories", companyId] });
    qc.invalidateQueries({ queryKey: ["financial-categories"] });
  };

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm, tipo });
    setDialogOpen(true);
  };

  const openEdit = (c: Category) => {
    setEditing(c);
    setForm({ nome: c.nome, tipo: c.tipo, cor: c.cor || "gray", ativo: c.ativo ?? true });
    setDialogOpen(true);
  };

  const salvar = async () => {
    const nome = form.nome.trim();
    if (!nome) return;
    setSaving(true);
    let error;
    if (editing) {
      ({ error } = await supabase
        .from("financial_categories")
        .update({ nome, tipo: form.tipo, cor: form.cor, ativo: form.ativo })
        .eq("id", editing.id));
    } else {
      ({ error } = await supabase.from("financial_categories").insert({
        nome,
        tipo: form.tipo,
        cor: form.cor,
        icone: "Tag",
        ativo: form.ativo,
        company_id: companyId,
      }));
    }
    setSaving(false);
    if (error) {
      toast({ title: "Erro ao salvar categoria", description: error.message, variant: "destructive" });
      return;
    }
    setDialogOpen(false);
    refresh();
    toast({ title: editing ? "Categoria atualizada" : "Categoria criada" });
  };

  const excluir = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("financial_categories").delete().eq("id", deleting.id);
    if (error) {
      toast({
        title: "Não foi possível excluir",
        description: "A categoria pode estar em uso em lançamentos. Você pode desativá-la.",
        variant: "destructive",
      });
      setDeleting(null);
      return;
    }
    refresh();
    toast({ title: "Categoria excluída" });
    setDeleting(null);
  };

  const terms = norm(search).split(/\s+/).filter(Boolean);
  const visible = cats.filter((c) => {
    if (c.tipo !== tipo) return false;
    if (!terms.length) return true;
    return terms.every((t) => norm(c.nome).includes(t));
  });

  const proprias = cats.filter((c) => c.company_id === companyId).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Tag className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Categorias disponíveis</p>
              <p className="text-xl font-bold">{cats.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Plus className="h-5 w-5 text-muted-foreground" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Criadas pela sua empresa</p>
              <p className="text-xl font-bold">{proprias}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <CardTitle className="text-base">Categorias financeiras</CardTitle>
            <Button className="gap-2 sm:ml-auto" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Nova categoria
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Categorias padrão do sistema são exibidas com cadeado e não podem ser alteradas. As que você criar valem
            apenas para a sua empresa e aparecem também para a contabilidade.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <Tabs value={tipo} onValueChange={setTipo}>
              <TabsList>
                <TabsTrigger value="despesa">Despesas</TabsTrigger>
                <TabsTrigger value="receita">Receitas</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Buscar categoria..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {catsQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Categoria</TableHead>
                    <TableHead className="w-32">Origem</TableHead>
                    <TableHead className="w-24">Ativa</TableHead>
                    <TableHead className="w-24 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((c) => {
                    const own = c.company_id === companyId;
                    return (
                      <TableRow key={c.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className={cn("h-3 w-3 rounded-full", colorClass(c.cor))} />
                            <span className="font-medium">{c.nome}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {own ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Minha empresa
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] gap-1">
                              <Lock className="h-3 w-3" />
                              Padrão
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={c.ativo ?? true ? "default" : "outline"} className="text-[10px]">
                            {c.ativo ?? true ? "Ativa" : "Inativa"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!own}
                              onClick={() => openEdit(c)}
                              aria-label="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!own}
                              onClick={() => setDeleting(c)}
                              aria-label="Excluir"
                            >
                              <Trash2 className={cn("h-4 w-4", own && "text-destructive")} />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!visible.length && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                        Nenhuma categoria encontrada.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar categoria" : "Nova categoria"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input
                value={form.nome}
                onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                placeholder="Ex.: Marketing digital"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Tabs value={form.tipo} onValueChange={(v) => setForm((f) => ({ ...f, tipo: v }))}>
                <TabsList>
                  <TabsTrigger value="despesa">Despesa</TabsTrigger>
                  <TabsTrigger value="receita">Receita</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="space-y-1.5">
              <Label>Cor</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, cor: c.name }))}
                    className={cn(
                      "h-7 w-7 rounded-full border-2 transition",
                      c.class,
                      form.cor === c.name ? "border-foreground scale-110" : "border-transparent",
                    )}
                    aria-label={c.name}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <Label className="cursor-pointer">Categoria ativa</Label>
              <Switch checked={form.ativo} onCheckedChange={(v) => setForm((f) => ({ ...f, ativo: v }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={saving || !form.nome.trim()} className="gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir categoria?</AlertDialogTitle>
            <AlertDialogDescription>
              A categoria "{deleting?.nome}" será removida da sua empresa.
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
