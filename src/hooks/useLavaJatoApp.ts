import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { activePaymentMethods, PaymentMethodOption, DEFAULT_PAYMENT_METHODS } from "@/lib/payment-methods";

const db = supabase as any;

export interface LavaJatoSettings {
  id?: string;
  company_id: string;
  slug: string;
  ativo: boolean;
  app_nome: string | null;
  cor_tema: string;
  logo_url: string | null;
  etapas_por_lavador?: boolean;
  formas_pagamento?: PaymentMethodOption[] | null;
}

/** Configuração do app mobile (empresa logada) */
export const useLavaJatoSettings = (companyId?: string) =>
  useQuery({
    queryKey: ["lavajato-settings", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_settings")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      return (data || null) as LavaJatoSettings | null;
    },
  });

export const useSaveLavaJatoSettings = (companyId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Partial<LavaJatoSettings>) => {
      if (!companyId) throw new Error("Empresa não selecionada");
      const slug = (values.slug || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
      if (!slug) throw new Error("Informe o endereço (slug) do app");
      const { error } = await db
        .from("lavajato_settings")
        .upsert(
          {
            company_id: companyId,
            slug,
            ativo: values.ativo ?? true,
            app_nome: values.app_nome || null,
            cor_tema: values.cor_tema || "#0ea5e9",
            logo_url: values.logo_url || null,
            ...(values.formas_pagamento ? { formas_pagamento: values.formas_pagamento } : {}),
          },
          { onConflict: "company_id" },
        );
      if (error) {
        if (String(error.message).includes("lavajato_settings_slug_idx")) {
          throw new Error("Este endereço já está em uso. Escolha outro.");
        }
        throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lavajato-settings", companyId] });
      qc.invalidateQueries({ queryKey: ["lavajato-payment-methods", companyId] });
      toast.success("App do Lava-Jato atualizado!");
    },
    onError: (e: any) => toast.error(e?.message || "Erro ao salvar"),
  });
};

export interface LavaJatoAppInfo {
  company_id: string;
  app_nome: string | null;
  cor_tema: string | null;
  logo_url: string | null;
}

/** Resolve o slug público -> empresa (sem exigir login) */
export const useLavaJatoAppBySlug = (slug?: string) =>
  useQuery({
    queryKey: ["lavajato-app-slug", slug],
    enabled: !!slug,
    retry: false,
    queryFn: async () => {
      const { data, error } = await db.rpc("get_lavajato_app_by_slug", { _slug: slug });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return (row || null) as LavaJatoAppInfo | null;
    },
  });

/** Verifica se o usuário logado pode operar a empresa do app */
export const useLavaJatoAppAccess = (companyId?: string, userId?: string) =>
  useQuery({
    queryKey: ["lavajato-app-access", companyId, userId],
    enabled: !!companyId && !!userId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_settings")
        .select("id")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });

/** OCR da placa via edge function */
export const readPlateFromImage = async (dataUrl: string) => {
  const { data, error } = await supabase.functions.invoke("lavajato-ocr-placa", {
    body: { image: dataUrl },
  });
  if (error) throw error;
  return data as { placa: string | null; confianca: number; valida: boolean };
};

/** Formas de pagamento configuradas para o Lava-Jato da empresa */
export const useLavaJatoPaymentMethods = (companyId?: string) =>
  useQuery({
    queryKey: ["lavajato-payment-methods", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await db
        .from("lavajato_settings")
        .select("formas_pagamento")
        .eq("company_id", companyId)
        .maybeSingle();
      if (error) return DEFAULT_PAYMENT_METHODS;
      return activePaymentMethods(data?.formas_pagamento);
    },
    placeholderData: DEFAULT_PAYMENT_METHODS,
    refetchOnMount: "always",
  });
