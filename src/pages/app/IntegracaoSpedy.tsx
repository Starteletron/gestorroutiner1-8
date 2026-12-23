import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Loader2,
  Plug,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { OfficeSpedyCredentialsCard } from "@/components/app/config/OfficeSpedyCredentialsCard";
import { useOfficeSpedyCredentialsStatus } from "@/hooks/useOfficeSpedyCredentials";

interface CompanyRow {
  id: string;
  razao_social: string | null;
  cnpj: string | null;
  spedy_company_id: string | null;
  spedy_environment: string | null;
  spedy_connected: boolean | null;
  spedy_company_id_sandbox: string | null;
  spedy_company_id_production: string | null;
  spedy_company_api_key_sandbox_encrypted: string | null;
  spedy_company_api_key_production_encrypted: string | null;
  certificate_status: string | null;
  certificate_environment: string | null;
}

const envLabel = (env?: string | null) => (env === "production" ? "Produção" : "Homologação");

export default function IntegracaoSpedy() {
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const { data: officeStatus = [] } = useOfficeSpedyCredentialsStatus(tenant?.id);

  const { data: companies = [], isLoading } = useQuery({
    queryKey: ["spedy-integration-companies", tenant?.id],
    enabled: !!tenant?.id,
    queryFn: async (): Promise<CompanyRow[]> => {
      const { data, error } = await (supabase as any)
        .from("companies")
        .select(
          "id, razao_social, cnpj, spedy_company_id, spedy_environment, spedy_connected, spedy_company_id_sandbox, spedy_company_id_production, spedy_company_api_key_sandbox_encrypted, spedy_company_api_key_production_encrypted, certificate_status, certificate_environment",
        )
        .eq("tenant_id", tenant!.id)
        .order("razao_social");
      if (error) throw error;
      return (data ?? []) as CompanyRow[];
    },
  });

  const officeProd = !!officeStatus.find((s) => s.environment === "production")?.configured;
  const officeSandbox = !!officeStatus.find((s) => s.environment === "sandbox")?.configured;

  const summary = useMemo(() => {
    let connected = 0;
    let ready = 0;
    for (const c of companies) {
      const env = c.spedy_environment === "production" ? "production" : "sandbox";
      const hasCompanyKey =
        env === "production"
          ? !!c.spedy_company_api_key_production_encrypted
          : !!c.spedy_company_api_key_sandbox_encrypted;
      const isConnected = !!c.spedy_connected && !!c.spedy_company_id;
      if (isConnected) connected += 1;
      if (isConnected && hasCompanyKey && c.certificate_status === "valido") ready += 1;
    }
    return { total: companies.length, connected, ready };
  }, [companies]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Plug className="h-6 w-6 text-primary" /> Integração Spedy
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure a chave da conta do escritório e acompanhe o status de cada empresa na Spedy.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={officeProd ? "default" : "outline"} className={officeProd ? "bg-emerald-600 hover:bg-emerald-600" : ""}>
            Produção: {officeProd ? "configurada" : "pendente"}
          </Badge>
          <Badge variant={officeSandbox ? "default" : "outline"} className={officeSandbox ? "bg-emerald-600 hover:bg-emerald-600" : ""}>
            Homologação: {officeSandbox ? "configurada" : "pendente"}
          </Badge>
        </div>
      </div>

      <OfficeSpedyCredentialsCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-5 w-5" /> Como funciona a integração
          </CardTitle>
          <CardDescription>Fluxo completo, do escritório até a emissão da nota.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-3 md:grid-cols-2">
            {[
              {
                title: "1. Chave da conta (escritório)",
                text: "Você salva acima a chave mestre de cada ambiente. Ela cria e consulta empresas na Spedy e vale para todas as empresas do escritório.",
              },
              {
                title: "2. Empresa na Spedy",
                text: "Em Empresas › [empresa] › Configurações › Finanças › Emissão Fiscal, escolha o ambiente e clique em Criar Empresa na Spedy (ou Sincronizar).",
              },
              {
                title: "3. Chave desta empresa (emissão)",
                text: "Ao criar a empresa, a Spedy devolve a chave de emissão. Use Buscar na Spedy para recuperá-la; se vier mascarada, gere uma nova credencial no painel da Spedy e cole no campo da empresa.",
              },
              {
                title: "4. Certificado A1 e teste",
                text: "Envie o certificado digital no ambiente correto e clique em Testar Configuração. Com tudo verde, a empresa fica pronta para emitir NFS-e, NF-e e NFC-e.",
              },
            ].map((step) => (
              <li key={step.title} className="rounded-lg border border-border bg-muted/20 p-3">
                <p className="text-sm font-semibold">{step.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-5 w-5" /> Empresas do escritório
          </CardTitle>
          <CardDescription>
            {summary.total} empresa(s) · {summary.connected} conectada(s) na Spedy · {summary.ready} pronta(s) para emitir
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando empresas…
            </div>
          ) : companies.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma empresa cadastrada neste escritório.</p>
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border">
              {companies.map((c) => {
                const env = c.spedy_environment === "production" ? "production" : "sandbox";
                const hasCompanyKey =
                  env === "production"
                    ? !!c.spedy_company_api_key_production_encrypted
                    : !!c.spedy_company_api_key_sandbox_encrypted;
                const isConnected = !!c.spedy_connected && !!c.spedy_company_id;
                const certOk = c.certificate_status === "valido";
                const ready = isConnected && hasCompanyKey && certOk;
                return (
                  <div key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.razao_social || "Empresa sem nome"}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.cnpj || "CNPJ não informado"} · Ambiente: {envLabel(c.spedy_environment)}
                        {c.spedy_company_id ? ` · ID Spedy: ${c.spedy_company_id}` : " · sem cadastro na Spedy"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={isConnected ? "default" : "outline"} className={isConnected ? "bg-emerald-600 hover:bg-emerald-600" : ""}>
                        {isConnected ? <CheckCircle2 className="mr-1 h-3 w-3" /> : <XCircle className="mr-1 h-3 w-3" />}
                        {isConnected ? "Conectada" : "Não conectada"}
                      </Badge>
                      <Badge variant={hasCompanyKey ? "secondary" : "outline"}>
                        {hasCompanyKey ? "Chave de emissão ok" : "Sem chave de emissão"}
                      </Badge>
                      <Badge variant={certOk ? "secondary" : "outline"}>
                        {certOk ? "Certificado válido" : "Certificado pendente"}
                      </Badge>
                      {ready ? (
                        <Badge className="bg-emerald-600 hover:bg-emerald-600">Pronta para emitir</Badge>
                      ) : (
                        <Badge variant="outline" className="text-amber-600 dark:text-amber-400">
                          <ShieldAlert className="mr-1 h-3 w-3" /> Pendente
                        </Badge>
                      )}
                    </div>
                    <Button variant="outline" size="sm" onClick={() => navigate(`/app/empresas/${c.id}`)}>
                      Abrir empresa <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Para configurar uma empresa, abra-a e acesse Configurações › Finanças › Emissão Fiscal.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
