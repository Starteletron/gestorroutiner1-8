import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Mail, MessageCircle, Download, Loader2 } from "lucide-react";
import { downloadQuotePdf, type QuotePdfData } from "@/lib/quote-pdf";
import { downloadQuoteXlsx } from "@/lib/quote-xlsx";
import { formatMoney } from "@/lib/quotes";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pdfData: QuotePdfData | null;
  onSent?: () => void;
}

const QuoteSendDialog = ({ open, onOpenChange, pdfData, onSent }: Props) => {
  const quote = pdfData?.quote;
  const [email, setEmail] = useState(quote?.customer_email || "");
  const [phone, setPhone] = useState(quote?.customer_phone || "");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  if (!pdfData || !quote) return null;

  const defaultMessage =
    message ||
    `Olá ${quote.customer_name || ""}, segue a cotação ${quote.quote_number} no valor de ${formatMoney(
      quote.total,
    )}. Validade: ${quote.validity_date ? new Date(`${quote.validity_date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}.`;

  const logSend = async (channel: string, destination: string) => {
    await (supabase as any).from("quote_sends").insert({
      quote_id: quote.id,
      channel,
      recipient: destination,
      status: "enviado",
    });

    await (supabase as any).from("quote_history").insert({
      quote_id: quote.id,
      action: "envio",
      new_value: `${channel}: ${destination}`,
    });
    if (quote.status === "rascunho") {
      await (supabase as any).from("quotes").update({ status: "enviada" }).eq("id", quote.id);
    }
    onSent?.();
  };

  const handleWhatsApp = async () => {
    const digits = phone.replace(/\D/g, "");
    if (!digits) {
      toast({ title: "Informe o telefone", variant: "destructive" });
      return;
    }
    const target = digits.startsWith("55") ? digits : `55${digits}`;
    window.open(`https://wa.me/${target}?text=${encodeURIComponent(defaultMessage)}`, "_blank");
    await logSend("whatsapp", target);
    toast({ title: "WhatsApp aberto", description: "Anexe o PDF baixado na conversa." });
    await downloadQuotePdf(pdfData);
  };

  const handleEmail = async () => {
    if (!email.trim()) {
      toast({ title: "Informe o e-mail", variant: "destructive" });
      return;
    }
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          to: email.trim(),
          subject: `Cotação ${quote.quote_number} — ${pdfData.company.nome_fantasia || pdfData.company.razao_social || ""}`,
          html: `<p>${defaultMessage.replace(/\n/g, "<br/>")}</p><p>Total: <strong>${formatMoney(
            quote.total,
          )}</strong></p>`,
        },
      });
      if (error) throw error;
      await logSend("email", email.trim());
      toast({ title: "E-mail enviado" });
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Erro ao enviar e-mail", description: e.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Enviar cotação {quote.quote_number}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Mensagem</Label>
            <Textarea
              rows={4}
              value={message || defaultMessage}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>WhatsApp</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(00) 00000-0000" />
              <Button variant="outline" className="w-full" onClick={handleWhatsApp}>
                <MessageCircle className="mr-2 h-4 w-4" /> Enviar por WhatsApp
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cliente@email.com" />
              <Button className="w-full" onClick={handleEmail} disabled={sending}>
                {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                Enviar por e-mail
              </Button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" className="w-full" onClick={() => downloadQuotePdf(pdfData)}>
              <Download className="mr-2 h-4 w-4" /> Baixar PDF
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => downloadQuoteXlsx(pdfData)}>
              <Download className="mr-2 h-4 w-4" /> Baixar planilha
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QuoteSendDialog;
