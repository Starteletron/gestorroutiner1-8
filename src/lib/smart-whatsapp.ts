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
  // No tab is opened up front: when the office line is connected nothing needs to open,
  // and a pre-opened blank tab is left behind in browsers that refuse to close it.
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
      const hint = res.pdf_available ? " Anexe o PDF da guia manualmente." : "";
      // After the request the browser may block the new tab; then the user opens it from the notice.
      // No "noopener" here: with it window.open always returns null and a block could not be detected.
      const opened = window.open(url, "_blank");
      if (opened) {
        try { opened.opener = null; } catch { /* cross-origin tab: nothing to clear */ }
        toast.info(`WhatsApp do escritório desconectado: conclua o envio na janela aberta.${hint}`);
      } else {
        toast.info(`WhatsApp do escritório desconectado: abra o WhatsApp para concluir o envio.${hint}`, {
          duration: 20000,
          action: { label: "Abrir WhatsApp", onClick: () => window.open(url, "_blank", "noopener,noreferrer") },
        });
      }
      return res;
    }
    toast.success(res.pdf_attached ? "Mensagem e PDF enviados pelo WhatsApp do escritório." : "Mensagem enviada pelo WhatsApp do escritório.");
    return res;
  } catch (e: any) {
    toast.error(e?.message || "Falha ao enviar WhatsApp.");
    return null;
  }
}
