import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import ChartAccountDialog, { type ChartAccount } from "./ChartAccountDialog";
import ChartAccountCombobox from "./ChartAccountCombobox";
import ChartLinksPanel from "./ChartLinksPanel";
import CentrosCustoTab from "./CentrosCustoTab";
import {
  generateChartAccountsWorkbook,
  grupoLabel,
  type ChartAssetRow,
  type ChartLinkRow,
} from "@/lib/chart-accounts-xlsx";

interface Props {
  companyId: string;
  companyName: string;
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const NONE = "none";

export default function PlanoContasTab({ companyId, companyName }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ChartAccount | null>(null);
  const [parent, setParent] = useState<ChartAccount | null>(null);
  const [deleting, setDeleting] = useState<ChartAccount | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [defaultDescricao, setDefaultDescricao] = useState<string | undefined>(undefined);
  const [pendingLink, setPendingLink] = useState<((accountId: string) => void) | null>(null);

  const accountsQuery = useQuery({
    queryKey: ["chart-accounts", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chart_accounts")
        .select("*")
        .eq("company_id", companyId)
        .order("codigo");
      if (error) throw error;
      return (data ?? []) as ChartAccount[];
    },
  });
  const accounts = accountsQuery.data ?? [];

  const templateQuery = useQuery({
    queryKey: ["chart-account-template-default"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chart_account_templates")
        .select("id, nome, chart_account_template_items(*)")
        .eq("is_default", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const linksQuery = useQuery({
    queryKey: ["chart-links", companyId],
    queryFn: async () => {
      const [cats, banks, centers, assets] = await Promise.all([
        supabase.from("financial_categories").select("id, nome, tipo, chart_account_id").order("nome"),
        supabase
          .from("company_bank_accounts")
          .select("id, banco, agencia, conta, chart_account_id")
          .eq("company_id", companyId),
        supabase
          .from("cost_centers")
          .select("id, nome, codigo, chart_account_id")
          .eq("company_id", companyId)
          .order("nome"),
        supabase
          .from("fixed_assets")
          .select(
            "id, descricao, fornecedor, numero_nota, data_aquisicao, quantidade, valor_total, chart_account_id, chart_account_depreciacao_id",
          )
          .eq("company_id", companyId)
          .order("data_aquisicao", { ascending: false }),
      ]);
      if (cats.error) throw cats.error;
      if (banks.error) throw banks.error;
      if (centers.error) throw centers.error;
      if (assets.error) throw assets.error;
      return {
        categories: cats.data ?? [],
        banks: banks.data ?? [],
        centers: centers.data ?? [],
        assets: assets.data ?? [],
      };
    },
  });

  const accountLabel = (id: string | null | undefined) => {
    if (!id) return "—";
    const a = accounts.find((x) => x.id === id);
    return a ? `${a.codigo} — ${a.descricao}` : "—";
  };

  const analytic = useMemo(
    () => accounts.filter((a) => a.tipo === "analitica" && a.ativo),
    [accounts],
  );
  const imobAccounts = useMemo(
    () => analytic.filter((a) => a.aceita_imobilizado),
    [analytic],
  );

  // ---------- tree ----------
  const filtered = useMemo(() => {
    if (!search.trim()) return accounts;
    const terms = norm(search).split(/\s+/).filter(Boolean);
    const match = (a: ChartAccount) =>
      terms.every((t) => norm(`${a.codigo} ${a.descricao} ${a.subgrupo ?? ""}`).includes(t));
    const keep = new Set<string>();
    accounts.filter(match).forEach((a) => {
      keep.add(a.id);
      let p = a.conta_pai_id;
      while (p) {
        keep.add(p);
        p = accounts.find((x) => x.id === p)?.conta_pai_id ?? null;
      }
    });
    return accounts.filter((a) => keep.has(a.id));
  }, [accounts, search]);

  const childrenMap = useMemo(() => {
    const map = new Map<string, ChartAccount[]>();
    filtered.forEach((a) => {
      const key = a.conta_pai_id ?? "root";
      map.set(key, [...(map.get(key) ?? []), a]);
    });
    map.forEach((v) => v.sort((x, y) => x.codigo.localeCompare(y.codigo, "pt-BR", { numeric: true })));
    return map;
  }, [filtered]);

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const renderRows = (parentId: string, depth: number): JSX.Element[] => {
    const list = childrenMap.get(parentId) ?? [];
    return list.flatMap((a) => {
      const kids = childrenMap.get(a.id) ?? [];
      const isCollapsed = collapsed.has(a.id);
      const row = (
        <TableRow key={a.id} className={a.tipo === "sintetica" ? "bg-muted/30" : undefined}>
          <TableCell className="font-mono text-xs whitespace-nowrap">{a.codigo}</TableCell>
          <TableCell>
            <div className="flex items-center gap-1" style={{ paddingLeft: depth * 16 }}>
              {kids.length > 0 ? (
                <button
                  onClick={() => toggle(a.id)}
                  className="p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label={isCollapsed ? "Expandir" : "Recolher"}
                >
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              ) : (
                <span className="w-5" />
              )}
              <span className={a.tipo === "sintetica" ? "font-semibold" : ""}>{a.descricao}</span>
              {a.aceita_imobilizado && (
                <Badge variant="secondary" className="ml-2 text-[10px]">
                  imobilizado
                </Badge>
              )}
              {!a.ativo && (
                <Badge variant="outline" className="ml-2 text-[10px]">
                  inativa
                </Badge>
              )}
            </div>
          </TableCell>
          <TableCell className="hidden md:table-cell text-xs">{grupoLabel(a.grupo)}</TableCell>
          <TableCell className="hidden lg:table-cell text-xs capitalize">
            {a.tipo === "sintetica" ? "Sintética" : "Analítica"}
          </TableCell>
          <TableCell className="hidden lg:table-cell text-xs capitalize">
            {a.natureza === "credora" ? "Credora" : "Devedora"}
          </TableCell>
          <TableCell className="text-right whitespace-nowrap">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Nova subconta"
              onClick={() => {
                setEditing(null);
                setParent(a);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Editar"
              onClick={() => {
                setEditing(a);
                setParent(null);
                setDialogOpen(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-destructive"
              title="Excluir"
              onClick={() => setDeleting(a)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TableCell>
        </TableRow>
      );
      return isCollapsed ? [row] : [row, ...renderRows(a.id, depth + 1)];
    });
  };

  // ---------- actions ----------
  const importTemplate = async () => {
    const tpl = templateQuery.data as
      | { id: string; nome: string; chart_account_template_items: Record<string, unknown>[] }
      | null
      | undefined;
    if (!tpl?.chart_account_template_items?.length) {
      toast({ title: "Modelo padrão indisponível", variant: "destructive" });
      return;
    }
    setImporting(true);
    const items = [...tpl.chart_account_template_items].sort(
      (a, b) => Number(a.ordem ?? 0) - Number(b.ordem ?? 0),
    );
    const existing = new Set(accounts.map((a) => a.codigo));
    const toInsert = items.filter((i) => !existing.has(String(i.codigo)));
    if (!toInsert.length) {
      setImporting(false);
      toast({ title: "Nada a importar", description: "Todas as contas do modelo já existem." });
      return;
    }
    const { data, error } = await supabase
      .from("chart_accounts")
      .insert(
        toInsert.map((i) => ({
          company_id: companyId,
          codigo: String(i.codigo),
          descricao: String(i.descricao),
          nivel: Number(i.nivel ?? 1),
          grupo: String(i.grupo),
          subgrupo: (i.subgrupo as string) ?? null,
          tipo: String(i.tipo),
          natureza: String(i.natureza),
          aceita_imobilizado: Boolean(i.aceita_imobilizado),
        })),
      )
      .select("id, codigo");
    if (error) {
      setImporting(false);
      toast({ title: "Erro ao importar modelo", description: error.message, variant: "destructive" });
      return;
    }
    // resolve parents by code
    const { data: all } = await supabase
      .from("chart_accounts")
      .select("id, codigo, conta_pai_id")
      .eq("company_id", companyId);
    const byCode = new Map((all ?? []).map((a) => [a.codigo, a.id]));
    const updates = items
      .filter((i) => i.codigo_pai && byCode.has(String(i.codigo)) && byCode.has(String(i.codigo_pai)))
      .map((i) => ({
        id: byCode.get(String(i.codigo))!,
        pai: byCode.get(String(i.codigo_pai))!,
      }))
      .filter(({ id }) => (all ?? []).find((a) => a.id === id)?.conta_pai_id == null);
    for (const u of updates) {
      await supabase.from("chart_accounts").update({ conta_pai_id: u.pai }).eq("id", u.id);
    }
    setImporting(false);
    toast({ title: `${data?.length ?? 0} contas importadas do modelo padrão` });
    qc.invalidateQueries({ queryKey: ["chart-accounts", companyId] });
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("chart_accounts").delete().eq("id", deleting.id);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Conta excluída" });
      qc.invalidateQueries({ queryKey: ["chart-accounts", companyId] });
      qc.invalidateQueries({ queryKey: ["chart-links", companyId] });
    }
    setDeleting(null);
  };

  const updateLink = async (
    table: "financial_categories" | "company_bank_accounts" | "cost_centers" | "fixed_assets",
    id: string,
    value: string,
    field: "chart_account_id" | "chart_account_depreciacao_id" = "chart_account_id",
  ) => {
    const payload = { [field]: value === NONE ? null : value } as Record<string, string | null>;
    const { error } = await (supabase.from(table) as unknown as {
      update: (p: Record<string, string | null>) => {
        eq: (c: string, v: string) => Promise<{ error: { message: string } | null }>;
      };
    })
      .update(payload)
      .eq("id", id);
    if (error) {
      toast({ title: "Erro ao vincular", description: error.message, variant: "destructive" });
      return;
    }
    qc.invalidateQueries({ queryKey: ["chart-links", companyId] });
  };

  const exportXlsx = async () => {
    setExporting(true);
    try {
      const links = linksQuery.data;
      const linkRows: ChartLinkRow[] = [
        ...(links?.categories ?? [])
          .filter((c) => c.chart_account_id)
          .map((c) => ({
            origem: "Categoria financeira",
            nome: c.nome ?? "",
            conta: accountLabel(c.chart_account_id),
          })),
        ...(links?.banks ?? [])
          .filter((b) => b.chart_account_id)
          .map((b) => ({
            origem: "Conta bancária",
            nome: `${b.banco ?? ""} ${b.agencia ?? ""}/${b.conta ?? ""}`.trim(),
            conta: accountLabel(b.chart_account_id),
          })),
        ...(links?.centers ?? [])
          .filter((c) => c.chart_account_id)
          .map((c) => ({
            origem: "Centro de custo",
            nome: `${c.codigo ? `${c.codigo} — ` : ""}${c.nome ?? ""}`,
            conta: accountLabel(c.chart_account_id),
          })),
      ];
      const assetRows: ChartAssetRow[] = (links?.assets ?? []).map((a) => ({
        descricao: a.descricao ?? "",
        fornecedor: a.fornecedor ?? null,
        numero_nota: a.numero_nota ?? null,
        data_aquisicao: a.data_aquisicao ?? null,
        quantidade: Number(a.quantidade ?? 0),
        valor_total: Number(a.valor_total ?? 0),
        conta: accountLabel(a.chart_account_id),
        conta_depreciacao: accountLabel(a.chart_account_depreciacao_id),
      }));

      const blob = await generateChartAccountsWorkbook({
        companyName,
        accounts: accounts.map((a) => ({
          codigo: a.codigo,
          descricao: a.descricao,
          nivel: a.nivel,
          grupo: a.grupo,
          subgrupo: a.subgrupo,
          tipo: a.tipo,
          natureza: a.natureza,
          aceita_imobilizado: a.aceita_imobilizado,
          ativo: a.ativo,
          observacoes: a.observacoes,
        })),
        links: linkRows,
        assets: assetRows,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `plano-de-contas-${norm(companyName).replace(/[^a-z0-9]+/g, "-")}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      toast({ title: "Planilha gerada" });
    } catch (e) {
      toast({
        title: "Erro ao gerar planilha",
        description: e instanceof Error ? e.message : String(e),
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const openCreateAccount = (query: string, apply: (accountId: string) => void) => {
    setEditing(null);
    setParent(null);
    setDefaultDescricao(query);
    setPendingLink(() => apply);
    setDialogOpen(true);
  };

  const links = linksQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Buscar por código ou descrição..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={importTemplate} disabled={importing} className="gap-2">
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Importar modelo padrão
          </Button>
          <Button variant="outline" onClick={exportXlsx} disabled={exporting} className="gap-2">
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Gerar planilha
          </Button>
          <Button
            onClick={() => {
              setEditing(null);
              setParent(null);
              setDialogOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            Nova conta
          </Button>
        </div>
      </div>

      <Tabs defaultValue="plano">
        <TabsList>
          <TabsTrigger value="plano">Plano de Contas</TabsTrigger>
          <TabsTrigger value="vinculos">Vínculos</TabsTrigger>
          <TabsTrigger value="imobilizado">Imobilizado</TabsTrigger>
          <TabsTrigger value="centros">Centros de Custo</TabsTrigger>
        </TabsList>

        <TabsContent value="plano" className="mt-4">
          <Card>
            <CardContent className="p-0">
              {accountsQuery.isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : accounts.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <p className="text-muted-foreground">
                    Esta empresa ainda não possui plano de contas.
                  </p>
                  <Button onClick={importTemplate} disabled={importing} className="gap-2">
                    {importing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Importar modelo padrão
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-32">Código</TableHead>
                        <TableHead>Conta</TableHead>
                        <TableHead className="hidden md:table-cell w-40">Grupo</TableHead>
                        <TableHead className="hidden lg:table-cell w-28">Tipo</TableHead>
                        <TableHead className="hidden lg:table-cell w-28">Natureza</TableHead>
                        <TableHead className="w-32 text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>{renderRows("root", 0)}</TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vinculos" className="mt-4">
          <ChartLinksPanel
            accounts={analytic}
            categories={(links?.categories ?? []).map((c) => ({
              id: c.id,
              label: c.nome ?? "",
              sub: c.tipo ?? null,
              chart_account_id: c.chart_account_id ?? null,
            }))}
            banks={(links?.banks ?? []).map((b) => ({
              id: b.id,
              label: `${b.banco ?? ""} · Ag. ${b.agencia ?? "—"} · C/C ${b.conta ?? "—"}`,
              chart_account_id: b.chart_account_id ?? null,
            }))}
            centers={(links?.centers ?? []).map((c) => ({
              id: c.id,
              label: `${c.codigo ? `${c.codigo} — ` : ""}${c.nome ?? ""}`,
              chart_account_id: c.chart_account_id ?? null,
            }))}
            onChanged={() => qc.invalidateQueries({ queryKey: ["chart-links", companyId] })}
            onCreateAccount={openCreateAccount}
          />
        </TabsContent>

        <TabsContent value="imobilizado" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Bens do imobilizado ({links?.assets?.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bem</TableHead>
                    <TableHead className="hidden md:table-cell w-28">Aquisição</TableHead>
                    <TableHead className="w-32 text-right">Valor</TableHead>
                    <TableHead className="w-[300px]">Conta contábil</TableHead>
                    <TableHead className="w-[300px]">Conta de depreciação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(links?.assets ?? []).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <p className="font-medium">{a.descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.fornecedor ?? "—"}
                          {a.numero_nota ? ` · NF ${a.numero_nota}` : ""}
                        </p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-xs">
                        {a.data_aquisicao
                          ? new Date(`${a.data_aquisicao}T00:00:00`).toLocaleDateString("pt-BR")
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {Number(a.valor_total ?? 0).toLocaleString("pt-BR", {
                          style: "currency",
                          currency: "BRL",
                        })}
                      </TableCell>
                      <TableCell>
                        <ChartAccountCombobox
                          value={a.chart_account_id}
                          options={imobAccounts.length ? imobAccounts : analytic}
                          onChange={(v) => updateLink("fixed_assets", a.id, v)}
                          onCreateNew={(q) =>
                            openCreateAccount(q, (accId) =>
                              updateLink("fixed_assets", a.id, accId),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <ChartAccountCombobox
                          value={a.chart_account_depreciacao_id}
                          options={analytic}
                          onChange={(v) =>
                            updateLink("fixed_assets", a.id, v, "chart_account_depreciacao_id")
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                  {!links?.assets?.length && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                        Nenhum bem do imobilizado registrado nas compras
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="centros" className="mt-4">
          <CentrosCustoTab
            companyId={companyId}
            accounts={analytic}
            onCreateAccount={openCreateAccount}
          />
        </TabsContent>
      </Tabs>

      <ChartAccountDialog
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) {
            setPendingLink(null);
            setDefaultDescricao(undefined);
          }
        }}
        companyId={companyId}
        account={editing}
        parent={parent}
        accounts={accounts}
        defaultDescricao={defaultDescricao}
        onSaved={(createdId) => {
          qc.invalidateQueries({ queryKey: ["chart-accounts", companyId] });
          if (createdId && pendingLink) pendingLink(createdId);
          setPendingLink(null);
          setDefaultDescricao(undefined);
        }}
      />

      <AlertDialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir conta contábil?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.codigo} — {deleting?.descricao}. As subcontas ficarão sem conta pai e os
              vínculos existentes serão removidos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
