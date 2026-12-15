import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Check, Loader2, Search, Wand2 } from "lucide-react";
import ChartAccountCombobox, { NONE } from "./ChartAccountCombobox";
import type { ChartAccount } from "./ChartAccountDialog";

export type LinkTable = "financial_categories" | "company_bank_accounts" | "cost_centers";

export interface LinkItem {
  id: string;
  label: string;
  sub?: string | null;
  chart_account_id: string | null;
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const STOPWORDS = new Set([
  "de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "para", "com", "por", "conta",
]);

const words = (s: string) =>
  norm(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

function suggestAccount(label: string, accounts: ChartAccount[]): ChartAccount | null {
  const itemWords = words(label);
  if (!itemWords.length) return null;
  let best: { acc: ChartAccount; score: number } | null = null;
  for (const acc of accounts) {
    const accWords = words(`${acc.descricao} ${acc.subgrupo ?? ""}`);
    if (!accWords.length) continue;
    let score = 0;
    for (const w of itemWords) {
      if (accWords.some((aw) => aw === w || aw.startsWith(w) || w.startsWith(aw))) score += 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { acc, score };
  }
  return best && best.score >= 1 ? best.acc : null;
}

interface SectionProps {
  title: string;
  table: LinkTable;
  items: LinkItem[];
  accounts: ChartAccount[];
  search: string;
  status: "all" | "linked" | "unlinked";
  emptyLabel: string;
  onChanged: () => void;
  onCreateAccount: (query: string, apply: (accountId: string) => void) => void;
}

function LinkSection({
  title,
  table,
  items,
  accounts,
  search,
  status,
  emptyLabel,
  onChanged,
  onCreateAccount,
}: SectionProps) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkAccount, setBulkAccount] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  const linkedCount = items.filter((i) => i.chart_account_id).length;
  const pct = items.length ? Math.round((linkedCount / items.length) * 100) : 0;

  const visible = useMemo(() => {
    const terms = norm(search).split(/\s+/).filter(Boolean);
    return items.filter((i) => {
      if (status === "linked" && !i.chart_account_id) return false;
      if (status === "unlinked" && i.chart_account_id) return false;
      if (!terms.length) return true;
      const hay = norm(`${i.label} ${i.sub ?? ""}`);
      return terms.every((t) => hay.includes(t));
    });
  }, [items, search, status]);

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

  const update = async (ids: string[], accountId: string | null) => {
    const { error } = await (supabase.from(table) as unknown as {
      update: (p: Record<string, string | null>) => {
        in: (c: string, v: string[]) => Promise<{ error: { message: string } | null }>;
      };
    })
      .update({ chart_account_id: accountId })
      .in("id", ids);
    if (error) {
      toast({ title: "Erro ao vincular", description: error.message, variant: "destructive" });
      return false;
    }
    ids.forEach(flagSaved);
    onChanged();
    return true;
  };

  const applyBulk = async () => {
    if (!selected.size) return;
    setSaving(true);
    const ok = await update([...selected], bulkAccount && bulkAccount !== NONE ? bulkAccount : null);
    setSaving(false);
    if (ok) {
      toast({ title: `${selected.size} vínculo(s) atualizado(s)` });
      setSelected(new Set());
    }
  };

  const applySuggestions = async () => {
    const pending = items.filter((i) => !i.chart_account_id);
    const groups = new Map<string, string[]>();
    pending.forEach((i) => {
      const acc = suggestAccount(`${i.label} ${i.sub ?? ""}`, accounts);
      if (acc) groups.set(acc.id, [...(groups.get(acc.id) ?? []), i.id]);
    });
    if (!groups.size) {
      toast({ title: "Nenhuma sugestão encontrada" });
      return;
    }
    setSaving(true);
    let total = 0;
    for (const [accountId, ids] of groups) {
      const ok = await update(ids, accountId);
      if (ok) total += ids.length;
    }
    setSaving(false);
    toast({ title: `${total} vínculo(s) sugerido(s) aplicados` });
  };

  const allVisibleSelected = visible.length > 0 && visible.every((i) => selected.has(i.id));

  return (
    <Card>
      <CardHeader className="pb-3 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {linkedCount} de {items.length} vinculados
            </span>
            <div className="h-1.5 w-24 rounded-full bg-muted overflow-hidden">
              <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              disabled={saving || !items.some((i) => !i.chart_account_id)}
              onClick={applySuggestions}
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              Sugerir vínculos
            </Button>
          </div>
        </div>
        {selected.size > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
            <span className="text-xs whitespace-nowrap">{selected.size} selecionado(s)</span>
            <div className="flex-1 min-w-[220px]">
              <ChartAccountCombobox
                value={bulkAccount}
                options={accounts}
                placeholder="Escolher conta para todos..."
                onChange={(v) => setBulkAccount(v === NONE ? null : v)}
              />
            </div>
            <Button size="sm" onClick={applyBulk} disabled={saving}>
              {saving && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
              Aplicar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Limpar
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allVisibleSelected}
                  onCheckedChange={(v) =>
                    setSelected(v ? new Set(visible.map((i) => i.id)) : new Set())
                  }
                  aria-label="Selecionar todos"
                />
              </TableHead>
              <TableHead>Item</TableHead>
              <TableHead className="w-[380px]">Conta contábil</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((i) => (
              <TableRow key={i.id}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(i.id)}
                    onCheckedChange={(v) =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        v ? next.add(i.id) : next.delete(i.id);
                        return next;
                      })
                    }
                    aria-label={`Selecionar ${i.label}`}
                  />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span>{i.label}</span>
                    {i.sub && (
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {i.sub}
                      </Badge>
                    )}
                    {savedIds.has(i.id) && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                  </div>
                </TableCell>
                <TableCell>
                  <ChartAccountCombobox
                    value={i.chart_account_id}
                    options={accounts}
                    onChange={(v) => update([i.id], v === NONE ? null : v)}
                    onCreateNew={(q) => onCreateAccount(q, (accId) => update([i.id], accId))}
                  />
                </TableCell>
              </TableRow>
            ))}
            {!visible.length && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground py-6">
                  {items.length ? "Nenhum item para o filtro atual" : emptyLabel}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

interface Props {
  accounts: ChartAccount[];
  categories: LinkItem[];
  banks: LinkItem[];
  centers: LinkItem[];
  onChanged: () => void;
  onCreateAccount: (query: string, apply: (accountId: string) => void) => void;
}

export default function ChartLinksPanel({
  accounts,
  categories,
  banks,
  centers,
  onChanged,
  onCreateAccount,
}: Props) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "linked" | "unlinked">("all");

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Filtrar categorias, bancos e centros de custo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="unlinked">Somente sem vínculo</SelectItem>
            <SelectItem value="linked">Somente vinculados</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <LinkSection
        title="Categorias financeiras"
        table="financial_categories"
        items={categories}
        accounts={accounts}
        search={search}
        status={status}
        emptyLabel="Nenhuma categoria financeira cadastrada"
        onChanged={onChanged}
        onCreateAccount={onCreateAccount}
      />
      <LinkSection
        title="Contas bancárias"
        table="company_bank_accounts"
        items={banks}
        accounts={accounts}
        search={search}
        status={status}
        emptyLabel="Nenhuma conta bancária cadastrada"
        onChanged={onChanged}
        onCreateAccount={onCreateAccount}
      />
      <LinkSection
        title="Centros de custo"
        table="cost_centers"
        items={centers}
        accounts={accounts}
        search={search}
        status={status}
        emptyLabel="Nenhum centro de custo cadastrado"
        onChanged={onChanged}
        onCreateAccount={onCreateAccount}
      />
    </div>
  );
}
