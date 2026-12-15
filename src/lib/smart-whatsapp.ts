import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { toast } from "sonner";

/**
 * Sends a message to a client company from the office WhatsApp line.
 * The phone is resolved and validated on the server from the company record.
 * Connected → sent via UAZAPI (status "sent" = accepted by provider).
 * Disconnected → logged as "manual_pending" and wa.me opens with the validated number.
 */
export async function sendWhatsAppToCompany(
  companyId: string, text: string, documentRef?: string,
  source?: { type: "tax" | "installment"; id: string },
) {
  // Open the tab synchronously so popup blockers allow the wa.me fallback.
  const popup = window.open("", "_blank");
  try {
    const { data, error } = await supabase.functions.invoke("whatsapp-api", {
      body: { action: "send_client", scope: "TENANT", company_id: companyId, text, document_ref: documentRef, source_type: source?.type, source_id: source?.id },
    });
    if (error) {
      const details = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
      throw new Error(details?.error || error.message);
    }
    const res = data as { status: string; to: string; pdf_attached?: boolean; pdf_available?: boolean };
    if (res.status === "manual_pending") {
      const url = `https://wa.me/${res.to}?text=${encodeURIComponent(text)}`;
      if (popup) popup.location.href = url; else window.open(url, "_blank");
      toast.info(res.pdf_available
        ? "WhatsApp desconectado: a mensagem abriu no WhatsApp. Anexe o PDF da guia manualmente."
        : "WhatsApp do escritório desconectado: conclua o envio na janela aberta.");
      return res;
    }
    popup?.close();
    toast.success(res.pdf_attached ? "Mensagem e PDF enviados pelo WhatsApp do escritório." : "Mensagem enviada pelo WhatsApp do escritório.");
    return res;
  } catch (e: any) {
    popup?.close();
    toast.error(e?.message || "Falha ao enviar WhatsApp.");
    return null;
  }
}
