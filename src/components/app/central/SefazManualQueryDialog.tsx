import { useEffect, useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import type { OfficeCompany } from "@/hooks/useOfficeCompanies";
import {
  SEFAZ_DOCUMENTO_LABEL, competenciaLabel, operationLabel, sefazQueryError, sefazQueryRequests, todayBrasilia,
  type SefazConsulta, type SefazDocumento,
} from "@/lib/central-rules";
import { requestSefazQuery, type SefazRobotAnswer } from "@/lib/sefaz-robot";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companies: OfficeCompany[];
  /** CNPJ cadastrado na Central SEFAZ, por empresa. */
  cnpjOf: (companyId: string) => string | null | undefined;
  defaultCompany?: string;
  defaultMonth?: string;
}

interface Result extends SefazRobotAnswer { consulta: SefazConsulta; pending?: boolean }

export function SefazManualQueryDialog({ open, onOpenChange, companies, cnpjOf, defaultCompany, defaultMonth }: Props) {
  const uid = useId();
  const queryClient = useQueryClient();
  const [companyId, setCompanyId] = useState("");
  const [month, setMonth] = useState("");
  const [consultas, setConsultas] = useState<SefazConsulta[]>(["ENTRADA", "SAIDA"]);
  const [documento, setDocumento] = useState<SefazDocumento>("NFE");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCompanyId(defaultCompany || "");
    setMonth(defaultMonth || todayBrasilia().slice(0, 7));
    setResults([]);
    setProblem(null);
  }, [open, defaultCompany, defaultMonth]);

  const toggle = (c: SefazConsulta, on: boolean) => setConsultas((prev) => (on ? [...new Set([...prev, c])] : prev.filter((x) => x !== c)));

  const submit = async () => {
    const form = { companyId, cnpj: cnpjOf(companyId), month, consultas, documento };
    const err = sefazQueryError(form);
    setProblem(err);
    if (err) return;
    const requests = sefazQueryRequests(form);
    setBusy(true);
    setResults(requests.map((r) => ({ consulta: r.consulta, ok: false, message: "Aguardando o robô…", pending: true })));
    try {
      // Uma de cada vez: o robô atende um pedido por vez.
      for (let i = 0; i < requests.length; i++) {
        const answer = await requestSefazQuery(requests[i]);
        setResults((prev) => prev.map((r, idx) => (idx === i ? { consulta: r.consulta, ...answer } : r)));
      }
    } finally {
      setBusy(false);
      queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("sefaz-central-") });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Bot className="h-5 w-5 text-accent" />Consultar notas na SEFAZ</DialogTitle>
          <DialogDescription>
            O robô busca as notas da empresa no mês escolhido. Depois de importadas, elas aparecem em Notas capturadas para baixar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-empresa`}>Empresa</Label>
            <CompanyPicker id={`${uid}-empresa`} companies={companies} value={companyId} onChange={setCompanyId} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-mes`}>Mês das notas</Label>
              <Input id={`${uid}-mes`} type="month" max={todayBrasilia().slice(0, 7)} value={month} onChange={(e) => setMonth(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-doc`}>Tipo de nota</Label>
              <Select value={documento} onValueChange={(v) => setDocumento(v as SefazDocumento)}>
                <SelectTrigger id={`${uid}-doc`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(SEFAZ_DOCUMENTO_LABEL) as SefazDocumento[]).map((d) => (
                    <SelectItem key={d} value={d}>{SEFAZ_DOCUMENTO_LABEL[d]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Buscar</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {(["ENTRADA", "SAIDA"] as SefazConsulta[]).map((c) => (
                <div key={c} className="flex items-center gap-2">
                  <Checkbox id={`${uid}-${c}`} checked={consultas.includes(c)} onCheckedChange={(v) => toggle(c, v === true)} />
                  <Label htmlFor={`${uid}-${c}`} className="font-normal">
                    {c === "ENTRADA" ? "Entradas (compras)" : "Saídas (vendas)"}
                  </Label>
                </div>
              ))}
            </div>
          </fieldset>

          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}

          {results.length > 0 && (
            <ul className="space-y-2 rounded-md border p-3" data-testid="sefaz-query-results">
              {results.map((r) => (
                <li key={r.consulta} className="flex items-start gap-2 text-sm">
                  {r.pending ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                    : r.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}
                  <span>
                    <span className="font-medium">{operationLabel(r.consulta)} {competenciaLabel(sefazQueryRequests({ companyId, cnpj: cnpjOf(companyId), month, consultas: [r.consulta], documento })[0]?.competencia)}: </span>
                    <span className={r.pending ? "text-muted-foreground" : r.ok ? "" : "text-destructive"}>{r.message}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Fechar</Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Bot className="mr-2 h-4 w-4" />}
            {busy ? "Consultando…" : "Buscar notas"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
