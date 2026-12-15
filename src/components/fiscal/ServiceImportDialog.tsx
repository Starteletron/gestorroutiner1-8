import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { ServiceCatalogItem } from "@/hooks/useServiceInvoices";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  downloadServiceImportTemplate,
  parseServiceImportFile,
  type ParsedServiceImportRow,
  type ServiceImportMode,
  type ServiceImportScenario,
} from "@/lib/service-import-template";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  mode: ServiceImportMode;
  services: ServiceCatalogItem[];
  scenarios: ServiceImportScenario[];
  dark?: boolean;
}

type Step = "upload" | "preview" | "importing" | "done";

export default function ServiceImportDialog({ open, onOpenChange, companyId, mode, services, scenarios, dark }: Props) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>("upload");
  const [rows, setRows] = useState<ParsedServiceImportRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [result, setResult] = useState({ created: 0, updated: 0, failed: 0, errors: [] as string[] });

  const validRows = useMemo(() => rows.filter((row) => row.errors.length === 0), [rows]);
  const newCount = validRows.filter((row) => row.action === "create").length;
  const updateCount = validRows.filter((row) => row.action === "update").length;
  const invalidCount = rows.length - validRows.length;

  const reset = () => {
    setStep("upload");
    setRows([]);
    setProgress({ current: 0, total: 0 });
    setResult({ created: 0, updated: 0, failed: 0, errors: [] });
  };

  const close = () => {
    reset();
    onOpenChange(false);
  };

  const readFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setParsing(true);
    try {
      const parsed = await parseServiceImportFile(file, mode, services, scenarios);
      if (!parsed.length) throw new Error("Nenhuma linha preenchida foi encontrada.");
      setRows(parsed);
      setStep("preview");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível ler a planilha.");
    } finally {
      setParsing(false);
    }
  };

  const importRows = async () => {
    if (!validRows.length) return;
    setStep("importing");
    setProgress({ current: 0, total: validRows.length });
    let created = 0;
    let updated = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const [index, row] of validRows.entries()) {
      const response = row.existingId
        ? await supabase.from("service_catalog").update(row.payload as never).eq("id", row.existingId).eq("company_id", companyId)
        : await supabase.from("service_catalog").insert({ ...row.payload, company_id: companyId } as never);
      if (response.error) {
        failed += 1;
        errors.push(`Linha ${row.line}: ${response.error.message}`);
      } else if (row.existingId) updated += 1;
      else created += 1;
      setProgress({ current: index + 1, total: validRows.length });
    }

    await queryClient.invalidateQueries({ queryKey: ["service-catalog", companyId] });
    await queryClient.invalidateQueries({ queryKey: ["lavajato-addons", companyId] });
    setResult({ created, updated, failed, errors: errors.slice(0, 20) });
    setStep("done");
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className={cn("max-h-[90vh] max-w-5xl border-border bg-card text-card-foreground", dark && "dark")}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5" /> Importar serviços</DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-5">
            <div className="rounded-md border-2 border-dashed border-border p-8 text-center">
              <Upload className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
              <p className="font-medium">Selecione a planilha preenchida</p>
              <p className="mb-4 text-sm text-muted-foreground">Formatos aceitos: Excel (.xlsx, .xls) ou CSV</p>
              <Label htmlFor="service-import-file" className="inline-block cursor-pointer">
                <Input id="service-import-file" type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={readFile} disabled={parsing} />
                <Button asChild disabled={parsing}><span>{parsing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />} Escolher arquivo</span></Button>
              </Label>
            </div>
            <div className="flex flex-col items-start justify-between gap-3 rounded-md bg-muted/40 p-4 sm:flex-row sm:items-center">
              <div><p className="text-sm font-medium">Ainda não tem a planilha?</p><p className="text-xs text-muted-foreground">Baixe o modelo com exemplos, listas aceitas e instruções.</p></div>
              <Button variant="outline" onClick={() => downloadServiceImportTemplate(mode, scenarios)}><Download className="mr-2 h-4 w-4" /> Baixar modelo</Button>
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4 overflow-hidden">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Novos</p><p className="text-xl font-semibold">{newCount}</p></div>
              <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Atualizações</p><p className="text-xl font-semibold">{updateCount}</p></div>
              <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Com erro</p><p className="text-xl font-semibold text-destructive">{invalidCount}</p></div>
            </div>
            {invalidCount > 0 && <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" /><span>Linhas com erro não serão importadas. Corrija-as na planilha e selecione o arquivo novamente.</span></div>}
            <ScrollArea className="h-[390px] rounded-md border">
              <Table>
                <TableHeader><TableRow><TableHead>Linha</TableHead><TableHead>Serviço</TableHead><TableHead>Categoria</TableHead><TableHead>Preço</TableHead><TableHead>Ação</TableHead><TableHead>Validação</TableHead></TableRow></TableHeader>
                <TableBody>{rows.map((row) => (
                  <TableRow key={row.line}>
                    <TableCell>{row.line}</TableCell>
                    <TableCell><p className="font-medium">{row.name || "—"}</p><p className="text-xs text-muted-foreground">{row.code || "Sem código"}</p></TableCell>
                    <TableCell>{row.category || "—"}</TableCell>
                    <TableCell>{row.defaultPrice.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</TableCell>
                    <TableCell><Badge variant={row.action === "create" ? "default" : "secondary"}>{row.action === "create" ? "Criar" : "Atualizar"}</Badge></TableCell>
                    <TableCell>{row.errors.length ? <span className="text-xs text-destructive">{row.errors.join("; ")}</span> : <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Válida</span>}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </ScrollArea>
            <DialogFooter><Button variant="outline" onClick={reset}>Trocar arquivo</Button><Button onClick={importRows} disabled={!validRows.length}>Importar {validRows.length} serviço(s)</Button></DialogFooter>
          </div>
        )}

        {step === "importing" && <div className="space-y-4 py-10 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" /><p className="font-medium">Importando serviços…</p><Progress value={progress.total ? (progress.current / progress.total) * 100 : 0} /><p className="text-sm text-muted-foreground">{progress.current} de {progress.total}</p></div>}

        {step === "done" && <div className="space-y-5 py-6 text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" /><div><p className="text-lg font-semibold">Importação concluída</p><p className="text-sm text-muted-foreground">{result.created} criado(s), {result.updated} atualizado(s) e {result.failed} com falha.</p></div>{result.errors.length > 0 && <div className="max-h-40 overflow-auto rounded-md border border-destructive/40 bg-destructive/10 p-3 text-left text-xs text-destructive">{result.errors.map((error) => <p key={error}>{error}</p>)}</div>}<DialogFooter><Button onClick={close}>Concluir</Button></DialogFooter></div>}
      </DialogContent>
    </Dialog>
  );
}