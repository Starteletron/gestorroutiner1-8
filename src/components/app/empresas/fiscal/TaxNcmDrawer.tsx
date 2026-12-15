import { useMemo, useState } from "react";
import { Dialog as Sheet, DialogContent as SheetContent, DialogHeader as SheetHeader, DialogTitle as SheetTitle, DialogDescription as SheetDescription } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Search, Plus, Globe, PackageSearch, Loader2 } from "lucide-react";
import { TAX_TYPE_LABELS, TaxType } from "@/lib/fiscal/catalogs";
import { useCompanyNcms, useFiscalRules } from "@/hooks/useFiscalRules";
import { TaxUfDrawer } from "./TaxUfDrawer";
import type { RuleTarget } from "./types";

interface Props {
  open: boolean;
  onClose: () => void;
  scenarioId: string;
  companyId: string;
  taxType: TaxType | null;
}

export function TaxNcmDrawer({ open, onClose, scenarioId, companyId, taxType }: Props) {
  const { data: ncms = [], isLoading } = useCompanyNcms(companyId);
  const { data: rules = [] } = useFiscalRules(scenarioId, taxType ?? undefined);
  const [busca, setBusca] = useState("");
  const [target, setTarget] = useState<RuleTarget | null>(null);
  const [ncmManualOpen, setNcmManualOpen] = useState(false);
  const [ncmManual, setNcmManual] = useState("");
  const [produtoOpen, setProdutoOpen] = useState(false);
  const [buscaProduto, setBuscaProduto] = useState("");

  const temRegraGeral = rules.some((r) => r.is_general_rule && !r.ncm && !r.product_id);

  const statusDoNcm = (ncm: string) => {
    const doNcm = rules.filter((r) => r.ncm === ncm && !r.product_id);
    if (doNcm.length > 0) {
      const ufs = doNcm.filter((r) => r.uf).length;
      return { label: ufs ? `${ufs} estado(s) configurado(s)` : "Configurado", tone: "ok" as const };
    }
    if (temRegraGeral) return { label: "Utiliza regra geral", tone: "geral" as const };
    return { label: "Nenhum estado configurado", tone: "vazio" as const };
  };

  const listaFiltrada = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return ncms;
    return ncms.filter(
      (n) => n.ncm.includes(q) || n.produtos.some((p) => p.nome?.toLowerCase().includes(q)),
    );
  }, [ncms, busca]);

  const ncmsForaDoEstoque = useMemo(() => {
    const conhecidos = new Set(ncms.map((n) => n.ncm));
    return Array.from(
      new Set(rules.map((r) => r.ncm).filter((n): n is string => !!n && !conhecidos.has(n))),
    );
  }, [ncms, rules]);

  const produtos = useMemo(() => {
    const q = buscaProduto.trim().toLowerCase();
    const todos = ncms.flatMap((n) => n.produtos.map((p) => ({ ...p, ncm: n.ncm })));
    if (!q) return todos.slice(0, 50);
    return todos
      .filter((p) => p.nome?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q))
      .slice(0, 50);
  }, [ncms, buscaProduto]);

  if (!taxType) return null;

  return (
    <>
      <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
        <SheetContent className="max-w-4xl w-[calc(100vw-2rem)] p-0 gap-0 rounded-none border border-border shadow-none flex flex-col max-h-[85vh]">
          <SheetHeader className="px-6 py-4 border-b border-border text-left">
            <SheetTitle className="text-base">Configuração de {TAX_TYPE_LABELS[taxType]}</SheetTitle>
            <SheetDescription>
              NCMs obtidos automaticamente dos produtos cadastrados no estoque desta empresa.
            </SheetDescription>
          </SheetHeader>

          <div className="px-6 py-3 border-b border-border flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8 h-9"
                placeholder="Buscar NCM ou produto..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            <Button
              variant="outline" size="sm"
              onClick={() => setTarget({ kind: "general", label: "Regra Geral" })}
            >
              <Globe className="h-4 w-4 mr-2" /> Regra Geral
            </Button>
            <Button variant="outline" size="sm" onClick={() => setNcmManualOpen(true)}>
              <Plus className="h-4 w-4 mr-2" /> Outro NCM
            </Button>
            <Button variant="outline" size="sm" onClick={() => setProdutoOpen(true)}>
              <PackageSearch className="h-4 w-4 mr-2" /> Exceção por produto
            </Button>
          </div>

          <ScrollArea className="flex-1">
            {isLoading ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Carregando NCMs do estoque...
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[130px]">NCM</TableHead>
                    <TableHead>Produtos vinculados</TableHead>
                    <TableHead className="w-[230px]">Observações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listaFiltrada.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-sm text-muted-foreground py-10">
                        Nenhum NCM encontrado nos produtos desta empresa.
                      </TableCell>
                    </TableRow>
                  )}
                  {listaFiltrada.map((n) => {
                    const st = statusDoNcm(n.ncm);
                    return (
                      <TableRow
                        key={n.ncm}
                        className="cursor-pointer"
                        onClick={() => setTarget({ kind: "ncm", ncm: n.ncm, label: `NCM ${n.ncm}` })}
                      >
                        <TableCell className="font-mono text-sm font-medium">{n.ncm}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {n.produtos.length} produto(s)
                          <span className="block truncate max-w-[380px] text-xs">
                            {n.produtos.slice(0, 3).map((p) => p.nome).join(", ")}
                            {n.produtos.length > 3 ? "..." : ""}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={st.tone === "ok" ? "default" : st.tone === "geral" ? "secondary" : "outline"}
                            className="text-[10px]"
                          >
                            {st.label}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {ncmsForaDoEstoque.map((ncm) => (
                    <TableRow
                      key={ncm}
                      className="cursor-pointer opacity-70"
                      onClick={() => setTarget({ kind: "ncm", ncm, label: `NCM ${ncm}` })}
                    >
                      <TableCell className="font-mono text-sm">{ncm}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        Fora do estoque atual — configuração mantida
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px]">Configurado</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>

      {target && (
        <TaxUfDrawer
          open={!!target}
          onClose={() => setTarget(null)}
          scenarioId={scenarioId}
          taxType={taxType}
          target={target}
          rules={rules}
        />
      )}

      <Dialog open={ncmManualOpen} onOpenChange={setNcmManualOpen}>
        <DialogContent className="sm:max-w-md rounded-none shadow-none">
          <DialogHeader><DialogTitle>Configurar outro NCM</DialogTitle></DialogHeader>
          <Input
            placeholder="Informe o NCM (somente números)"
            value={ncmManual}
            onChange={(e) => setNcmManual(e.target.value.replace(/\D/g, ""))}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNcmManualOpen(false)}>Cancelar</Button>
            <Button
              disabled={ncmManual.length < 4}
              onClick={() => {
                setTarget({ kind: "ncm", ncm: ncmManual, label: `NCM ${ncmManual}` });
                setNcmManualOpen(false);
                setNcmManual("");
              }}
            >
              Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={produtoOpen} onOpenChange={setProdutoOpen}>
        <DialogContent className="sm:max-w-lg rounded-none shadow-none">
          <DialogHeader><DialogTitle>Exceção para um produto específico</DialogTitle></DialogHeader>
          <Input
            placeholder="Buscar produto por nome ou SKU..."
            value={buscaProduto}
            onChange={(e) => setBuscaProduto(e.target.value)}
          />
          <ScrollArea className="h-72 rounded-none border border-border">
            {produtos.map((p) => (
              <button
                key={p.id}
                className="w-full text-left px-3 py-2 text-sm hover:bg-muted border-b border-border last:border-0"
                onClick={() => {
                  setTarget({ kind: "product", productId: p.id, label: p.nome });
                  setProdutoOpen(false);
                }}
              >
                <div className="font-medium">{p.nome}</div>
                <div className="text-xs text-muted-foreground">
                  {p.sku ? `SKU ${p.sku} · ` : ""}NCM {p.ncm}
                </div>
              </button>
            ))}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
