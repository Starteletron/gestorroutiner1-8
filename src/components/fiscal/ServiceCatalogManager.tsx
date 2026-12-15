import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertCircle, Briefcase, FileSpreadsheet, Filter, Loader2, MoreVertical, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SERVICE_MODULES, SERVICE_UNITS, TAXATION_TYPES, TAX_LOCATIONS,
  useServiceCatalog, type ServiceCatalogItem,
} from "@/hooks/useServiceInvoices";
import { useServiceFiscalScenarios } from "@/hooks/useServiceFiscalScenarios";
import { BASE_MODES, SERVICE_REGIMES, computeScenarioTaxes } from "@/lib/fiscal/serviceScenario";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { cn } from "@/lib/utils";
import ServiceImportDialog from "./ServiceImportDialog";


const blank = {
  name: "", code: "", category: "", unit: "UN", default_description: "",
  default_price: "", estimated_minutes: "", modules: [] as string[], emits_nfse: true,
  is_addon: false,
  suggested_amount: "",
  federal_service_code: "", city_service_code: "", national_taxation_code: "", cnae_code: "", nbs_code: "",
  taxation_type: "taxationInMunicipality", tax_location: "companyMunicipality",
  iss_rate: "0", ir_rate: "0", pis_rate: "0", cofins_rate: "0", csll_rate: "0", inss_rate: "0",
  iss_withheld: false, ir_withheld: false, pis_withheld: false,
  cofins_withheld: false, csll_withheld: false, inss_withheld: false,
  service_fiscal_scenario_id: "",
  active: true,
};


const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const labelOf = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((i) => i.value === value)?.label ?? value ?? "—";

const regimeLabel = (regime: string | null | undefined) =>
  SERVICE_REGIMES.find((r) => r.value === regime)?.label ?? (regime || "não informado");

/** Linha rótulo/valor da prévia de tributos. */
const FragmentRow = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <>
    <span>{label}</span>
    <span className={`text-right ${strong ? "font-medium" : "text-muted-foreground"}`}>{value}</span>
  </>
);

/** Um serviço só emite NFS-e quando a contabilidade preencheu LC 116, código municipal e ISS. */
const isFiscalReady = (s: any) =>
  s?.emits_nfse === false
  || (Boolean(String(s?.federal_service_code ?? "").trim())
    && Boolean(String(s?.national_taxation_code ?? "").trim())
    && Number(s?.iss_rate ?? 0) > 0);

export default function ServiceCatalogManager({
  companyId,
  readOnly = false,
  mode = "accounting",
}: { companyId: string; readOnly?: boolean; mode?: "client" | "accounting" }) {
  const isClient = mode === "client";
  const { isDark } = useClientTheme();
  const portalThemeClass = isClient && isDark ? "dark" : undefined;
  const { services, isLoading, save, remove } = useServiceCatalog(companyId);
  const { scenarios } = useServiceFiscalScenarios(companyId);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...blank });
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [onlyPendingFiscal, setOnlyPendingFiscal] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const selectedScenario = useMemo(
    () => scenarios.find((s) => s.id === form.service_fiscal_scenario_id) ?? null,
    [scenarios, form.service_fiscal_scenario_id],
  );

  const [previewAmount, setPreviewAmount] = useState("");
  const [previewReceiverPJ, setPreviewReceiverPJ] = useState(true);

  const parseNum = (v: string) => Number(String(v ?? "").replace(/\./g, "").replace(",", ".")) || 0;
  const previewAmountValue = parseNum(previewAmount)
    || parseNum(form.default_price)
    || parseNum(form.suggested_amount)
    || 1000;

  const scenarioPreview = useMemo(
    () => (selectedScenario
      ? computeScenarioTaxes(selectedScenario, {
          amount: previewAmountValue,
          receiverIsCompany: previewReceiverPJ,
        })
      : null),
    [selectedScenario, previewAmountValue, previewReceiverPJ],
  );

  const totalWithheld = scenarioPreview
    ? scenarioPreview.retentions.ir.amount + scenarioPreview.retentions.csll.amount
      + scenarioPreview.retentions.pis.amount + scenarioPreview.retentions.cofins.amount
      + scenarioPreview.retentions.inss.amount
      + (scenarioPreview.iss.withheld ? scenarioPreview.iss.amount : 0)
    : 0;

  const { data: companyRegime } = useQuery({
    queryKey: ["company-regime", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data } = await supabase
        .from("companies").select("regime_tributario").eq("id", companyId).maybeSingle();
      return (data?.regime_tributario as string | null) ?? null;
    },
  });

  const regimeMismatch = !!(selectedScenario && companyRegime
    && selectedScenario.regime !== companyRegime);




  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (services as any[]).filter((s) => {
      const matchTerm = !term
        || String(s.name ?? "").toLowerCase().includes(term)
        || String(s.code ?? "").toLowerCase().includes(term)
        || String(s.category ?? "").toLowerCase().includes(term)
        || String(s.federal_service_code ?? "").toLowerCase().includes(term);
      const mods: string[] = Array.isArray(s.modules) ? s.modules : [];
      const matchModule = moduleFilter === "all" || mods.includes(moduleFilter);
      const matchPending = !onlyPendingFiscal || !isFiscalReady(s);
      return matchTerm && matchModule && matchPending;
    });
  }, [services, search, moduleFilter, onlyPendingFiscal]);

  const pendingFiscalCount = useMemo(
    () => (services as any[]).filter((s) => !isFiscalReady(s)).length,
    [services],
  );

  const openNew = () => { setEditingId(null); setForm({ ...blank }); setOpen(true); };

  const openEdit = (s: ServiceCatalogItem & Record<string, any>) => {
    setEditingId(s.id);
    setForm({
      name: s.name, code: s.code ?? "", category: s.category ?? "", unit: s.unit ?? "UN",
      default_description: s.default_description ?? "",
      default_price: s.default_price != null ? String(s.default_price) : "",
      estimated_minutes: s.estimated_minutes != null ? String(s.estimated_minutes) : "",
      modules: Array.isArray(s.modules) ? s.modules : [],
      emits_nfse: s.emits_nfse ?? true,
      suggested_amount: s.suggested_amount != null ? String(s.suggested_amount) : "",
      federal_service_code: s.federal_service_code ?? "", city_service_code: s.city_service_code ?? "",
      national_taxation_code: s.national_taxation_code ?? "",
      cnae_code: s.cnae_code ?? "", nbs_code: s.nbs_code ?? "",
      taxation_type: s.taxation_type, tax_location: s.tax_location,
      iss_rate: String(s.iss_rate ?? 0), ir_rate: String(s.ir_rate ?? 0), pis_rate: String(s.pis_rate ?? 0),
      cofins_rate: String(s.cofins_rate ?? 0), csll_rate: String(s.csll_rate ?? 0), inss_rate: String(s.inss_rate ?? 0),
      iss_withheld: s.iss_withheld, ir_withheld: s.ir_withheld, pis_withheld: s.pis_withheld,
      cofins_withheld: s.cofins_withheld, csll_withheld: s.csll_withheld, inss_withheld: s.inss_withheld,
      service_fiscal_scenario_id: (s as any).service_fiscal_scenario_id ?? "",
      is_addon: (s as any).is_addon ?? false,
      active: s.active,

    });
    setOpen(true);
  };

  const num = (v: string) => Number(String(v).replace(",", ".")) || 0;

  const fiscalMissing = form.emits_nfse
    ? [
        !form.federal_service_code.trim() && "código LC 116",
        !form.national_taxation_code.trim() && "código de tributação nacional",
        num(form.iss_rate) <= 0 && "alíquota de ISS",
      ].filter(Boolean) as string[]
    : [];

  const toggleModule = (value: string) => {
    setForm((f) => ({
      ...f,
      modules: f.modules.includes(value) ? f.modules.filter((m) => m !== value) : [...f.modules, value],
    }));
  };

  const handleSave = async () => {
    const price = num(form.default_price);
    /** Campos fiscais só são gravados pela contabilidade; no modo cliente ficam intactos. */
    const fiscalPayload = isClient
      ? {}
      : {
          emits_nfse: form.emits_nfse,
          federal_service_code: form.federal_service_code || null,
          city_service_code: form.city_service_code || null,
          national_taxation_code: form.national_taxation_code || null,
          cnae_code: form.cnae_code || null,
          nbs_code: form.nbs_code || null,
          taxation_type: form.taxation_type,
          tax_location: form.tax_location,
          iss_rate: num(form.iss_rate),
          ir_rate: num(form.ir_rate),
          pis_rate: num(form.pis_rate),
          cofins_rate: num(form.cofins_rate),
          csll_rate: num(form.csll_rate),
          inss_rate: num(form.inss_rate),
          iss_withheld: form.iss_withheld, ir_withheld: form.ir_withheld, pis_withheld: form.pis_withheld,
          cofins_withheld: form.cofins_withheld, csll_withheld: form.csll_withheld, inss_withheld: form.inss_withheld,
          service_fiscal_scenario_id: form.service_fiscal_scenario_id || null,
        };

    await save.mutateAsync({
      id: editingId ?? undefined,
      name: form.name.trim(),
      code: form.code || null,
      category: form.category || null,
      unit: form.unit || "UN",
      default_description: form.default_description || null,
      default_price: price,
      suggested_amount: form.suggested_amount ? num(form.suggested_amount) : price,
      estimated_minutes: form.estimated_minutes ? Number(form.estimated_minutes) : null,
      modules: form.modules.length ? form.modules : ["financeiro"],
      is_addon: form.is_addon,
      ...fiscalPayload,
      active: form.active,
    } as any);
    setOpen(false);
  };

  return (
    <Card className="mobile-native-surface max-sm:contents border-border bg-card text-card-foreground">
      <CardHeader className="hidden flex-row items-start justify-between gap-3 space-y-0 sm:flex sm:p-6">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg sm:text-2xl"><Briefcase className="h-5 w-5 text-primary" /> Serviços</CardTitle>
          <CardDescription className="hidden sm:block">
            {isClient
              ? "Cadastre a descrição, o preço e onde o serviço é usado. Os dados fiscais (LC 116, ISS e retenções) são preenchidos pela contabilidade."
              : "Catálogo central reutilizado no Lava-Jato, Vendas, Cotações, Financeiro e Área do Cliente, com todos os dados exigidos pela NFS-e no Portal Nacional."}
          </CardDescription>
        </div>
        {!readOnly && (
          <div className="flex justify-end gap-1.5">
            <Button size="icon" variant="outline" onClick={() => setImportOpen(true)} aria-label="Importar planilha" title="Importar planilha">
              <FileSpreadsheet className="h-4 w-4" />
            </Button>
            <Button size="icon" onClick={openNew} aria-label="Novo serviço" title="Novo serviço"><Plus className="h-4 w-4" /></Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3 px-0 pb-3 max-sm:contents sm:space-y-4 sm:p-6 sm:pt-0">
        <div className="space-y-3 px-1 sm:hidden">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Catálogo comercial</p>
              <h1 className="font-mobile-heading text-xl font-bold text-foreground">Serviços</h1>
            </div>
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">
              {rows.length} TOTAL
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-11 rounded-xl border-border/80 bg-card/70 pl-10 text-sm text-foreground shadow-none backdrop-blur-xl placeholder:text-muted-foreground focus-visible:ring-primary/50"
              placeholder={isClient ? "Buscar por nome, código ou categoria..." : "Buscar por nome, código, categoria ou LC 116..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between">
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="h-9 w-auto max-w-[220px] gap-2 border-0 bg-transparent px-1 text-xs text-muted-foreground shadow-none focus:ring-0">
                <Filter className="h-3.5 w-3.5 shrink-0" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className={portalThemeClass}>
                <SelectItem value="all">Todos os módulos</SelectItem>
                {SERVICE_MODULES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {!readOnly && (
              <Button variant="ghost" size="icon" onClick={() => setImportOpen(true)} className="h-9 w-9 text-muted-foreground" title="Importar planilha" aria-label="Importar planilha">
                <FileSpreadsheet className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {!isClient && pendingFiscalCount > 0 && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 text-amber-600" />
            <span>
              {pendingFiscalCount} serviço(s) sem configuração fiscal completa (LC 116, código municipal e ISS).
              Eles não podem gerar NFS-e até serem configurados.
            </span>
          </div>
        )}

        <div className="hidden flex-col gap-2 sm:flex sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9"
              placeholder={isClient ? "Buscar por nome, código ou categoria..." : "Buscar por nome, código, categoria ou LC 116..."}
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={moduleFilter} onValueChange={setModuleFilter}>
            <SelectTrigger className="sm:w-56"><SelectValue /></SelectTrigger>
            <SelectContent className={portalThemeClass}>
              <SelectItem value="all">Todos os módulos</SelectItem>
              {SERVICE_MODULES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {!isClient && (
            <Button variant={onlyPendingFiscal ? "default" : "outline"} size="sm" className="sm:w-auto"
              onClick={() => setOnlyPendingFiscal((v) => !v)}>
              Somente pendentes fiscais
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhum serviço encontrado.</p>
        ) : (
          <>
          <div className="hidden sm:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Serviço</TableHead>
                <TableHead>Módulos</TableHead>
                <TableHead className="text-right">Preço</TableHead>
                {isClient ? (
                  <TableHead>Situação fiscal</TableHead>
                ) : (
                  <>
                    <TableHead>LC 116</TableHead>
                    <TableHead className="text-right">ISS</TableHead>
                  </>
                )}
                <TableHead>Status</TableHead>
                {!readOnly && <TableHead className="w-24" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s: any) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{s.name}</p>
                      {s.is_addon && <Badge variant="outline" className="text-[10px]">Adicional</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {[s.code, s.category, s.estimated_minutes ? `${s.estimated_minutes} min` : null]
                        .filter(Boolean).join(" • ") || "—"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(Array.isArray(s.modules) ? s.modules : []).map((m: string) => (
                        <Badge key={m} variant="outline" className="text-[10px]">
                          {SERVICE_MODULES.find((o) => o.value === m)?.label ?? m}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">{brl(s.default_price ?? s.suggested_amount ?? 0)}</TableCell>
                  {isClient ? (
                    <TableCell>
                      {s.emits_nfse === false ? (
                        <Badge variant="secondary" className="text-[10px]">Sem NFS-e</Badge>
                      ) : isFiscalReady(s) ? (
                        <Badge variant="outline" className="border-emerald-500/50 text-[10px] text-emerald-600">
                          Fiscal configurado
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-500/50 text-[10px] text-amber-600">
                          Aguardando contabilidade
                        </Badge>
                      )}
                    </TableCell>
                  ) : (
                    <>
                      <TableCell>{s.federal_service_code || (s.emits_nfse === false ? "Sem NFS-e" : "—")}</TableCell>
                      <TableCell className="text-right">{Number(s.iss_rate ?? 0).toFixed(2)}%</TableCell>
                    </>
                  )}
                  <TableCell>
                    <Badge variant={s.active ? "default" : "secondary"}>{s.active ? "Ativo" : "Inativo"}</Badge>
                  </TableCell>
                  {!readOnly && (
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(s)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" className="text-destructive"
                        onClick={() => remove.mutate(s.id)}><Trash2 className="h-4 w-4" /></Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
          <div className="space-y-2.5 pb-24 sm:hidden">
            {rows.map((s: any) => (
              <div key={s.id} className="group flex min-h-[4.5rem] items-center gap-3 rounded-xl border border-border/70 bg-card/55 px-3 py-2.5 shadow-sm backdrop-blur-xl transition-colors active:bg-accent/70">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Briefcase className="h-4 w-4" />
                </div>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => !readOnly && openEdit(s)}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-mobile-heading text-sm font-semibold text-foreground">{s.name}</p>
                    <span className="shrink-0 text-xs font-bold text-primary">{brl(s.default_price ?? s.suggested_amount ?? 0)}</span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {[s.is_addon ? "Adicional" : null, s.category, s.estimated_minutes ? `${s.estimated_minutes} min` : null, s.active ? "Ativo" : "Inativo"]
                      .filter(Boolean).join(" • ")}
                  </p>
                </button>
                {!readOnly && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={`Ações de ${s.name}`}>
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className={portalThemeClass}>
                      <DropdownMenuItem onClick={() => openEdit(s)}><Pencil className="mr-2 h-4 w-4" />Editar</DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => remove.mutate(s.id)}>
                        <Trash2 className="mr-2 h-4 w-4" />Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            ))}
          </div>
          </>
        )}
      </CardContent>

      {!readOnly && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 sm:hidden">
          <div className="flex items-center rounded-full border border-border/80 bg-card/80 p-1.5 shadow-lg backdrop-blur-xl">
            <Button onClick={openNew} className="h-10 rounded-full px-4 font-mobile-heading text-xs font-bold shadow-md">
              <Plus className="mr-2 h-4 w-4" />
              Novo serviço
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="ml-1 h-10 w-10 rounded-full text-muted-foreground" aria-label="Mais ações">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={portalThemeClass}>
                <DropdownMenuItem onClick={() => setImportOpen(true)}>
                  <FileSpreadsheet className="mr-2 h-4 w-4" />Importar planilha
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={cn("mobile-native-dialog max-h-[90vh] max-w-3xl overflow-y-auto border-border bg-card text-card-foreground", portalThemeClass)}>
          <DialogHeader className="mobile-native-dialog-header">
            <DialogTitle>{editingId ? "Editar serviço" : "Novo serviço"}</DialogTitle>
          </DialogHeader>

          {isClient && (
            <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Informe a descrição, o preço e onde o serviço é usado. Os dados fiscais (LC 116, código municipal,
                CNAE, ISS e retenções) são preenchidos pela contabilidade antes da primeira NFS-e.
              </span>
            </div>
          )}

          <Tabs defaultValue="geral" className="space-y-4">
            <TabsList className={`grid w-full ${isClient ? "grid-cols-2" : "grid-cols-4"}`}>
              <TabsTrigger value="geral">Geral</TabsTrigger>
              {!isClient && <TabsTrigger value="fiscal">Fiscal</TabsTrigger>}
              {!isClient && <TabsTrigger value="tributos">Tributos</TabsTrigger>}
              <TabsTrigger value="disponibilidade">Disponibilidade</TabsTrigger>
            </TabsList>


            <TabsContent value="geral" className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nome *</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Código interno</Label>
                  <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-2">
                  <Label>Categoria</Label>
                  <Input value={form.category} placeholder="Ex.: Lava-Jato"
                    onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Unidade</Label>
                  <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className={portalThemeClass}>
                      {SERVICE_UNITS.map((u) => <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Preço padrão (R$)</Label>
                  <Input value={form.default_price}
                    onChange={(e) => setForm({ ...form, default_price: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Duração (min)</Label>
                  <Input value={form.estimated_minutes}
                    onChange={(e) => setForm({ ...form, estimated_minutes: e.target.value.replace(/\D/g, "") })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Descrição padrão</Label>
                <Textarea rows={2} value={form.default_description}
                  onChange={(e) => setForm({ ...form, default_description: e.target.value })} />
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <Label>Serviço ativo</Label>
                <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-md border p-3">
                <div>
                  <Label>Este serviço é um adicional</Label>
                  <p className="text-xs text-muted-foreground">Quando ativado, aparece automaticamente em Cadastros &gt; Adicionais.</p>
                </div>
                <Switch checked={form.is_addon} onCheckedChange={(v) => setForm({ ...form, is_addon: v })} />
              </div>
            </TabsContent>

            <TabsContent value="fiscal" className="space-y-4">
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label>Emite NFS-e</Label>
                  <p className="text-xs text-muted-foreground">Habilita a emissão pela Spedy no Portal Nacional.</p>
                </div>
                <Switch checked={form.emits_nfse} onCheckedChange={(v) => setForm({ ...form, emits_nfse: v })} />
              </div>

              {fiscalMissing.length > 0 && (
                <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
                  <AlertCircle className="mt-0.5 h-4 w-4 text-destructive" />
                  <span>Para emitir NFS-e informe: {fiscalMissing.join(", ")}.</span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-2">
                  <Label>LC 116 {form.emits_nfse && "*"}</Label>
                  <Input value={form.federal_service_code}
                    onChange={(e) => setForm({ ...form, federal_service_code: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Cód. tributação nacional {form.emits_nfse && "*"}</Label>
                  <Input value={form.national_taxation_code}
                    inputMode="numeric" maxLength={6}
                    onChange={(e) => setForm({ ...form, national_taxation_code: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="space-y-2">
                  <Label>CNAE</Label>
                  <Input value={form.cnae_code} onChange={(e) => setForm({ ...form, cnae_code: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>NBS</Label>
                  <Input value={form.nbs_code} onChange={(e) => setForm({ ...form, nbs_code: e.target.value })} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Tributação</Label>
                  <Select value={form.taxation_type} onValueChange={(v) => setForm({ ...form, taxation_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className={portalThemeClass}>
                      {TAXATION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Local do ISS</Label>
                  <Select value={form.tax_location} onValueChange={(v) => setForm({ ...form, tax_location: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent className={portalThemeClass}>
                      {TAX_LOCATIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Alíquota ISS (%) {form.emits_nfse && "*"}</Label>
                  <Input value={selectedScenario ? String(selectedScenario.iss.rate) : form.iss_rate}
                    disabled={!!selectedScenario}
                    onChange={(e) => setForm({ ...form, iss_rate: e.target.value })} />
                  {selectedScenario && (
                    <p className="text-[11px] text-muted-foreground">Definida pelo cenário fiscal.</p>
                  )}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="tributos" className="space-y-3">
              <div className="space-y-2 rounded-md border p-3">
                <Label>Cenário fiscal de serviço</Label>
                <Select
                  value={form.service_fiscal_scenario_id || "none"}
                  onValueChange={(v) => setForm({ ...form, service_fiscal_scenario_id: v === "none" ? "" : v })}
                >
                  <SelectTrigger><SelectValue placeholder="Sem cenário (usar alíquotas do serviço)" /></SelectTrigger>
                  <SelectContent className={portalThemeClass}>
                    <SelectItem value="none">Sem cenário (usar alíquotas do serviço)</SelectItem>
                    {scenarios.filter((s) => s.ativo).map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome}{s.is_default ? " (padrão)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Com um cenário selecionado, a NFS-e usa o CST, a base e as alíquotas de PIS/COFINS,
                  as retenções federais e o bloco IBS/CBS do cenário. Cadastre os cenários em
                  Empresa › Configuração de Impostos › Serviços.
                </p>
              </div>

              {selectedScenario && scenarioPreview && (
                <div className="space-y-3 rounded-md border p-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Prévia da nota com este cenário</p>
                      <p className="text-xs text-muted-foreground">
                        Mesmos cálculos usados na emissão da NFS-e.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Valor de exemplo</Label>
                        <Input className="h-8 w-32" value={previewAmount}
                          onChange={(e) => setPreviewAmount(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Tomador</Label>
                        <Select value={previewReceiverPJ ? "pj" : "pf"}
                          onValueChange={(v) => setPreviewReceiverPJ(v === "pj")}>
                          <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                          <SelectContent className={portalThemeClass}>
                            <SelectItem value="pj">Pessoa jurídica</SelectItem>
                            <SelectItem value="pf">Pessoa física</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {regimeMismatch && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5" />
                      <span>
                        O cenário é de <b>{regimeLabel(selectedScenario.regime)}</b>, mas a empresa está
                        cadastrada como <b>{regimeLabel(companyRegime)}</b>. Confirme o cenário correto
                        antes de emitir.
                      </span>
                    </div>
                  )}
                  {!scenarioPreview.iss.informed && Number(selectedScenario.iss.rate) > 0 && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5" />
                      <span>
                        O cenário informa alíquota de ISS, mas o Ambiente Nacional só aceita alíquota
                        na DPS para optantes do Simples Nacional/MEI — a alíquota <b>não será enviada</b>
                        e o município aplicará a dele.
                      </span>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-md bg-muted/40 p-2 text-xs">
                      <p className="mb-1 font-medium">ISS</p>
                      <div className="grid grid-cols-2 gap-y-0.5">
                        <span>Tributação</span>
                        <span className="text-right">{labelOf(TAXATION_TYPES, scenarioPreview.iss.taxation_type)}</span>
                        <span>Local de incidência</span>
                        <span className="text-right">{labelOf(TAX_LOCATIONS, scenarioPreview.iss.tax_location)}</span>
                        <span>Alíquota</span>
                        <span className="text-right">
                          {scenarioPreview.iss.informed
                            ? `${scenarioPreview.iss.rate}%`
                            : "definida pelo município"}
                        </span>
                        <span>Base</span>
                        <span className="text-right">{brl(scenarioPreview.iss.base)}</span>
                        <span>Valor</span>
                        <span className="text-right font-medium">
                          {scenarioPreview.iss.informed ? brl(scenarioPreview.iss.amount) : "—"}
                        </span>
                        <span>Situação</span>
                        <span className="text-right">
                          {scenarioPreview.iss.withheld ? "retido pelo tomador" : "destacado (não retido)"}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-md bg-muted/40 p-2 text-xs">
                      <p className="mb-1 font-medium">PIS/COFINS destacados</p>
                      <div className="grid grid-cols-2 gap-y-0.5">
                        <span>CST</span>
                        <span className="text-right">{scenarioPreview.pisCofins.cst || "—"}</span>
                        <span>Base ({labelOf(BASE_MODES, selectedScenario.pis_cofins.base_mode)})</span>
                        <span className="text-right">{brl(scenarioPreview.pisCofins.base)}</span>
                        <span>PIS ({scenarioPreview.pisCofins.pisRate}%)</span>
                        <span className="text-right font-medium">{brl(scenarioPreview.pisCofins.pisAmount)}</span>
                        <span>COFINS ({scenarioPreview.pisCofins.cofinsRate}%)</span>
                        <span className="text-right font-medium">{brl(scenarioPreview.pisCofins.cofinsAmount)}</span>
                      </div>
                    </div>

                    <div className="rounded-md bg-muted/40 p-2 text-xs">
                      <p className="mb-1 font-medium">Retenções do tomador</p>
                      <div className="grid grid-cols-2 gap-y-0.5">
                        {([
                          ["IR", scenarioPreview.retentions.ir],
                          ["CSLL", scenarioPreview.retentions.csll],
                          ["PIS", scenarioPreview.retentions.pis],
                          ["COFINS", scenarioPreview.retentions.cofins],
                          ["INSS", scenarioPreview.retentions.inss],
                        ] as const).map(([label, r]) => (
                          <FragmentRow key={label} label={`${label} (${r.rate}%)`}
                            value={r.withheld ? brl(r.amount) : "não retido"}
                            strong={r.withheld} />
                        ))}
                        <FragmentRow label="ISS"
                          value={scenarioPreview.iss.withheld
                            ? (scenarioPreview.iss.informed ? brl(scenarioPreview.iss.amount) : "retido")
                            : "não retido"}
                          strong={scenarioPreview.iss.withheld} />
                        <span className="mt-1 border-t pt-1">Total retido</span>
                        <span className="mt-1 border-t pt-1 text-right font-medium">{brl(totalWithheld)}</span>
                        <span>Líquido a receber</span>
                        <span className="text-right font-medium">{brl(previewAmountValue - totalWithheld)}</span>
                      </div>
                    </div>

                    <div className="rounded-md bg-muted/40 p-2 text-xs">
                      <p className="mb-1 font-medium">IBS/CBS</p>
                      {scenarioPreview.ibsCbs ? (
                        <div className="grid grid-cols-2 gap-y-0.5">
                          <span>CST / cClassTrib</span>
                          <span className="text-right">
                            {scenarioPreview.ibsCbs.cst || "—"} / {scenarioPreview.ibsCbs.class_trib || "—"}
                          </span>
                          <span>NBS</span>
                          <span className="text-right">{scenarioPreview.ibsCbs.nbs || "—"}</span>
                          <span>
                            Base ({selectedScenario.ibs_cbs.base_mode === "total"
                              ? "valor total"
                              : "líquido, após deduções, descontos e tributos destacados"})
                          </span>
                          <span className="text-right">{brl(scenarioPreview.ibsCbs.base)}</span>
                          <span>CBS ({scenarioPreview.ibsCbs.cbsEffectiveRate}%)</span>
                          <span className="text-right font-medium">{brl(scenarioPreview.ibsCbs.cbsAmount)}</span>
                          <span>IBS UF ({scenarioPreview.ibsCbs.ibsUfEffectiveRate}%)</span>
                          <span className="text-right font-medium">{brl(scenarioPreview.ibsCbs.ibsUfAmount)}</span>
                          <span>IBS Município ({scenarioPreview.ibsCbs.ibsMunEffectiveRate}%)</span>
                          <span className="text-right font-medium">{brl(scenarioPreview.ibsCbs.ibsMunAmount)}</span>
                        </div>
                      ) : (
                        <p className="text-muted-foreground">Não destacado neste cenário.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3 rounded-md border p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Retenções federais padrão</p>
                  {selectedScenario && (
                    <Badge variant="secondary" className="text-[10px]">definido pelo cenário</Badge>
                  )}
                </div>
                {selectedScenario && (
                  <p className="text-xs text-muted-foreground">
                    Estes campos não são usados enquanto houver um cenário selecionado. Ajuste as alíquotas
                    em Empresa › Configuração de Impostos › Serviços.
                  </p>
                )}

                {([
                  ["ir_rate", "ir_withheld", "IR"],
                  ["pis_rate", "pis_withheld", "PIS"],
                  ["cofins_rate", "cofins_withheld", "COFINS"],
                  ["csll_rate", "csll_withheld", "CSLL"],
                  ["inss_rate", "inss_withheld", "INSS"],
                ] as const).map(([rateKey, flagKey, label]) => (
                  <div key={label} className="grid grid-cols-[1fr_120px_auto] items-center gap-3">
                    <Label className="text-xs">{label}</Label>
                    <Input value={form[rateKey] as string} disabled={!!selectedScenario}
                      onChange={(e) => setForm({ ...form, [rateKey]: e.target.value })} />
                    <div className="flex items-center gap-2">
                      <Switch checked={form[flagKey] as boolean} disabled={!!selectedScenario}
                        onCheckedChange={(v) => setForm({ ...form, [flagKey]: v })} />
                      <span className="text-xs text-muted-foreground">Retido</span>
                    </div>
                  </div>
                ))}
                <div className="grid grid-cols-[1fr_120px_auto] items-center gap-3">
                  <Label className="text-xs">ISS</Label>
                  <span className="text-xs text-muted-foreground">conforme alíquota</span>
                  <div className="flex items-center gap-2">
                    <Switch checked={form.iss_withheld} disabled={!!selectedScenario}
                      onCheckedChange={(v) => setForm({ ...form, iss_withheld: v })} />
                    <span className="text-xs text-muted-foreground">Retido</span>
                  </div>
                </div>
              </div>
            </TabsContent>


            <TabsContent value="disponibilidade" className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Selecione em quais áreas do sistema este serviço pode ser utilizado.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SERVICE_MODULES.map((m) => (
                  <button key={m.value} type="button" onClick={() => toggleModule(m.value)}
                    className={`flex items-center justify-between rounded-md border p-3 text-left text-sm transition-colors ${
                      form.modules.includes(m.value) ? "border-primary bg-primary/10" : "hover:bg-muted"
                    }`}>
                    <span>{m.label}</span>
                    <Switch checked={form.modules.includes(m.value)} onCheckedChange={() => toggleModule(m.value)} />
                  </button>
                ))}
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="mobile-native-dialog-footer">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={!form.name.trim() || save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ServiceImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        companyId={companyId}
        mode={mode}
        services={services}
        scenarios={scenarios.map((scenario) => ({ id: scenario.id, nome: scenario.nome }))}
        dark={isClient && isDark}
      />
    </Card>
  );
}
