import { toast } from "sonner";
import CertificateCard from "@/components/fiscal/CertificateCard";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Building2, ChevronDown, CloudUpload, Eye, EyeOff, HelpCircle, Info, Loader2, Search,
} from "lucide-react";
import {
  ISSUE_TYPES, TAXATION_TYPES, TAX_LOCATIONS, useServiceInvoiceSettings,
} from "@/hooks/useServiceInvoices";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface City { code?: number | string; name?: string; state?: string }

const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Botão de ajuda com explicação de onde obter a informação. */
function Help({ text }: { text: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Onde encontrar esta informação"
          className="inline-flex h-4 w-4 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 text-xs leading-relaxed">
        {text}
      </PopoverContent>
    </Popover>
  );
}

function FieldLabel({ children, help, className }: { children: React.ReactNode; help: string; className?: string }) {
  return (
    <Label className={`flex items-center gap-1.5 ${className ?? ""}`}>
      {children}
      <Help text={help} />
    </Label>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export default function ServiceInvoiceSettingsCard({ companyId }: { companyId: string }) {
  const { settings, isLoading, save, syncWithSpedy, searchCities } = useServiceInvoiceSettings(companyId);
  const { data: companyRegime } = useQuery({
    queryKey: ["company-regime", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data } = await supabase
        .from("companies").select("regime_tributario").eq("id", companyId).maybeSingle();
      return (data?.regime_tributario ?? "") as string;
    },
  });
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<City[]>([]);
  const [showOptionalProvider, setShowOptionalProvider] = useState(false);

  const [form, setForm] = useState({
    issue_type: "annfs",
    provider_name: "",
    provider_username: "",
    rps_series: "",
    rps_next_number: "",
    auth_number: "",
    batch_number: "",
    city_code: "",
    city_name: "",
    city_state: "",
    default_federal_service_code: "",
    default_national_taxation_code: "",
    default_city_service_code: "",
    default_cnae_code: "",
    default_taxation_type: "taxationInMunicipality",
    default_tax_location: "companyMunicipality",
    default_iss_rate: "0",
    simples_nacional_optante: false,
    send_email_to_customer: true,
  });

  useEffect(() => {
    if (!settings) return;
    setForm({
      issue_type: settings.issue_type ?? "annfs",
      provider_name: settings.provider_name ?? "",
      provider_username: settings.provider_username ?? "",
      rps_series: settings.rps_series ?? "",
      rps_next_number: settings.rps_next_number != null ? String(settings.rps_next_number) : "",
      auth_number: settings.auth_number ?? "",
      batch_number: settings.batch_number != null ? String(settings.batch_number) : "",
      city_code: settings.city_code ?? "",
      city_name: settings.city_name ?? "",
      city_state: settings.city_state ?? "",
      default_federal_service_code: settings.default_federal_service_code ?? "",
      default_national_taxation_code: settings.default_national_taxation_code ?? "",
      default_city_service_code: settings.default_city_service_code ?? "",
      default_cnae_code: settings.default_cnae_code ?? "",
      default_taxation_type: settings.default_taxation_type ?? "taxationInMunicipality",
      default_tax_location: settings.default_tax_location ?? "companyMunicipality",
      default_iss_rate: String(settings.default_iss_rate ?? 0),
      simples_nacional_optante: (settings as any).simples_nacional_optante ?? false,
      send_email_to_customer: settings.send_email_to_customer ?? true,
    });
  }, [settings]);

  const isNational = form.issue_type === "annfs";
  const regimeNorm = norm(companyRegime ?? "");
  const companyIsSimples = regimeNorm.includes("simples");
  const regimeConflict = !!regimeNorm && companyIsSimples !== form.simples_nacional_optante;
  const isCityWebsite = form.issue_type === "website";
  const isAlternative = form.issue_type === "alt";
  const needsCredentials = isCityWebsite || isAlternative;
  const hasSavedPassword = Boolean(settings?.provider_password_encrypted);

  /** Campos obrigatórios que ainda faltam para o tipo de emissão escolhido. */
  const missing = useMemo(() => {
    const list: string[] = [];
    if (!form.city_code || !form.city_name) list.push("Município de prestação");
    if (!form.default_federal_service_code) list.push("LC 116 padrão");
    if (isNational && !/^\d{6}$/.test(form.default_national_taxation_code)) list.push("cTribNac padrão com 6 dígitos");
    if (needsCredentials) {
      if (!form.provider_name) list.push("Provedor / prefeitura");
      if (!form.provider_username) list.push("Usuário no provedor");
      if (!password && !hasSavedPassword) list.push("Senha no provedor");
    }
    if (isCityWebsite) {
      if (!form.rps_series) list.push("Série do RPS");
      if (!form.rps_next_number) list.push("Próximo RPS");
    }
    return list;
  }, [form, password, hasSavedPassword, needsCredentials, isCityWebsite]);

  /** A Spedy devolve a lista em formatos diferentes (data, items, results, aninhado). */
  const extractCityList = (payload: any): City[] => {
    const seen = new Set<any>();
    const walk = (node: any, depth = 0): any[] | null => {
      if (!node || depth > 5 || typeof node !== "object" || seen.has(node)) return null;
      seen.add(node);
      if (Array.isArray(node)) {
        return node.some((i) => i && typeof i === "object") ? node : null;
      }
      for (const key of ["cities", "data", "items", "results", "value", "records", "list"]) {
        const found = walk(node[key], depth + 1);
        if (found?.length) return found;
      }
      for (const v of Object.values(node)) {
        const found = walk(v, depth + 1);
        if (found?.length) return found;
      }
      return null;
    };
    const raw = walk(payload) ?? [];
    return raw
      .map((c: any) => ({
        code: c.code ?? c.ibgeCode ?? c.cityCode ?? c.id ?? c.codigoIbge ?? c.codigo ?? "",
        name: c.name ?? c.cityName ?? c.description ?? c.nome ?? c.municipio ?? "",
        state: (c.state ?? c.uf ?? c.stateAbbreviation ?? c.estado ?? "").toString().toUpperCase(),
      }))
      .filter((c: City) => c.name);
  };

  /** Fallback público do IBGE quando a Spedy não retorna municípios. */
  const searchIbgeCities = async (term: string): Promise<City[]> => {
    try {
      const res = await fetch("https://servicodados.ibge.gov.br/api/v1/localidades/municipios");
      if (!res.ok) return [];
      const all = await res.json();
      const t = norm(term);
      return (all as any[])
        .filter((m) => norm(m.nome).includes(t))
        .slice(0, 60)
        .map((m) => ({
          code: String(m.id),
          name: m.nome,
          state: m.microrregiao?.mesorregiao?.UF?.sigla
            ?? m["regiao-imediata"]?.["regiao-intermediaria"]?.UF?.sigla
            ?? "",
        }));
    } catch {
      return [];
    }
  };

  const handleSearchCities = async () => {
    const term = cityQuery.trim();
    if (term.length < 3) {
      toast.error("Digite ao menos 3 letras do município");
      return;
    }
    let list: City[] = [];
    try {
      const result: any = await searchCities.mutateAsync(term);
      list = extractCityList(result);
    } catch {
      list = [];
    }
    const ibge = await searchIbgeCities(term);
    // Mescla Spedy + IBGE para nunca perder um município (ex.: São Luís/MA).
    const byKey = new Map<string, City>();
    for (const c of [...list, ...ibge]) {
      const key = `${norm(String(c.name ?? ""))}|${String(c.state ?? "").toUpperCase()}`;
      if (!byKey.has(key)) byKey.set(key, c);
    }
    const t = norm(term);
    list = [...byKey.values()].sort((a, b) => {
      const rank = (c: City) => {
        const n = norm(String(c.name ?? ""));
        return n === t ? 0 : n.startsWith(t) ? 1 : 2;
      };
      return rank(a) - rank(b) || String(a.name).localeCompare(String(b.name));
    }).slice(0, 40);
    setCityResults(list);
    if (!list.length) toast.error("Nenhum município encontrado para esse termo.");
  };

  const handleSave = () =>
    save.mutate({
      issue_type: form.issue_type,
      provider_name: form.provider_name || null,
      provider_username: form.provider_username || null,
      rps_series: form.rps_series || null,
      rps_next_number: form.rps_next_number ? parseInt(form.rps_next_number) : null,
      auth_number: form.auth_number || null,
      batch_number: form.batch_number ? parseInt(form.batch_number) : null,
      city_code: form.city_code || null,
      city_name: form.city_name || null,
      city_state: form.city_state || null,
      default_federal_service_code: form.default_federal_service_code || null,
      default_national_taxation_code: form.default_national_taxation_code || null,
      default_city_service_code: form.default_city_service_code || null,
      default_cnae_code: form.default_cnae_code || null,
      default_taxation_type: form.default_taxation_type,
      default_tax_location: form.default_tax_location,
      default_iss_rate: parseFloat(form.default_iss_rate) || 0,
      simples_nacional_optante: form.simples_nacional_optante,
      send_email_to_customer: form.send_email_to_customer,
      ...(password ? { password } : {}),
    });

  if (isLoading) {
    return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const rpsBlock = (
    <div className="grid gap-4 sm:grid-cols-4">
      <div className="space-y-2">
        <FieldLabel help="Série informada pela prefeitura quando a empresa foi credenciada para emitir nota eletrônica. Se você já emitia por outro sistema, use a mesma série.">
          Série do RPS
        </FieldLabel>
        <Input value={form.rps_series} onChange={(e) => setForm({ ...form, rps_series: e.target.value })} />
      </div>
      <div className="space-y-2">
        <FieldLabel help="Número do próximo RPS a ser usado. Continue a sequência do sistema anterior para a prefeitura não recusar a nota por número duplicado.">
          Próximo RPS
        </FieldLabel>
        <Input type="number" value={form.rps_next_number}
          onChange={(e) => setForm({ ...form, rps_next_number: e.target.value })} />
      </div>
      <div className="space-y-2">
        <FieldLabel help="Exigido apenas por alguns municípios. Consta no termo/protocolo de credenciamento da emissão eletrônica emitido pela prefeitura.">
          Nº de autorização
        </FieldLabel>
        <Input value={form.auth_number} onChange={(e) => setForm({ ...form, auth_number: e.target.value })} />
      </div>
      <div className="space-y-2">
        <FieldLabel help="Número inicial do lote de envio. Só é usado por provedores que trabalham com envio em lote; deixe vazio se a prefeitura não exigir.">
          Nº do lote
        </FieldLabel>
        <Input type="number" value={form.batch_number}
          onChange={(e) => setForm({ ...form, batch_number: e.target.value })} />
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
    <CertificateCard companyId={companyId} compact />
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" /> Configuração de NFS-e</CardTitle>
        <CardDescription>
          Preencha apenas o que o tipo de emissão escolhido exige. Cada campo tem um botão de ajuda com a origem da informação.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {missing.length > 0 && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            <p className="font-medium text-amber-700 dark:text-amber-400">
              Falta preencher para este tipo de emissão:
            </p>
            <p className="mt-1 text-muted-foreground">{missing.join(" · ")}</p>
          </div>
        )}

        <Section
          title="Como a nota é emitida"
          description="Define o caminho usado pela Spedy para transmitir a NFS-e do município."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <FieldLabel help="A Spedy classifica cada município: 'Ambiente Nacional' usa o padrão nacional da NFS-e (autenticação pelo certificado digital A1); 'Sistema próprio da prefeitura' exige login e senha do portal municipal; 'Ambiente alternativo' é usado quando o provedor tem um canal específico. Consulte o município na Spedy para saber qual é o seu.">
                Tipo de emissão
              </FieldLabel>
              <Select value={form.issue_type} onValueChange={(v) => setForm({ ...form, issue_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ISSUE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isNational && (
            <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                No Ambiente Nacional não há usuário e senha de prefeitura: a autenticação é feita pelo
                <strong className="text-foreground"> certificado digital A1</strong> já enviado à Spedy
                (Empresa → Configurações → Emissão Fiscal). A série e o número do DPS são controlados abaixo,
                em “Numeração (RPS / DPS)”, e avançam automaticamente a cada envio.

              </span>
            </div>
          )}
        </Section>

        {needsCredentials && (
          <>
            <Separator />
            <Section
              title="Credenciais da prefeitura"
              description="Mesmo acesso que você usa para emitir nota no portal do município."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <FieldLabel help="Nome do sistema/provedor que a prefeitura usa (ex.: Ginfes, ISSNet, Betha, WebISS). A Spedy informa o provedor ao consultar o município na busca abaixo.">
                    Provedor / prefeitura
                  </FieldLabel>
                  <Input value={form.provider_name} onChange={(e) => setForm({ ...form, provider_name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <FieldLabel help="Login usado para entrar no portal de NFS-e da prefeitura. Costuma ser o CNPJ, o CPF do responsável ou um e-mail cadastrado no credenciamento.">
                    Usuário no provedor
                  </FieldLabel>
                  <Input value={form.provider_username} onChange={(e) => setForm({ ...form, provider_username: e.target.value })} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <FieldLabel help="Senha do mesmo login do portal da prefeitura. Ela é guardada criptografada e enviada à Spedy apenas para emitir as notas.">
                    Senha no provedor
                  </FieldLabel>
                  <div className="relative">
                    <Input type={showPassword ? "text" : "password"} value={password}
                      placeholder={hasSavedPassword ? "Senha salva — digite para alterar" : "Digite a senha"}
                      onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2"
                      onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </Section>
          </>
        )}

        {(isCityWebsite || isNational) && (
          <>
            <Separator />
            <Section
              title="Numeração (RPS / DPS)"
              description="Sequência usada em cada nota. O conjunto série + número + CNPJ não pode se repetir."
            >
              <div className="mb-3 flex gap-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Se a nota for rejeitada com “já existe em uma NFS-e gerada a partir de uma DPS enviada
                  anteriormente”, o número já foi usado. O sistema avança a numeração automaticamente após
                  cada envio; se ainda repetir, informe aqui um <strong className="text-foreground">Próximo RPS</strong>{" "}
                  maior que o último número emitido (ou troque a série).
                </span>
              </div>
              {rpsBlock}
            </Section>
          </>
        )}


        {isAlternative && (
          <>
            <Separator />
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setShowOptionalProvider((v) => !v)}
                className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm font-medium hover:bg-muted"
              >
                Campos opcionais do provedor (RPS e autorização)
                <ChevronDown className={`h-4 w-4 transition-transform ${showOptionalProvider ? "rotate-180" : ""}`} />
              </button>
              {showOptionalProvider && (
                <>
                  <p className="text-xs text-muted-foreground">
                    Preencha somente se o provedor alternativo exigir numeração de RPS ou número de autorização.
                  </p>
                  {rpsBlock}
                </>
              )}
            </div>
          </>
        )}

        <Separator />

        <Section
          title="Município de prestação"
          description="Município onde o serviço é prestado — define a prefeitura destinatária da nota."
        >
          <div className="flex gap-2">
            <Input placeholder="Buscar município (mín. 3 letras)" value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearchCities()} />
            <Button variant="outline" onClick={handleSearchCities} disabled={searchCities.isPending}>
              {searchCities.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
            <Help text="Busque o município na base da Spedy e selecione o resultado: cidade, código IBGE e UF são preenchidos automaticamente, garantindo o código que a prefeitura reconhece." />
          </div>
          {cityResults.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-md border">
              {cityResults.map((c) => (
                <button key={String(c.code)} type="button"
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => {
                    setForm({ ...form, city_code: String(c.code ?? ""), city_name: c.name ?? "", city_state: c.state ?? "" });
                    setCityResults([]);
                  }}>
                  <span>{c.name} / {c.state}</span>
                  <span className="text-xs text-muted-foreground">{c.code}</span>
                </button>
              ))}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label className="text-xs">Cidade</Label>
              <Input value={form.city_name} onChange={(e) => setForm({ ...form, city_name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <FieldLabel className="text-xs" help="Código IBGE de 7 dígitos do município. Preenchido pela busca acima; só edite se você tiver certeza do código correto.">
                Código IBGE
              </FieldLabel>
              <Input value={form.city_code} onChange={(e) => setForm({ ...form, city_code: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">UF</Label>
              <Input maxLength={2} value={form.city_state}
                onChange={(e) => setForm({ ...form, city_state: e.target.value.toUpperCase() })} />
            </div>
          </div>
        </Section>

        <Separator />

        <Section
          title="Padrões tributários (fallback)"
          description="Usados apenas quando o serviço emitido não tiver configuração fiscal própria. O lugar correto de configurar caso a caso é o Catálogo de Serviços."
        >
          <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Cada serviço tem seus próprios LC 116, código municipal, CNAE e alíquotas em
              <strong className="text-foreground"> Empresa → Configurações → Finanças → Catálogo de Serviços (fiscal)</strong>.
              Os valores abaixo só entram quando o serviço não tiver os seus.
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <FieldLabel help="Item da lista da Lei Complementar 116/2003 que descreve o serviço (ex.: 14.01 para manutenção). Confira com a contabilidade ou no CNAE principal da empresa.">
                LC 116 padrão
              </FieldLabel>
              <Input value={form.default_federal_service_code}
                onChange={(e) => setForm({ ...form, default_federal_service_code: e.target.value })} />
            </div>
            <div className="space-y-2">
              <FieldLabel help={isNational
                ? "Ambiente Nacional: informe o cTribNac da tabela nacional da NFS-e (6 dígitos, ex.: 010101). Ele é diferente do cTribMun municipal opcional, que possui 3 dígitos."
                : "Código equivalente na tabela de serviços da própria prefeitura. Aparece no portal municipal ou no alvará/credenciamento; alguns municípios usam o mesmo da LC 116."}>
                {isNational ? "Código de tributação nacional (cTribNac)" : "Código municipal padrão"}
              </FieldLabel>
              <Input value={form.default_national_taxation_code}
                placeholder={isNational ? "010101" : undefined}
                inputMode={isNational ? "numeric" : undefined} maxLength={isNational ? 6 : undefined}
                onChange={(e) => setForm({ ...form, default_national_taxation_code: e.target.value.replace(/\D/g, "") })} />
              {isNational && form.default_national_taxation_code && !/^\d{6}$/.test(form.default_national_taxation_code) && (
                <p className="text-xs text-amber-600">
                  No Ambiente Nacional o cTribNac precisa ter exatamente 6 dígitos. Consulte a tabela nacional ou a contabilidade.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <FieldLabel help="CNAE da atividade de serviço da empresa, disponível no Cartão CNPJ da Receita Federal.">
                CNAE padrão
              </FieldLabel>
              <Input value={form.default_cnae_code}
                onChange={(e) => setForm({ ...form, default_cnae_code: e.target.value })} />
            </div>
            <div className="space-y-2">
              <FieldLabel help="Regime aplicado ao ISS: tributado no município, fora do município, isento, imune, suspenso, exportação ou não incidência. Na dúvida, confirme com a contabilidade.">
                Tributação padrão
              </FieldLabel>
              <Select value={form.default_taxation_type} onValueChange={(v) => setForm({ ...form, default_taxation_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TAXATION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <FieldLabel help="Município onde o ISS é devido: o da empresa, o do tomador ou o da prestação. Depende do item da LC 116 do serviço.">
                Local do ISS padrão
              </FieldLabel>
              <Select value={form.default_tax_location} onValueChange={(v) => setForm({ ...form, default_tax_location: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TAX_LOCATIONS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <FieldLabel help="No Ambiente Nacional a alíquota de ISS só pode ser informada por optantes do Simples Nacional. Nos demais regimes o município aplica a alíquota devida.">
                Regime do prestador
              </FieldLabel>
              <Select
                value={form.simples_nacional_optante ? "simples" : "outros"}
                onValueChange={(v) => setForm({ ...form, simples_nacional_optante: v === "simples" })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="simples">Optante do Simples Nacional</SelectItem>
                  <SelectItem value="outros">Não optante (Lucro Presumido / Real / MEI não SN)</SelectItem>
                </SelectContent>
              </Select>
              {regimeConflict && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
                  <p>
                    O cadastro da empresa está como <b>{companyRegime}</b>, o que diverge do regime
                    selecionado aqui. A emissão usa o cadastro para não repetir a rejeição de alíquota.
                  </p>
                  <Button
                    type="button" variant="outline" size="sm" className="mt-2"
                    onClick={() => setForm({ ...form, simples_nacional_optante: companyIsSimples })}
                  >
                    Alinhar com o cadastro
                  </Button>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <FieldLabel help="Percentual de ISS do município para a atividade (normalmente entre 2% e 5%). Consta na legislação municipal ou no portal da prefeitura.">
                Alíquota ISS padrão (%)
              </FieldLabel>
              <Input type="number" step="0.01" value={form.default_iss_rate}
                disabled={isNational && !form.simples_nacional_optante}
                onChange={(e) => setForm({ ...form, default_iss_rate: e.target.value })} />
              {isNational && !form.simples_nacional_optante && (
                <p className="text-xs text-muted-foreground">
                  Prestador não optante do Simples: a alíquota não é enviada na DPS — o município aplica a alíquota devida.
                </p>
              )}
            </div>
          </div>

        </Section>

        <Separator />

        <Section title="Entrega da nota">
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Enviar NFS-e por e-mail ao tomador</p>
              <p className="text-xs text-muted-foreground">A Spedy dispara o e-mail assim que a nota é autorizada.</p>
            </div>
            <Switch checked={form.send_email_to_customer}
              onCheckedChange={(v) => setForm({ ...form, send_email_to_customer: v })} />
          </div>
        </Section>

        <div className="flex flex-wrap gap-2">
          <Button onClick={handleSave} disabled={save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Salvar configuração
          </Button>
          <Button variant="outline" onClick={() => syncWithSpedy.mutate()} disabled={syncWithSpedy.isPending}>
            {syncWithSpedy.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}
            Enviar para a Spedy
          </Button>
        </div>
      </CardContent>
    </Card>
    </div>
  );
}
