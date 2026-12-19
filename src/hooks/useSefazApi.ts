import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/contexts/TenantContext";
import { configureSefazApi, loadSefazApiSettings, sefazApiBaseUrl } from "@/lib/sefaz-api/auth";
import { companyService, diagnosticService, documentService, healthService, historyService, robotService } from "@/lib/sefaz-api/services";
import { isRunPending } from "@/lib/central-rules";

/**
 * Carrega a configuração da API Central SEFAZ do escritório (URL e token em office_settings)
 * e mantém o cliente HTTP configurado. Deve ser usado uma vez nas telas que falam com a API.
 */
export function useSefazApiConfig() {
  const { tenant } = useTenant();
  const [ready, setReady] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [baseUrl, setBaseUrl] = useState(sefazApiBaseUrl());

  useEffect(() => {
    let alive = true;
    if (!tenant?.id) {
      configureSefazApi({ tenantId: null });
      setReady(true);
      setHasToken(false);
      setBaseUrl(sefazApiBaseUrl());
      return;
    }
    setReady(false);
    loadSefazApiSettings(tenant.id)
      .then(({ token }) => { if (alive) { setHasToken(!!token); setBaseUrl(sefazApiBaseUrl()); } })
      .catch(() => { if (alive) { setHasToken(false); setBaseUrl(sefazApiBaseUrl()); } })
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, [tenant?.id]);

  return { ready, hasToken, baseUrl, configured: !!baseUrl };
}

/** GET /health — indicador online/offline da API. */
export function useSefazHealth(enabled: boolean) {
  const baseUrl = sefazApiBaseUrl();
  return useQuery({
    queryKey: ["sefaz-api-health", baseUrl],
    enabled: enabled && !!baseUrl,
    retry: false,
    refetchInterval: 30_000,
    queryFn: ({ signal }) => healthService.check(signal),
  });
}

/** GET /robot/status — execução ativa e tamanho da fila. */
export function useSefazRobotStatus(enabled: boolean) {
  const baseUrl = sefazApiBaseUrl();
  return useQuery({
    queryKey: ["sefaz-api-robot-status", baseUrl],
    enabled: enabled && !!baseUrl,
    retry: false,
    refetchInterval: 10_000,
    queryFn: ({ signal }) => robotService.generalStatus(signal),
  });
}

/** GET /diagnostico — sob demanda. */
export function useSefazDiagnostic(enabled: boolean) {
  const baseUrl = sefazApiBaseUrl();
  return useQuery({
    queryKey: ["sefaz-api-diagnostic", baseUrl],
    enabled: enabled && !!baseUrl,
    retry: false,
    staleTime: 30_000,
    queryFn: ({ signal }) => diagnosticService.get(signal),
  });
}

/** GET /robot/status/{run_id} — acompanha uma execução até o estado final. */
export function useSefazRun(runId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ["sefaz-api-run", runId],
    enabled: !!runId && enabled,
    retry: false,
    queryFn: ({ signal }) => robotService.status(runId as string, signal),
    refetchInterval: (query) => (isRunPending(query.state.data?.status) ? 3_000 : false),
  });
}

/** GET /robot/history — histórico persistido pela API. */
export function useSefazHistory(enabled: boolean, cnpj?: string | null, limit = 100) {
  return useQuery({
    queryKey: ["sefaz-api-history", cnpj ?? "", limit],
    enabled,
    retry: false,
    queryFn: ({ signal }) => historyService.list({ limit, cnpj }, signal),
  });
}

/** GET /companies/{cnpj}/documents — arquivos disponíveis da empresa. */
export function useSefazDocuments(enabled: boolean, cnpj?: string | null, competencia?: string | null, consulta?: string | null) {
  return useQuery({
    queryKey: ["sefaz-api-documents", cnpj ?? "", competencia ?? "", consulta ?? ""],
    enabled: enabled && !!cnpj,
    retry: false,
    queryFn: ({ signal }) => documentService.list(cnpj as string, { competencia, consulta }, signal),
  });
}

/** GET /companies — empresas cadastradas na API. */
export function useSefazApiCompanies(enabled: boolean) {
  return useQuery({
    queryKey: ["sefaz-api-companies"],
    enabled,
    retry: false,
    queryFn: ({ signal }) => companyService.list(signal),
  });
}

/** GET /downloads — arquivos do diretório geral de downloads da API. */
export function useSefazGeneralDownloads(enabled: boolean) {
  return useQuery({
    queryKey: ["sefaz-api-downloads"],
    enabled,
    retry: false,
    queryFn: ({ signal }) => documentService.generalDownloads(signal),
  });
}
