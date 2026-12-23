import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { AlertCircle, CheckCircle2, FileKey, Loader2 } from "lucide-react";
import { useOfficeSpedyCredentialsStatus, syncOfficeSpedyKeyToFiscalSettings } from "@/hooks/useOfficeSpedyCredentials";

const CERT_FIELDS =
  "id, tenant_id, spedy_company_id, spedy_environment, spedy_api_key_encrypted, spedy_api_key_production_encrypted, spedy_api_key_sandbox_encrypted, spedy_company_api_key_encrypted, spedy_company_api_key_sandbox_encrypted, spedy_company_api_key_production_encrypted, certificate_status, certificate_environment, certificate_valid_until, certificate_holder_name, certificate_document, certificate_uploaded_at, certificate_last_validation_at, certificate_message";

/** Estado do certificado A1 da empresa, considerando o ambiente ativo da Spedy. */
export function useCompanyCertificate(companyId?: string) {
  const query = useQuery({
    queryKey: ["company-certificate", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("companies").select(CERT_FIELDS).eq("id", companyId).maybeSingle();
      if (error) throw error;
      return data as any;
    },
  });

  const company = query.data;
  const activeEnv = company?.spedy_environment === "production" ? "production" : "sandbox";
  const certEnvRaw = company?.certificate_environment as string | null;
  const certEnv = certEnvRaw ? (certEnvRaw === "production" ? "production" : "sandbox") : null;
  const envMismatch = !!certEnv && certEnv !== activeEnv;
  const uploaded = (!!company?.certificate_uploaded_at || company?.certificate_status === "valido") && !envMismatch;
  const valid =
    company?.certificate_status === "valido" && !envMismatch &&
    (!company?.certificate_valid_until || new Date(company.certificate_valid_until) > new Date());
  const companyKeyLinked = !!(company?.spedy_company_api_key_encrypted
    || (activeEnv === "production" ? company?.spedy_company_api_key_production_encrypted : company?.spedy_company_api_key_sandbox_encrypted));

  return {
    ...query,
    company,
    activeEnv,
    activeEnvLabel: activeEnv === "production" ? "Produção" : "Homologação",
    certEnvLabel: certEnv ? (certEnv === "production" ? "Produção" : "Homologação") : null,
    envMismatch,
    uploaded,
    valid,
    companyKeyLinked,
    readyToIssue: valid && companyKeyLinked && !!company?.spedy_company_id,
  };
}

/** Certificados guardados por ambiente (Produção e Homologação). */
export function useCompanyCertificatesByEnv(companyId?: string) {
  return useQuery({
    queryKey: ["company-certificates-env", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("company_certificates")
        .select("environment, certificate_status, certificate_valid_until, certificate_holder_name, certificate_document, certificate_uploaded_at")
        .eq("company_id", companyId);
      if (error) throw error;
      const rows = (data ?? []) as any[];
      return {
        production: rows.find((r) => r.environment === "production") ?? null,
        sandbox: rows.find((r) => r.environment === "sandbox") ?? null,
      };
    },
  });
}


/**
 * Card único de certificado digital A1 — o mesmo certificado vale para NF-e/NFC-e e NFS-e.
 * Quando já está válido no ambiente ativo, o formulário de envio fica oculto.
 */
export default function CertificateCard({
  companyId,
  compact = false,
}: { companyId: string; compact?: boolean }) {
  const qc = useQueryClient();
  const cert = useCompanyCertificate(companyId);
  const certsByEnv = useCompanyCertificatesByEnv(companyId);
  const [pfxFile, setPfxFile] = useState<File | null>(null);
  const [certPassword, setCertPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const company = cert.company;
  const officeKeys = useOfficeSpedyCredentialsStatus(company?.tenant_id ?? null);
  const officeKeyActive = !!officeKeys.data?.find((k) => k.environment === cert.activeEnv)?.configured;
  const companyKeyActive = cert.activeEnv === "production"
    ? !!company?.spedy_api_key_production_encrypted
    : !!company?.spedy_api_key_sandbox_encrypted;
  const hasKey = !!company?.spedy_api_key_encrypted || companyKeyActive || officeKeyActive;
  const hasSpedy = !!company?.spedy_company_id;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["company-certificate", companyId] });
    qc.invalidateQueries({ queryKey: ["company-certificates-env", companyId] });
    qc.invalidateQueries({ queryKey: ["fiscal-company", companyId] });
  };


  async function callAction(action: string, extra?: Record<string, unknown>) {
    setBusy(action);
    try {
      let { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        const refreshed = await supabase.auth.refreshSession();
        sessionData = refreshed.data as any;
      }
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Sessão expirada. Faça login novamente.");
      // Garante que a chave da conta do escritório esteja disponível para a Spedy.
      try {
        await syncOfficeSpedyKeyToFiscalSettings(company?.tenant_id ?? null);
      } catch { /* segue com a chave da empresa */ }
      const { data, error } = await supabase.functions.invoke("spedy-company-config", {
        body: { action, company_id: companyId, ...extra },
        headers: { Authorization: `Bearer ${token}` },
      });
      if (error) {
        const ctx: any = (error as any)?.context;
        let detail: any = null;
        try { detail = ctx && typeof ctx.text === "function" ? JSON.parse(await ctx.text()) : null; } catch { /* ignore */ }
        throw new Error(detail?.message || detail?.error || error.message);
      }
      if (data?.ok === false || data?.error) throw new Error(data?.message || data?.error || "Falha na Spedy");
      toast.success("Operação concluída");
      invalidate();
      return data;
    } catch (e: any) {
      toast.error(e?.message || "Falha na operação", { duration: 10000 });
    } finally { setBusy(null); }
  }

  async function uploadCert() {
    if (!pfxFile) return toast.error("Selecione o arquivo .PFX");
    if (!certPassword) return toast.error("Informe a senha do certificado");
    const buf = await pfxFile.arrayBuffer();
    let binary = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    const result = await callAction("upload_certificate", {
      certificate_base64: btoa(binary),
      certificate_filename: pfxFile.name,
      certificate_password: certPassword,
    });
    if (!result?.ok) return;
    setCertPassword(""); setPfxFile(null); setShowForm(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  if (cert.isLoading) {
    return (
      <Card><CardContent className="p-6 text-sm text-muted-foreground">Carregando certificado...</CardContent></Card>
    );
  }
  if (!company) return null;

  const needsUpload = !cert.valid || cert.envMismatch;
  const formVisible = needsUpload || showForm;

  return (
    <Card>
      <CardHeader className={compact ? "pb-3" : undefined}>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileKey className="h-5 w-5" /> Certificado Digital A1
          {cert.valid ? (
            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Configurado</Badge>
          ) : (
            <Badge variant="outline" className="border-amber-500/50 text-amber-600">Pendente</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 text-sm md:grid-cols-3">
          <div><span className="text-muted-foreground">Status:</span>{" "}
            <Badge className={company.certificate_status === "valido" ? "bg-emerald-600 text-white hover:bg-emerald-600" : "bg-muted text-muted-foreground"}>
              {company.certificate_status || "nao_enviado"}
            </Badge>
          </div>
          <div><span className="text-muted-foreground">Validade:</span> {company.certificate_valid_until ? new Date(company.certificate_valid_until).toLocaleDateString("pt-BR") : "—"}</div>
          <div><span className="text-muted-foreground">Titular:</span> {company.certificate_holder_name || "—"}</div>
          <div><span className="text-muted-foreground">CNPJ do cert.:</span> {company.certificate_document || "—"}</div>
          <div><span className="text-muted-foreground">Envio:</span> {company.certificate_uploaded_at ? new Date(company.certificate_uploaded_at).toLocaleString("pt-BR") : "—"}</div>
          <div><span className="text-muted-foreground">Última validação:</span> {company.certificate_last_validation_at ? new Date(company.certificate_last_validation_at).toLocaleString("pt-BR") : "—"}</div>
          <div><span className="text-muted-foreground">Ambiente do certificado:</span> {cert.certEnvLabel || "não registrado"}</div>
          <div><span className="text-muted-foreground">Ambiente ativo:</span> {cert.activeEnvLabel}</div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(["production", "sandbox"] as const).map((env) => {
            const row = (certsByEnv.data as any)?.[env] ?? null;
            const label = env === "production" ? "Produção" : "Homologação";
            const ok = row?.certificate_status === "valido" && (!row?.certificate_valid_until || new Date(row.certificate_valid_until) > new Date());
            return (
              <div key={env} className="rounded-md border p-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">Certificado — {label}</span>
                  {cert.activeEnv === env && <Badge variant="secondary">Ativo</Badge>}
                  {ok ? (
                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Configurado</Badge>
                  ) : (
                    <Badge variant="outline" className="border-amber-500/50 text-amber-600">{row ? (row.certificate_status || "pendente") : "não enviado"}</Badge>
                  )}
                </div>
                <p className="mt-1 text-muted-foreground">
                  Validade: {row?.certificate_valid_until ? new Date(row.certificate_valid_until).toLocaleDateString("pt-BR") : "—"}
                  {" • "}Titular: {row?.certificate_holder_name || "—"}
                </p>
                <p className="text-muted-foreground">Envio: {row?.certificate_uploaded_at ? new Date(row.certificate_uploaded_at).toLocaleString("pt-BR") : "—"}</p>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Cada ambiente guarda o seu próprio certificado: ao alternar entre Produção e Homologação, o certificado daquele ambiente volta automaticamente, sem precisar reenviar.
        </p>

        {company.certificate_message && <p className="text-xs text-muted-foreground">{company.certificate_message}</p>}

        {cert.envMismatch && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4" /> Certificado enviado em {cert.certEnvLabel}</p>
            <p className="mt-1 text-muted-foreground">
              Homologação e Produção são contas separadas na Spedy: o certificado enviado em {cert.certEnvLabel} não vale em {cert.activeEnvLabel}.
              Envie novamente o arquivo .PFX com o ambiente {cert.activeEnvLabel} ativo.
            </p>
          </div>
        )}

        {cert.valid && !showForm && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Certificado já configurado em {cert.activeEnvLabel} — vale para NF-e, NFC-e e NFS-e. Não é preciso enviar de novo.</span>
          </div>
        )}

        {cert.valid && !cert.companyKeyLinked && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4" /> Certificado válido, mas a chave própria da empresa está pendente</p>
            <p className="mt-1 text-muted-foreground">
              Para impedir emissão com o CNPJ de outra empresa, vincule novamente a chave desta empresa na configuração da Spedy.
            </p>
          </div>
        )}

        {formVisible && (
          <>
            <Separator />
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <Label>Arquivo .PFX</Label>
                <Input ref={fileRef} type="file" accept=".pfx,.p12" onChange={(e) => setPfxFile(e.target.files?.[0] ?? null)} />
              </div>
              <div>
                <Label>Senha do certificado</Label>
                <Input type="password" value={certPassword} onChange={(e) => setCertPassword(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              O certificado será enviado para o ambiente <strong>{cert.activeEnvLabel}</strong> da Spedy.
            </p>
          </>
        )}

        <div className="flex flex-wrap gap-2">
          {formVisible && (
            <Button onClick={uploadCert} disabled={!pfxFile || !certPassword || busy !== null || !hasKey}>
              {busy === "upload_certificate" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Enviar para Spedy ({cert.activeEnvLabel})
            </Button>
          )}
          <Button variant="outline" onClick={() => callAction("validate_certificate")} disabled={!hasSpedy || busy !== null}>
            {busy === "validate_certificate" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null} Verificar na Spedy
          </Button>
          {cert.valid && !showForm && (
            <Button variant="ghost" onClick={() => setShowForm(true)}>Substituir certificado</Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
