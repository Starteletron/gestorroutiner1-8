import { useEffect, useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import { useAuth } from "@/contexts/AuthContext";
import { useActiveSefazSync } from "@/hooks/useSefazSync";
import type { OfficeCompany } from "@/hooks/useOfficeCompanies";
import { SEFAZ_DOCUMENTO_LABEL, cnpjBR, monthToCompetencia, todayBrasilia, type SefazDocumento } from "@/lib/central-rules";
import {
  SYNC_MODE_HINT, SYNC_MODE_LABEL, SYNC_OPERACAO_LABEL, syncFormError,
  type SyncForm, type SyncMode, type SyncOperacao,
} from "@/lib/sefaz-sync";
import { createSyncJob, dispatchSyncJob } from "@/lib/sefaz-sync-runner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companies: OfficeCompany[];
  cnpjOf: (companyId: string) => string | null | undefined;
  defaultCompany?: string;
  defaultMonth?: string;
  onStarted?: (jobId: string) => void;
}

export function SefazSyncDialog({ open, onOpenChange, companies, cnpjOf, defaultCompany, defaultMonth, onStarted }: Props) {
  const uid = useId();
  const queryClient = useQueryClient();
  const { user, profile } = useAuth();
  const [companyId, setCompanyId] = useState("");
  const [mode, setMode] = useState<SyncMode>("completa");
  const [ini, setIni] = useState("");
  const [fim, setFim] = useState("");
  const [documento, setDocumento] = useState<SefazDocumento>("NFE");
  const [operacao, setOperacao] = useState<SyncOperacao>("AMBOS");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { active: activeAny } = useActiveSefazSync(companyId || null);
  const active = companyId ? activeAny : null;

  useEffect(() => {
    if (!open) return;
    const m = defaultMonth || todayBrasilia().slice(0, 7);
    setCompanyId(defaultCompany || "");
    setMode("completa");
    setIni(m); setFim(m);
    setDocumento("NFE"); setOperacao("AMBOS"); setProblem(null);
  }, [open, defaultCompany, defaultMonth]);

  const cnpj = cnpjOf(companyId) ?? "";
  const company = companies.find((c) => c.id === companyId);

  const submit = async () => {
    if (busy) return;
    const form: SyncForm = {
      companyId, cnpj, mode,
      competenciaInicial: monthToCompetencia(ini) ?? "",
      competenciaFinal: monthToCompetencia(fim) ?? "",
      documento, operacao, formato: "ZIP",
    };
    const err = syncFormError(form);
    setProblem(err);
    if (err) return;
    if (active) { setProblem("Já existe uma sincronização em andamento para esta empresa. Aguarde a conclusão."); return; }
    setBusy(true);
    try {
      const job = await createSyncJob(form, { id: user?.id ?? null, name: profile?.full_name ?? profile?.email ?? null });
      const { falhas } = await dispatchSyncJob(job);
      if (falhas.length) toast.warning(`${falhas.length} pedido(s) não entraram na fila. Veja o histórico.`);
      else toast.success("Sincronização enviada para a fila do robô.");
      queryClient.invalidateQueries({ queryKey: ["sefaz-sync-jobs"] });
      onStarted?.(job.id);
      onOpenChange(false);
    } catch (e) {
      setProblem((e as Error)?.message || "Não foi possível iniciar a sincronização.");
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!busy) onOpenChange(v); }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><RefreshCw className="h-5 w-5 text-accent" />Sincronizar notas fiscais</DialogTitle>
          <DialogDescription>
            Solicita ao robô da Central SEFAZ uma nova consulta para a empresa. Documentos já cadastrados não são duplicados.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-empresa`}>Empresa</Label>
            <CompanyPicker id={`${uid}-empresa`} companies={companies} value={companyId} onChange={setCompanyId} />
            {company && <p className="text-xs text-muted-foreground">{company.razao_social} · CNPJ {cnpjBR(cnpj)}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-cnpj`}>CNPJ</Label>
            <Input id={`${uid}-cnpj`} value={cnpjBR(cnpj)} readOnly disabled />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-mode`}>Modalidade</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as SyncMode)}>
              <SelectTrigger id={`${uid}-mode`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(SYNC_MODE_LABEL) as SyncMode[]).map((m) => (
                  <SelectItem key={m} value={m}>{SYNC_MODE_LABEL[m]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{SYNC_MODE_HINT[mode]}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-ini`}>Competência inicial</Label>
              <Input id={`${uid}-ini`} type="month" max={todayBrasilia().slice(0, 7)} value={ini} onChange={(e) => setIni(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-fim`}>Competência final</Label>
              <Input id={`${uid}-fim`} type="month" max={todayBrasilia().slice(0, 7)} value={fim} onChange={(e) => setFim(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-op`}>Tipo de operação</Label>
              <Select value={operacao} onValueChange={(v) => setOperacao(v as SyncOperacao)}>
                <SelectTrigger id={`${uid}-op`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(SYNC_OPERACAO_LABEL) as SyncOperacao[]).map((o) => (
                    <SelectItem key={o} value={o}>{SYNC_OPERACAO_LABEL[o]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {active && (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
              Já existe uma sincronização em andamento para esta empresa. Aguarde a conclusão para solicitar outra.
            </p>
          )}
          {problem && <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{problem}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button onClick={submit} disabled={busy || !!active}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Confirmar sincronização
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
