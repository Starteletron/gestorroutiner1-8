import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  type SpedyKeyContext,
  validateSpedyCompanyKeyIdentity,
} from "./spedy-key.ts";

const context: SpedyKeyContext = {
  companyId: "company-id",
  tenantId: "tenant-id",
  companyCnpj: "62100089000115",
  spedyCompanyId: "spedy-id",
  environment: "sandbox",
  baseUrl: "https://sandbox-api.spedy.com.br/v1",
  companyKey: "company-key",
  masterApiKey: "master-key",
  tenantKey: null,
  apiKey: "company-key",
};

Deno.test("bloqueia chave cujo histórico fiscal pertence a outro CNPJ", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify({
    items: [{ company: { federalTaxNumber: "65706260000122" } }],
  }), { status: 200 }))) as typeof fetch;
  try {
    const result = await validateSpedyCompanyKeyIdentity(context, "company-key");
    assertEquals(result.ok, false);
    assertEquals(result.reason, "mismatch");
    assertEquals(result.actualCnpj, "65706260000122");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("não aprova chave sem evidência do CNPJ proprietário", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200 }))) as typeof fetch;
  try {
    const result = await validateSpedyCompanyKeyIdentity(context, "company-key");
    assertEquals(result.ok, false);
    assertEquals(result.reason, "unverifiable");
    assertEquals(result.actualCnpj, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});