import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Bot, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import type { OfficeCompany } from "@/hooks/useOfficeCompanies";
import {
  SEFAZ_DOCUMENTO_LABEL, SEFAZ_FORMATO_LABEL, TONE_CLASS, competenciaLabel, isRunPending, operationLabel, runStatusInfo,
  sefazQueryError, sefazQueryRequests, todayBrasilia, canCancelRun,
  type SefazConsulta, type SefazDocumento, type SefazFormato,
} from "@/lib/central-rules";
import { cancelSefazRun, fetchSefazRunStatus, requestSefazQuery, type SefazRobotAnswer } from "@/lib/sefaz-robot";
import type { SefazRunStatus } from "@/lib/sefaz-api/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companies: OfficeCompany[];
  /** CNPJ cadastrado na Central SEFAZ, por empresa. */
  cnpjOf: (companyId: string) => string | null | undefined;
  defaultCompany?: string;
  defaultMonth?: string;
}

interface Result extends SefazRobotAnswer { consulta: SefazConsulta; pending?: boolean; competencia?: string }

const POLL_MS = 3_000;

export function SefazManualQueryDialog({ open, onOpenChange, companies, cnpjOf, defaultCompany, defaultMonth }: Props) {
  const uid = useId();
  const queryClient = useQueryClient();
  const [companyId, setCompanyId] = useState("");
  const [month, setMonth] = useState("");
  const [consultas, setConsultas] = useState<SefazConsulta[]>(["ENTRADA", "SAIDA"]);
  const [documento, setDocumento] = useState<SefazDocumento>("NFE");
  const [formato, setFormato] = useState<SefazFormato>("ZIP");
  const [results, setResults] = useState<Result[]>([]);
  const [runStates, setRunStates] = useState<Record<string, SefazRunStatus>>({});
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setCompanyId(defaultCompany || "");
    setMonth(defaultMonth || todayBrasilia().slice(0, 7));
    setResults([]);
    setRunStates({});
    setProblem(null);
  }, [open, defaultCompany, defaultMonth]);

  const toggle = (c: SefazConsulta, on: boolean) => setConsultas((prev) => (on ? [...new Set([...prev, c])] : prev.filter((x) => x !== c)));

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ predicate: (q) => {
      const k = String(q.queryKey[0]);
      return k.startsWith("sefaz-central-") || k.startsWith("sefaz-api-") || k === "fiscal-movement" || k === "fiscal-invoice-history";
    } });
  }, [queryClient]);

  // Acompanha cada run_id enquanto estiver na fila ou em andamento.
  const pendingIds = results
    .filter((r) => !!r.run_id && isRunPending(r.run_id ? runStates[r.run_id]?.status ?? r.status : r.status))
    .map((r) => r.run_id as string);
  const pendingKey = pendingIds.join(",");

  useEffect(() => {
    if (!open || !pendingKey) return;
    let alive = true;
    const ids = pendingKey.split(",");
    const tick = async () => {
      for (const id of ids) {
        try {
          const st = await fetchSefazRunStatus(id);
          if (!alive) return;
          setRunStates((prev) => ({ ...prev, [id]: st }));
          if (st.status && !isRunPending(st.status)) invalidate();
        } catch { /* tenta de novo no próximo ciclo */ }
      }
    };
    tick();
    const timer = setInterval(tick, POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [open, pendingKey, invalidate]);

  const submit = async () => {
    if (busyRef.current) return;
    const form = { companyId, cnpj: cnpjOf(companyId), month, consultas, documento, formato };
    const err = sefazQueryError(form);
    setProblem(err);
    if (err) return;
    const requests = sefazQueryRequests(form);
    busyRef.current = true;
    setBusy(true);
    setRunStates({});
    setResults(requests.map((r) => ({ consulta: r.consulta, ok: false, message: "Enviando para a fila do robô…", pending: true, competencia: r.competencia })));
    try {
      // Uma de cada vez: o robô atende um pedido por vez.
      for (let i = 0; i < requests.length; i++) {
        const answer = await requestSefazQuery(requests[i]);
        setResults((prev) => prev.map((r, idx) => (idx === i ? { consulta: r.consulta, competencia: r.competencia, ...answer } : r)));
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
      invalidate();
    }
  };

  const cancel = async (runId: string) => {
    setCancelling(runId);
    try {
      const res = await cancelSefazRun(runId);
      if (res.ok) toast.success(res.message); else toast.error(res.message);
      try {
        const st = await fetchSefazRunStatus(runId);
        setRunStates((prev) => ({ ...prev, [runId]: st }));
      } catch { /* status será atualizado no próximo ciclo */ }
      invalidate();
    } finally { setCancelling(null); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Bot className="h-5 w-5 text-accent" />Consultar notas na SEFAZ</DialogTitle>
          <DialogDescription>
            O pedido entra na fila da API Central SEFAZ e o robô busca as notas da empresa no mês escolhido. O acompanhamento continua mesmo se você fechar esta janela.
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
              <Label htmlFor={`${uid}-doc`}>Tipo de documento</Label>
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
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-formato`}>Formato do arquivo</Label>
            <Select value={formato} onValueChange={(v) => setFormato(v as SefazFormato)}>
              <SelectTrigger id={`${uid}-formato`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(SEFAZ_FORMATO_LABEL) as SefazFormato[]).map((f) => (
                  <SelectItem key={f} value={f}>{SEFAZ_FORMATO_LABEL[f]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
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
              {results.map((r) => {
                const st = r.run_id ? runStates[r.run_id] : undefined;
                const status = st?.status ?? r.status;
                const info = status ? runStatusInfo(status) : null;
                const waiting = r.pending || (r.run_id && isRunPending(status));
                const pos = st?.posicao_na_fila ?? r.posicao_na_fila;
                const detail = st?.error || st?.message || st?.robot_message || r.message;
                return (
                  <li key={r.consulta} className="flex items-start gap-2 text-sm">
                    {waiting ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                      : r.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                      : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{operationLabel(r.consulta)} {competenciaLabel(r.competencia)}: </span>
                      <span className={waiting ? "text-muted-foreground" : r.ok ? "" : "text-destructive"}>{detail}</span>
                      {info && <Badge className={`ml-2 ${TONE_CLASS[info.tone]}`}>{info.label}</Badge>}
                      {waiting && typeof pos === "number" && pos > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" />posição {pos} na fila</span>
                      )}
                      {r.run_id && <span className="block text-xs text-muted-foreground">Execução {r.run_id}</span>}
                      {r.run_id && canCancelRun(status) && (
                        <Button size="sm" variant="ghost" className="mt-1 h-7 px-2 text-xs" disabled={cancelling === r.run_id} onClick={() => cancel(r.run_id as string)}>
                          {cancelling === r.run_id ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Ban className="mr-1 h-3 w-3" />}Cancelar consulta
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Fechar</Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Bot className="mr-2 h-4 w-4" />}
            {busy ? "Enviando…" : "Buscar notas"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
