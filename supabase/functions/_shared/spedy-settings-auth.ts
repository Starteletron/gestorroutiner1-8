export type SpedySettingsCredentialSource = "company" | "account_environment" | "tenant_legacy";

export type SpedySettingsCredential = {
  source: SpedySettingsCredentialSource;
  apiKey: string;
};

/**
 * Produz a ordem segura de credenciais para o endpoint de configurações.
 * Remove duplicatas sem expor ou registrar o conteúdo das chaves.
 */
export const buildSpedySettingsCredentials = (context: {
  companyKey: string | null;
  masterApiKey: string | null;
  tenantKey: string | null;
}): SpedySettingsCredential[] => {
  const seen = new Set<string>();
  const credentials: SpedySettingsCredential[] = [];

  const add = (source: SpedySettingsCredentialSource, value: string | null) => {
    const apiKey = value?.trim();
    if (!apiKey || seen.has(apiKey)) return;
    seen.add(apiKey);
    credentials.push({ source, apiKey });
  };

  add("company", context.companyKey);
  add("account_environment", context.masterApiKey);
  add("tenant_legacy", context.tenantKey);
  return credentials;
};

export const spedySettingsCredentialLabel = (source: SpedySettingsCredentialSource) => {
  if (source === "company") return "Chave desta empresa (emissão)";
  if (source === "account_environment") return "Chave da conta do ambiente";
  return "Chave legada da integração";
};