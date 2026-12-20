import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, BellRing, Settings2, Users, LayoutDashboard, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CertKpiCards } from "@/components/app/certificados/CertKpiCards";
import { CertDueSection } from "@/components/app/certificados/CertDueSection";
import { CertStatusPie, CertDueBar, CertTypePie } from "@/components/app/certificados/CertCharts";
import { CertAlerts } from "@/components/app/certificados/CertAlerts";
import { CertFilters, EMPTY_FILTERS, type CertFilterState } from "@/components/app/certificados/CertFilters";
import { CertTable } from "@/components/app/certificados/CertTable";
import { CertEditDialog } from "@/components/app/certificados/CertEditDialog";
import { CertHistoryDialog } from "@/components/app/certificados/CertHistoryDialog";
import { CertNotificationCenter } from "@/components/app/certificados/CertNotificationCenter";
import { CertNotificationSettingsPanel } from "@/components/app/certificados/CertNotificationSettingsPanel";
import { CertNotificationRecipientsPanel } from "@/components/app/certificados/CertNotificationRecipientsPanel";
import {
  useCertCompanies, useCertEnvRows, useCertResponsaveis, useCertHistory,
  type CertCompanyRow,
} from "@/hooks/useCertificados";
import {
  useCertNotificationLog, useRunCertNotifications, useCertCompanyNotifSettings,
} from "@/hooks/useCertNotifications";
import { buildCertView } from "@/lib/certificados-view";
import { dueBucket, type DueBucket } from "@/lib/certificados";

export default function GerenciadorCertificados() {
  const navigate = useNavigate();
  const { data: companies = [], isLoading } = useCertCompanies();
  const { data: envRows = [] } = useCertEnvRows();
  const { data: links = [] } = useCertResponsaveis();
  const { data: history = [] } = useCertHistory();
  const { data: notifLog = [], isLoading: logLoading } = useCertNotificationLog();
  const { data: companyNotifSettings = [] } = useCertCompanyNotifSettings();
  const runNotifications = useRunCertNotifications();

  const [filters, setFilters] = useState<CertFilterState>(EMPTY_FILTERS);
  const [dueActive, setDueActive] = useState<DueBucket | null>(null);
  const [editCompany, setEditCompany] = useState<CertCompanyRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyCompany, setHistoryCompany] = useState<CertCompanyRow | null>(null);

  const view = useMemo(() => buildCertView(companies, envRows, links), [companies, envRows, links]);

  const companyById = useMemo(() => {
    const m = new Map<string, CertCompanyRow>();
    for (const c of companies) m.set(c.id, c);
    return m;
  }, [companies]);

  const companyName = (id: string | null) => {
    if (!id) return "—";
    const c = companyById.get(id);
    return c?.razao_social || c?.nome_fantasia || "Empresa";
  };

  const filteredRows = useMemo(() => {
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
      if (filters.tipo !== "todos" && (r.tipo || "") !== filters.tipo) return false;
      if (filters.responsavel !== "todos") {
        const link = links.find((l) => l.company_id === r.companyId && l.responsavel?.id === filters.responsavel);
        if (!link) return false;
      }
      if (filters.periodo !== "todos") {
        const b = dueBucket(r.dias);
        if (filters.periodo === "vencido" && b !== "vencido") return false;
        if (filters.periodo === "7dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 7)) return false;
        if (filters.periodo === "15dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 15)) return false;
        if (filters.periodo === "30dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 30)) return false;
        if (filters.periodo === "futuro" && !(r.dias !== null && r.dias > 30)) return false;
      }
      if (filters.shortcut === "validos" && r.status !== "valido") return false;
      if (filters.shortcut === "vencidos" && r.status !== "vencido") return false;
      if (filters.shortcut === "sem" && r.status !== "sem_certificado") return false;
      if (filters.shortcut === "7dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 7)) return false;
      if (filters.shortcut === "30dias" && !(r.dias !== null && r.dias >= 0 && r.dias <= 30)) return false;
      if (dueActive) {
        if (dueBucket(r.dias) !== dueActive) return false;
      }
      return true;
    });
  }, [view.rows, filters, links, dueActive]);

  const openCompany = (companyId: string) => navigate(`/app/empresas/${companyId}`);
  const openEdit = (companyId: string) => {
    const c = companyById.get(companyId);
    if (!c) return;
    setEditCompany(c);
    setEditOpen(true);
  };
  const openHistory = (companyId: string) => {
    const c = companyById.get(companyId);
    if (!c) return;
    setHistoryCompany(c);
    setHistoryOpen(true);
  };

  const historyRows = useMemo(
    () => (historyCompany ? history.filter((h) => h.company_id === historyCompany.id) : []),
    [history, historyCompany],
  );

  const handleRun = async () => {
    try {
      const res = await runNotifications.mutateAsync("manual");
      toast.success(`Verificação concluída: ${res.sent ?? 0} enviada(s), ${res.failed ?? 0} falha(s), ${res.skipped ?? 0} ignorada(s).`);
    } catch (e) {
      toast.error("Falha ao executar: " + (e as Error).message);
    }
  };

  const companyOptions = useMemo(
    () => companies.map((c) => ({ id: c.id, name: c.razao_social || c.nome_fantasia || "Empresa" })),
    [companies],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground">Gerenciador de Certificados</h1>
            <p className="text-sm text-muted-foreground">Controle de certificados digitais e alertas automáticos de vencimento</p>
          </div>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => window.location.reload()}>
          <RefreshCw className="h-3.5 w-3.5" /> Atualizar
        </Button>
      </div>

      <Tabs defaultValue="visao" className="space-y-4">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="visao" className="gap-1.5"><LayoutDashboard className="h-3.5 w-3.5" /> Visão geral</TabsTrigger>
          <TabsTrigger value="notificacoes" className="gap-1.5"><BellRing className="h-3.5 w-3.5" /> Central de Notificações</TabsTrigger>
          <TabsTrigger value="config" className="gap-1.5"><Settings2 className="h-3.5 w-3.5" /> Configurações</TabsTrigger>
          <TabsTrigger value="destinatarios" className="gap-1.5"><Users className="h-3.5 w-3.5" /> Destinatários</TabsTrigger>
        </TabsList>

        <TabsContent value="visao" className="space-y-4">
          <CertKpiCards kpis={view.kpis} onFilter={(s) => setFilters({ ...EMPTY_FILTERS, shortcut: s as CertFilterState["shortcut"] })} />
          <CertDueSection counts={view.dueCounts} active={dueActive} onSelect={(b) => setDueActive((cur) => (cur === b ? null : b))} />
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2 grid gap-4 md:grid-cols-2">
              <CertStatusPie data={view.statusData} />
              <CertTypePie data={view.typeData} />
              <div className="md:col-span-2">
                <CertDueBar data={view.monthData} />
              </div>
            </div>
            <CertAlerts alerts={view.alerts} onOpenCompany={openCompany} />
          </div>
          <Card className="shadow-sm">
            <CardContent className="space-y-4 pt-5">
              <CertFilters value={filters} onChange={setFilters} responsaveis={view.responsaveis} total={filteredRows.length} />
              {isLoading ? (
                <div className="py-12 text-center text-sm text-muted-foreground">Carregando certificados...</div>
              ) : (
                <CertTable
                  rows={filteredRows}
                  onEdit={openEdit}
                  onView={openCompany}
                  onHistory={openHistory}
                  onRenew={openEdit}
                  onOpenCompany={openCompany}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notificacoes">
          <CertNotificationCenter
            rows={notifLog}
            companyName={companyName}
            loading={logLoading}
            onRun={handleRun}
            running={runNotifications.isPending}
          />
        </TabsContent>

        <TabsContent value="config">
          <CertNotificationSettingsPanel />
        </TabsContent>

        <TabsContent value="destinatarios">
          <CertNotificationRecipientsPanel companies={companyOptions} companySettings={companyNotifSettings} />
        </TabsContent>
      </Tabs>

      <CertEditDialog company={editCompany} open={editOpen} onOpenChange={setEditOpen} />
      <CertHistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        title={historyCompany?.razao_social || historyCompany?.nome_fantasia || "Empresa"}
        rows={historyRows}
      />
    </div>
  );
}
