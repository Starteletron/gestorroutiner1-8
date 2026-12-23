import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";
import { toast } from "sonner";

export type ServiceCatalogItem = Tables<"service_catalog">;
export type ServiceInvoiceSettings = Tables<"service_invoice_settings">;

export interface ServiceInvoiceCityCapability {
  code: string;
  name: string;
  state: string;
  nationalServiceInvoiceRegimes?: string | null;
  provider?: {
    name?: string | null;
    options?: {
      supportsTaxReform?: boolean;
      useNationalLayout?: boolean;
    };
  };
}

export const TAXATION_TYPES = [
  { value: "taxationInMunicipality", label: "Tributado no município" },
  { value: "taxationOutsideMunicipality", label: "Tributado fora do município" },
  { value: "exemption", label: "Isento" },
  { value: "immune", label: "Imune" },
  { value: "suspendedByCourt", label: "Suspenso por decisão judicial" },
  { value: "suspendedByAdministrativeProcedure", label: "Suspenso por processo administrativo" },
  { value: "exportation", label: "Exportação de serviço" },
  { value: "nonIncidence", label: "Não incidência" },
] as const;

export const TAX_LOCATIONS = [
  { value: "companyMunicipality", label: "Município da empresa" },
  { value: "customerMunicipality", label: "Município do tomador" },
  { value: "serviceProvisionMunicipality", label: "Município da prestação" },
] as const;

/** Módulos do sistema onde um serviço do catálogo pode ser utilizado */
export const SERVICE_MODULES = [
  { value: "lavajato", label: "Lava-Jato" },
  { value: "vendas", label: "Vendas / PDV" },
  { value: "cotacoes", label: "Cotações" },
  { value: "financeiro", label: "Financeiro / Avulsa" },
  { value: "cliente", label: "Área do Cliente" },
] as const;

export const SERVICE_UNITS = [
  { value: "UN", label: "UN - Unidade" },
  { value: "HR", label: "HR - Hora" },
  { value: "DIA", label: "DIA - Diária" },
  { value: "MES", label: "MÊS - Mensal" },
  { value: "M2", label: "M² - Metro quadrado" },
  { value: "KM", label: "KM - Quilômetro" },
] as const;

export const ISSUE_TYPES = [
  { value: "annfs", label: "Ambiente Nacional da NFS-e" },
  { value: "website", label: "Sistema próprio da prefeitura" },
  { value: "alt", label: "Ambiente alternativo do provedor" },
] as const;

export interface EmitServiceInvoiceInput {
  integration_id?: string;
  /** production = nota válida; homologation = nota de homologação (salva como rascunho) */
  environment?: "production" | "homologation";
  description: string;
  amount: number;
  additional_information?: string;
  operation_nature?: string;
  effective_date?: string;
  send_email?: boolean;
  service_catalog_id?: string | null;
  federal_service_code?: string | null;
  city_service_code?: string | null;
  national_taxation_code?: string | null;
  cnae_code?: string | null;
  nbs_code?: string | null;
  cst_pis_cofins?: string | null;
  taxation_type?: string;
  tax_location?: string;
  iss_rate?: number;
  iss_base?: number;
  iss_amount?: number;
  deductions_amount?: number;
  discount_unconditioned?: number;
  discount_conditioned?: number;
  others_amount?: number;
  net_amount?: number;
  rates?: { ir?: number; pis?: number; cofins?: number; csll?: number; inss?: number };
  withheld?: { iss?: boolean; ir?: boolean; pis?: boolean; cofins?: boolean; csll?: boolean; inss?: boolean };
  customer_id?: string | null;
  origin_type?: "avulsa" | "venda" | "lavajato" | "cotacao";
  origin_id?: string | null;
  items?: unknown;
  /** Campos opcionais adicionais aceitos pela NFS-e (Spedy). */
  issued_on?: string | null;
  batch_number?: number | null;
  simples_nacional_annex?: string | null;
  received_amount?: number;

  intermediary?: {
    name?: string;
    document?: string;
    email?: string;
    phone?: string;
    state_tax_number?: string;
    city_tax_number?: string;
  } | null;
  national?: {
    municipal_benefit_type?: string;
    municipal_benefit_identification?: string;
    construction_code?: string;
    construction_cib?: string;
    construction_tax_number?: string;
    event_name?: string;
    event_identifier?: string;
    event_start?: string;
    event_end?: string;
  } | null;
  ibs_cbs?: {
    operation_type?: string;
    government_entity_type?: string;
    property?: { fiscal_property_tax_number?: string; cib_code?: string };
  } | null;

  receiver: {
    name: string;
    document: string;
    email?: string;
    phone?: string;
    state_tax_number?: string;
    city_tax_number?: string;
    address?: {
      street?: string;
      number?: string;
      complement?: string;
      district?: string;
      postal_code?: string;
      city_code?: string | number;
      city_name?: string;
      state?: string;
    };
  };
}

const invokeServiceInvoice = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("emit-spedy-service-invoice", { body });
  if (error) {
    let message = error.message;
    try {
      const ctx = (error as any).context;
      if (ctx?.text) {
        const raw = await ctx.text();
        try {
          const parsed = JSON.parse(raw);
          message = parsed?.error || parsed?.message || parsed?.warning || raw || message;
        } catch {
          message = raw || message;
        }
      }
    } catch { /* mantém a mensagem original */ }
    const normalized = String(message ?? "").replace(/undefined/g, "").trim();
    throw new Error(normalized || "Falha na comunicação com o serviço de NFS-e.");
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;

};

/** Catálogo de serviços da empresa */
export function useServiceCatalog(companyId?: string, onlyActive = false, moduleKey?: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["service-catalog", companyId, onlyActive, moduleKey ?? null],
    enabled: !!companyId,
    queryFn: async () => {
      let q = supabase.from("service_catalog").select("*").eq("company_id", companyId!).order("name");
      if (onlyActive) q = q.eq("active", true);
      if (moduleKey) q = q.contains("modules", [moduleKey]);
      const { data, error } = await q;
      if (error) throw error;
      return data as ServiceCatalogItem[];
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["service-catalog", companyId] });
    queryClient.invalidateQueries({ queryKey: ["lavajato-addons", companyId] });
  };

  const save = useMutation({
    mutationFn: async (values: Partial<ServiceCatalogItem> & { id?: string }) => {
      if (values.id) {
        const { id, ...rest } = values;
        const { error } = await supabase.from("service_catalog").update(rest as any).eq("id", id);
        if (error) throw error;
        return id;
      }
      const insert = { ...values, company_id: companyId! } as TablesInsert<"service_catalog">;
      const { data, error } = await supabase.from("service_catalog").insert(insert).select("id").single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => { invalidate(); toast.success("Serviço salvo"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("service_catalog").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success("Serviço removido"); },
    onError: (e: Error) => toast.error(e.message),
  });

  return { ...query, services: query.data ?? [], save, remove };
}

/** Configurações de NFS-e da empresa */
export function useServiceInvoiceSettings(companyId?: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["service-invoice-settings", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_invoice_settings").select("*").eq("company_id", companyId!).maybeSingle();
      if (error) throw error;
      return data as ServiceInvoiceSettings | null;
    },
  });

  const save = useMutation({
    mutationFn: async ({ password, ...values }: Partial<ServiceInvoiceSettings> & { password?: string }) => {
      const payload = { ...values, company_id: companyId! } as TablesInsert<"service_invoice_settings">;
      const { error } = await supabase
        .from("service_invoice_settings")
        .upsert(payload, { onConflict: "company_id" });
      if (error) throw error;

      if (password !== undefined) {
        const { error: pwError } = await supabase.rpc("set_service_provider_password", {
          p_company_id: companyId!,
          p_password: password,
        });
        if (pwError) throw pwError;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["service-invoice-settings", companyId] });
      toast.success("Configuração de NFS-e salva");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const syncWithSpedy = useMutation({
    mutationFn: async () => invokeServiceInvoice({ action: "sync-settings", company_id: companyId }),
    onSuccess: (res: any) => {
      if (res?.warning) {
        const attempts = Array.isArray(res?.credential_attempts)
          ? res.credential_attempts
              .map((attempt: { type?: string; status?: number; accepted?: boolean }) =>
                `${attempt.type || "Credencial"}: ${attempt.accepted ? "aceita" : `recusada (HTTP ${attempt.status || "?"})`}`,
              )
              .join("\n")
          : "";
        const extra = res?.spedy_body
          ? `\nResposta da Spedy: ${typeof res.spedy_body === "string" ? res.spedy_body : JSON.stringify(res.spedy_body).slice(0, 400)}`
          : "";
        toast.warning(`${res.warning}${attempts ? `\n\nCredenciais testadas:\n${attempts}` : ""}${extra}`, { duration: 15000 });
      } else {
        toast.success(
          res?.spedy_issue_type
            ? `Configuração enviada para a Spedy (tipo: ${res.spedy_issue_type}${res?.credential_type ? `; credencial: ${res.credential_type}` : ""})`
            : "Configuração enviada para a Spedy",
        );
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });


  const searchCities = useMutation({
    mutationFn: async (filterText: string) =>
      invokeServiceInvoice({ action: "cities", company_id: companyId, filterText }),
    onError: (e: Error) => toast.error(e.message),
  });

  return { settings: query.data ?? null, isLoading: query.isLoading, save, syncWithSpedy, searchCities };
}

/** Recursos declarados pela Spedy para o município emissor configurado. */
export function useServiceInvoiceCityCapability(companyId?: string, cityCode?: string | null, enabled = true) {
  return useQuery({
    queryKey: ["service-invoice-city-capability", companyId, cityCode],
    enabled: enabled && !!companyId && !!cityCode,
    staleTime: 15 * 60 * 1000,
    queryFn: async () => {
      const result = await invokeServiceInvoice({ action: "cities", company_id: companyId, code: cityCode });
      const items = Array.isArray(result?.data?.items) ? result.data.items : [];
      return (items.find((item: ServiceInvoiceCityCapability) => String(item.code) === String(cityCode))
        ?? items[0]
        ?? null) as ServiceInvoiceCityCapability | null;
    },
  });
}

/** Emissão e acompanhamento das NFS-e */
export function useServiceInvoiceEmission(companyId?: string) {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["fiscal-invoices", companyId] });
    queryClient.invalidateQueries({ queryKey: ["service-invoices", companyId] });
  };

  const emit = useMutation({
    mutationFn: async (invoice: EmitServiceInvoiceInput) =>
      invokeServiceInvoice({ action: "emit", company_id: companyId, invoice }),
    onSuccess: (data: any) => {
      invalidate();
      const warnings: string[] = Array.isArray(data?.warnings) ? data.warnings : [];
      if (data?.status === "rejected") {
        // Erro que realmente bloqueou a emissão fica em destaque e com duração maior.
        toast.error(`NFS-e rejeitada: ${data.rejection_reason ?? "verifique os dados"}`, { duration: 15000 });
      } else if (data?.status === "authorized") {
        toast.success(`NFS-e autorizada${data?.number ? ` (nº ${data.number})` : ""}`);
      } else {
        toast.success("NFS-e enviada. O município está processando a nota.");
      }
      // Avisos são informativos: exibidos discretamente após o resultado principal.
      warnings.forEach((w) => toast.info(w, { duration: 6000 }));
    },

    onError: (e: Error) => toast.error(e.message),
  });

  /** Salva o formulário de emissão como rascunho (nada é enviado à Spedy). */
  const saveDraft = useMutation({
    mutationFn: async ({ id, payload }: { id?: string | null; payload: EmitServiceInvoiceInput }) => {
      const row = {
        company_id: companyId!,
        invoice_type: "serviceInvoice",
        status: "draft",
        environment: payload.environment === "homologation" ? "homologation" : "production",
        amount: payload.amount ?? 0,
        net_amount: payload.net_amount ?? null,
        iss_rate: payload.iss_rate ?? null,
        iss_amount: payload.iss_amount ?? null,
        iss_base: payload.iss_base ?? null,
        deductions_amount: payload.deductions_amount ?? null,
        description: payload.description ?? null,
        receiver_name: payload.receiver?.name ?? null,
        receiver_document: payload.receiver?.document ?? null,
        receiver_email: payload.receiver?.email ?? null,
        service_catalog_id: payload.service_catalog_id ?? null,
        customer_id: payload.customer_id ?? null,
        origin_type: payload.origin_type ?? "avulsa",
        origin_id: payload.origin_id ?? null,
        draft_payload: payload as any,
      };
      if (id) {
        const { data, error } = await (supabase as any)
          .from("fiscal_invoices").update(row).eq("id", id).select("id").single();
        if (error) throw error;
        return data.id as string;
      }
      const { data, error } = await (supabase as any)
        .from("fiscal_invoices").insert(row).select("id").single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Rascunho salvo. Você pode continuar a emissão depois.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /** Exclui um rascunho (nota que nunca foi enviada ao órgão). */
  const discardDraft = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from("fiscal_invoices").delete().eq("id", id).eq("status", "draft");
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Rascunho excluído");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const checkStatus = useMutation({
    mutationFn: async (invoiceId: string) =>
      invokeServiceInvoice({ action: "check-status", company_id: companyId, invoice_id: invoiceId }),
    onSuccess: (data: any) => { invalidate(); toast.success(`Status atualizado: ${data?.status ?? "consultado"}`); },
    onError: (e: Error) => toast.error(e.message),
  });

  /** Consulta silenciosa (sem toast) usada pelo acompanhamento automático */
  const checkStatusQuiet = async (invoiceId: string) => {
    const data = await invokeServiceInvoice({
      action: "check-status",
      company_id: companyId,
      invoice_id: invoiceId,
    });
    invalidate();
    return data;
  };


  const resendEmail = useMutation({
    mutationFn: async (invoiceId: string) =>
      invokeServiceInvoice({ action: "resend-email", company_id: companyId, invoice_id: invoiceId }),
    onSuccess: () => toast.success("E-mail reenviado ao tomador"),
    onError: (e: Error) => toast.error(e.message),
  });

  /** Conferência fiscal: retorno completo da Spedy + XML da nota. */
  const inspectInvoice = useMutation({
    mutationFn: async (invoiceId: string) =>
      invokeServiceInvoice({ action: "inspect", company_id: companyId, invoice_id: invoiceId }),
    onError: (e: Error) => toast.error(e.message),
  });


  const cancelInvoice = useMutation({
    mutationFn: async ({ invoiceId, reason }: { invoiceId: string; reason: string }) =>
      invokeServiceInvoice({ action: "cancel", company_id: companyId, invoice_id: invoiceId, reason }),
    onSuccess: (data: any) => {
      invalidate();
      toast.success(
        data?.status === "canceled"
          ? "NFS-e cancelada"
          : "Cancelamento enviado — acompanhe o status da nota",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const serviceInvoices = useQuery({
    queryKey: ["service-invoices", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("*")
        .eq("company_id", companyId!)
        .eq("invoice_type", "serviceInvoice")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  /** Traz da Spedy/Portal Nacional as NFS-e da competência e atualiza o sistema. */
  const syncInvoices = useMutation({
    mutationFn: async (competence: string) =>
      invokeServiceInvoice({ action: "sync-invoices", company_id: companyId, competence }),
    onSuccess: (data: any) => {
      invalidate();
      queryClient.invalidateQueries({ queryKey: ["authorized-service-invoices", companyId] });
      queryClient.invalidateQueries({ queryKey: ["canceled-service-invoices", companyId] });
      queryClient.invalidateQueries({ queryKey: ["pending-service-invoices", companyId] });
      const parts = [
        `${data?.updated ?? 0} atualizada(s)`,
        `${data?.imported ?? 0} importada(s)`,
        `${data?.pending ?? 0} em processamento`,
      ];
      toast.success(`Sincronização concluída: ${parts.join(", ")}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return { emit, saveDraft, discardDraft, checkStatus, checkStatusQuiet, resendEmail, cancelInvoice, inspectInvoice, syncInvoices, serviceInvoices };
}
