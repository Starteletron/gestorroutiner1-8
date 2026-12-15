import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { buildSpedySettingsCredentials } from "./spedy-settings-auth.ts";

Deno.test("prioriza a chave própria e mantém a chave da conta como alternativa", () => {
  assertEquals(buildSpedySettingsCredentials({
    companyKey: "company-key",
    masterApiKey: "account-key",
    tenantKey: null,
  }), [
    { source: "company", apiKey: "company-key" },
    { source: "account_environment", apiKey: "account-key" },
  ]);
});

Deno.test("não confunde chave recusada com chave ausente e remove duplicatas", () => {
  assertEquals(buildSpedySettingsCredentials({
    companyKey: "company-key",
    masterApiKey: "company-key",
    tenantKey: "legacy-key",
  }), [
    { source: "company", apiKey: "company-key" },
    { source: "tenant_legacy", apiKey: "legacy-key" },
  ]);
});

Deno.test("usa a chave da conta quando não há chave própria cadastrada", () => {
  assertEquals(buildSpedySettingsCredentials({
    companyKey: null,
    masterApiKey: "account-key",
    tenantKey: null,
  }), [{ source: "account_environment", apiKey: "account-key" }]);
});