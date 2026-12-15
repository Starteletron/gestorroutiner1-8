import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { LavaJatoOrder, notifyLavaJatoStatus } from "@/hooks/useLavaJato";

export interface Washer { id: string; nome: string; commission_percent: number | null }

/** Uses the scoped RPC to avoid exposing employee personal information. */
export const useLavaJatoWashers = (companyId?: string) => useQuery({
  queryKey: ["lavajato-washers", companyId],
  enabled: !!companyId,
  queryFn: async () => {
    const { data, error } = await supabase.rpc("list_lavajato_washers", { p_company_id: companyId! });
    if (error) throw error;
    return (data || []) as Washer[];
  },
});

export function useLavaJatoOperations(companyId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });
  const onError = (e: any) => toast.error(e?.message || "Não foi possível atualizar a lavagem.");
  const startStage = useMutation({
    mutationFn: async ({ orderId, itemId, employeeId }: { orderId: string; itemId: string; employeeId: string }) => {
      const { data, error } = await supabase.rpc("start_lavajato_stage", { p_order_id: orderId, p_item_id: itemId, p_employee_id: employeeId });
      if (error) throw error;
      notifyLavaJatoStatus(orderId, "em_lavagem");
      return data;
    },
    onSuccess: () => { refresh(); toast.success("Etapa iniciada"); }, onError,
  });
  const completeStage = useMutation({
    mutationFn: async (orderId: string) => {
      const { data, error } = await supabase.rpc("complete_lavajato_stage", { p_order_id: orderId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => { refresh(); toast.success("Etapa concluída"); }, onError,
  });
  const assignAddon = useMutation({
    mutationFn: async ({ orderId, itemId, employeeId }: { orderId: string; itemId: string; employeeId: string }) => {
      const { error } = await supabase.from("lavajato_order_items").update({ executor_employee_id: employeeId })
        .eq("company_id", companyId).eq("order_id", orderId).eq("id", itemId).eq("tipo", "adicional");
      if (error) throw error;
    }, onSuccess: () => { refresh(); toast.success("Responsável pelo adicional salvo"); }, onError,
  });
  const changeService = useMutation({
    mutationFn: async ({ orderId, itemId, serviceId }: { orderId: string; itemId: string; serviceId: string }) => {
      const { data, error } = await supabase.rpc("change_lavajato_order_service", {
        _company_id: companyId, _order_id: orderId, _item_id: itemId, _service_id: serviceId,
      });
      if (error) throw error;
      return data;
    }, onSuccess: () => { refresh(); toast.success("Serviço alterado e total atualizado"); }, onError,
  });
  const saveInspection = useMutation({
    mutationFn: async ({ orderId, checklist, quilometragem, combustivel }: {
      orderId: string; checklist: NonNullable<LavaJatoOrder["checklist"]>; quilometragem: number | null; combustivel: string | null;
    }) => {
      const { error } = await supabase.from("lavajato_orders").update({ checklist, quilometragem, combustivel })
        .eq("id", orderId).eq("company_id", companyId);
      if (error) throw error;
    }, onSuccess: () => { refresh(); toast.success("Vistoria salva"); }, onError,
  });
  const uploadPhoto = useMutation({
    mutationFn: async ({ order, phase, file }: { order: LavaJatoOrder; phase: "antes" | "depois"; file: File }) => {
      if (!file.type.startsWith("image/")) throw new Error("Escolha uma foto.");
      if (file.size > 10 * 1024 * 1024) throw new Error("A foto deve ter até 10 MB.");
      const column = phase === "antes" ? "fotos_antes" : "fotos_depois";
      const path = `${companyId}/${order.id}/${phase}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
      const { error: uploadError } = await supabase.storage.from("lavajato-photos").upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;
      // Read latest list: the UI can still hold an older order after an upload.
      const { data, error: readError } = await supabase.from("lavajato_orders").select(column).eq("id", order.id).eq("company_id", companyId).single();
      if (readError) throw readError;
      const photos = data[column] || [];
      const { error } = await supabase.from("lavajato_orders").update(phase === "antes" ? { fotos_antes: [...photos, `lavajato-photos/${path}`] } : { fotos_depois: [...photos, `lavajato-photos/${path}`] })
        .eq("id", order.id).eq("company_id", companyId);
      if (error) {
        await supabase.storage.from("lavajato-photos").remove([path]);
        throw error;
      }
    }, onSuccess: () => { refresh(); toast.success("Foto salva com acesso privado"); }, onError,
  });
  return { startStage, completeStage, assignAddon, changeService, saveInspection, uploadPhoto };
}
