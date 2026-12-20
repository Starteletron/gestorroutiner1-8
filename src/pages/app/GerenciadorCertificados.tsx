import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, ShieldCheck, History, Plus } from "lucide-react";
import { useCertCompanies, useCertEnvRows, useCertResponsaveis, useCertHistory } from "@/hooks/useCertificados";
import { buildCertView } from "@/lib/certificados-view";
import { dueBucket, type DueBucket } from "@/lib/certificados";
import { CertKpiCards } from "@/components/app/certificados/CertKpiCards";
import { CertDueSection } from "@/components/app/certificados/CertDueSection";
import { CertStatusPie, CertDueBar, CertTypePie } from "@/components/app/certificados/CertCharts";
import { CertAlerts } from "@/components/app/certificados/CertAlerts";
import { CertTable, type CertRowView } from "@/components/app/certificados/CertTable";
import { CertFilters, EMPTY_FILTERS, type CertFilterState, type CertShortcut } from "@/components/app/certificados/CertFilters";
import { CertEditDialog } from "@/components/app/certificados/CertEditDialog";
import { CertHistoryDialog } from "@/components/app/certificados/CertHistoryDialog";

const GerenciadorCertificados = () => {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filters, setFilters] = useState<CertFilterState>(EMPTY_FILTERS);
  const [dueFilter, setDueFilter] = useState<DueBucket | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);

  const companiesQ = useCertCompanies();
  const envQ = useCertEnvRows();
  const linksQ = useCertResponsaveis();
  const historyQ = useCertHistory();

  const view = useMemo(
    () => buildCertView(companiesQ.data ?? [], envQ.data ?? [], linksQ.data ?? []),
    [companiesQ.data, envQ.data, linksQ.data],
  );

  const isLoading = companiesQ.isLoading || envQ.isLoading || linksQ.isLoading;
  const hasError = companiesQ.isError || envQ.isError;

  const applyShortcut = (shortcut: string) => {
    setDueFilter(null);
    setFilters({ ...EMPTY_FILTERS, shortcut: shortcut as CertShortcut });
  };

  const applyDueBucket = (bucket: DueBucket) => {
    setFilters({ ...EMPTY_FILTERS, shortcut: "todos" });
    setDueFilter((cur) => (cur === bucket ? null : bucket));
  };

  const filtered: CertRowView[] = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return view.rows.filter((r) => {
      if (q) {
        const hay = `${r.name} ${r.fantasia || ""}`.toLowerCase();
        const cnpjDigits = (r.cnpj || "").replace(/\D/g, "");
        const matchText = hay.includes(q);
        const matchCnpj = qDigits.length > 0 && cnpjDigits.includes(qDigits);
        if (!matchText && !matchCnpj) return false;
      }
      if (filters.status !== "todos" && r.status !== filters.status) return false;
      if (filters.tipo !== "todos") {
        const tipo = r.tipo || "";
        if (filters.tipo === "OUTRO" ? ["A1_PJ", "A1_PF", "A3_PJ", "A3_PF", "A1", "A3"].includes(tipo) : tipo !== filters.tipo) return false;
      }
      if (filters.responsavel !== "todos") {
        const resp = view.responsavelByCompany.get(r.companyId);
        const target = view.responsaveis.find((x) => x.id === filters.responsavel)?.nome;
        if (!resp || resp !== target) return false;
      }
      if (filters.periodo !== "todos") {
        const d = r.dias;
        if (d === null) return false;
        if (filters.periodo === "vencido" && d >= 0) return false;
        if (filters.periodo === "7dias" && !(d >= 0 && d <= 7)) return false;
        if (filters.periodo === "15dias" && !(d >= 0 && d <= 15)) return false;
        if (filters.periodo === "30dias" && !(d >= 0 && d <= 30)) return false;
        if (filters.periodo === "futuro" && d <= 30) return false;
      }
      if (filters.shortcut === "validos" && r.status !== "valido") return false;
      if (filters.shortcut === "vencidos" && r.status !== "vencido") return false;
      if (filters.shortcut === "sem" && r.status !== "sem_certificado") return false;
      if (filters.shortcut === "7dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 7)) return false;
      if (filters.shortcut === "30dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 30)) return false;
      if (dueFilter && dueBucket(r.dias) !== dueFilter) return false;
      return true;
    });
  }, [view, filters, dueFilter]);

  const editCompany = editId ? (companiesQ.data ?? []).find((c) => c.id === editId) ?? null : null;
  const historyRows = historyId ? (historyQ.data ?? []).filter((h) => h.company_id === historyId) : [];
  const historyTitle = historyId
    ? (companiesQ.data ?? []).find((c) => c.id === historyId)?.razao_social || "Empresa"
    : "";

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["cert-manager-companies"] });
    qc.invalidateQueries({ queryKey: ["cert-manager-env-rows"] });
    qc.invalidateQueries({ queryKey: ["cert-manager-responsaveis"] });
    qc.invalidateQueries({ queryKey: ["cert-manager-history"] });
    toast.success("Indicadores atualizados");
  };

  const openCompany = (companyId: string) => navigate(`/app/empresas/${companyId}`);

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary" />
            Gerenciador de Certificados
          </h1>
          <p className="text-sm text-muted-foreground">
            Centro de controle dos certificados digitais das empresas atendidas pelo escritório
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={refreshAll}>
            <RefreshCw className="mr-2 h-4 w-4" /> Atualizar status
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate("/app/empresas")}>
            <Plus className="mr-2 h-4 w-4" /> Cadastrar certificado
          </Button>
        </div>
      </div>

      {hasError && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex items-center justify-between gap-3 py-4">
            <p className="text-sm text-destructive">Não foi possível carregar os certificados.</p>
            <Button size="sm" variant="outline" onClick={refreshAll}>Tentar novamente</Button>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-[132px] animate-pulse rounded-xl border border-border bg-muted/40" />
          ))}
        </div>
      ) : (
        <CertKpiCards kpis={view.kpis} onFilter={applyShortcut} />
      )}

      <CertDueSection counts={view.dueCounts} active={dueFilter} onSelect={applyDueBucket} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <CertStatusPie data={view.statusData} />
          <CertTypePie data={view.typeData} />
        </div>
        <CertAlerts alerts={view.alerts} onOpenCompany={openCompany} />
      </div>

      <CertDueBar data={view.monthData} />

      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <History className="h-4 w-4 text-primary" /> Empresas e certificados
            <Badge variant="outline" className="ml-1">{filtered.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <CertFilters
            value={filters}
            onChange={(v) => { setFilters(v); setDueFilter(null); }}
            responsaveis={view.responsaveis}
            total={filtered.length}
          />
          {isLoading ? (
            <div className="space-y-2 py-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-muted/40" />
              ))}
            </div>
          ) : (
            <CertTable
              rows={filtered}
              onEdit={(id) => setEditId(id)}
              onView={(id) => openCompany(id)}
              onHistory={(id) => setHistoryId(id)}
              onRenew={(id) => setEditId(id)}
              onOpenCompany={openCompany}
            />
          )}
        </CardContent>
      </Card>

      <p className="pb-2 text-xs text-muted-foreground">Gerenciador de Certificados · GestorRoutine</p>

      <CertEditDialog company={editCompany} open={!!editId} onOpenChange={(v) => !v && setEditId(null)} />
      <CertHistoryDialog
        open={!!historyId}
        onOpenChange={(v) => !v && setHistoryId(null)}
        title={historyTitle}
        rows={historyRows}
      />
    </div>
  );
};

export default GerenciadorCertificados;
