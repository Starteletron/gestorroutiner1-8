import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { callWhatsApp } from "@/components/whatsapp/WhatsAppConnectionCard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Download, Loader2, Mail, MessageCircle } from "lucide-react";

export interface InvoiceSendPayload {
  numero: string | null;
  pdfUrl: string | null;
  xmlUrl: string | null;
  accessKey: string | null;
  customerName: string | null;
  email: string | null;
  phone: string | null;
  companyId: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: InvoiceSendPayload | null;
}

const onlyDigits = (v: string) => v.replace(/\D/g, "");

const normalizePhone = (raw: string) => {
  const d = onlyDigits(raw);
  if (!d) return "";
  if (d.startsWith("55") && d.length >= 12) return d;
  return `55${d}`;
};

const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Envia a nota fiscal (DANFE em PDF + XML) ao cliente por e-mail e/ou WhatsApp.
 * O e-mail usa a função send-email (Resend) com os links assinados do PDF e do XML.
 * O WhatsApp usa a conexão whatsapp-api da empresa/escritório; se não houver conexão
 * ativa, abre o WhatsApp Web com a mensagem pronta para o usuário anexar os arquivos.
 */
const InvoiceSendDialog = ({ open, onOpenChange, invoice }: Props) => {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [sendingWhats, setSendingWhats] = useState(false);

  useEffect(() => {
    if (!open || !invoice) return;
    setEmail(invoice.email || "");
    setPhone(invoice.phone || "");
    setMessage("");
  }, [open, invoice]);

  if (!invoice) return null;

  const numero = invoice.numero || "s/nº";
  const defaultMessage =
    message.trim() ||
    `Olá${invoice.customerName ? ` ${invoice.customerName}` : ""}, segue a Nota Fiscal nº ${numero}.` +
      (invoice.accessKey ? `\nChave de acesso: ${invoice.accessKey}` : "") +
      (invoice.pdfUrl ? `\nDANFE (PDF): ${invoice.pdfUrl}` : "") +
      (invoice.xmlUrl ? `\nXML: ${invoice.xmlUrl}` : "");

  const hasAnyFile = !!(invoice.pdfUrl || invoice.xmlUrl);

  const handleEmail = async () => {
    const to = email.trim();
    if (!to) {
      toast.error("Informe o e-mail do destinatário.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      toast.error("E-mail inválido.");
      return;
    }
    if (!hasAnyFile) {
      toast.error("PDF e XML indisponíveis para esta nota.");
      return;
    }
    setSendingEmail(true);
    try {
      const links: string[] = [];
      if (invoice.pdfUrl) {
        links.push(
          `<p style="margin:8px 0"><a href="${escapeHtml(invoice.pdfUrl)}" target="_blank" rel="noreferrer">📄 Baixar DANFE (PDF)</a></p>`,
        );
      }
      if (invoice.xmlUrl) {
        links.push(
          `<p style="margin:8px 0"><a href="${escapeHtml(invoice.xmlUrl)}" target="_blank" rel="noreferrer">🧾 Baixar XML da nota</a></p>`,
        );
      }
      const html = `
        <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111">
          <p>${escapeHtml(defaultMessage).replace(/\n/g, "<br/>")}</p>
          ${invoice.accessKey ? `<p><strong>Chave de acesso:</strong> ${escapeHtml(invoice.accessKey)}</p>` : ""}
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0" />
          <p><strong>Nota Fiscal nº ${escapeHtml(numero)}</strong></p>
          ${links.join("")}
          <p style="font-size:12px;color:#6b7280;margin-top:16px">Os links são assinados e temporários. Caso expirem, solicite o reenvio.</p>
        </div>`;

      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          to,
          subject: `Nota Fiscal nº ${numero}`,
          html,
        },
      });
      if (error) throw error;
      toast.success(`Nota fiscal enviada para ${to}.`);
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Falha ao enviar o e-mail.");
    } finally {
      setSendingEmail(false);
    }
  };

  const handleWhatsApp = async () => {
    const target = normalizePhone(phone);
    if (!target || target.length < 12) {
      toast.error("Informe o WhatsApp com DDD.");
      return;
    }
    if (!hasAnyFile) {
      toast.error("PDF e XML indisponíveis para esta nota.");
      return;
    }
    setSendingWhats(true);
    try {
      const text = defaultMessage;
      let sent = false;
      try {
        const r = await callWhatsApp({
          scope: invoice.companyId ? "COMPANY" : "TENANT",
          company_id: invoice.companyId,
          action: "send",
          to: target,
          text,
          document_ref: `nf:${numero}`,
        });
        sent = r?.status === "sent" || r?.ok === true || r?.success === true;
      } catch {
        sent = false;
      }

      if (sent) {
        toast.success("Nota fiscal enviada por WhatsApp.");
        onOpenChange(false);
        return;
      }

      // Sem conexão ativa do WhatsApp: abre o WhatsApp Web com a mensagem pronta.
      window.open(`https://wa.me/${target}?text=${encodeURIComponent(text)}`, "_blank");
      toast.success("WhatsApp aberto com a mensagem pronta. Anexe o PDF e o XML baixados.");
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e?.message || "Falha ao enviar pelo WhatsApp.");
    } finally {
      setSendingWhats(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle>Enviar Nota Fiscal nº {numero}</DialogTitle>
          <DialogDescription>
            Envie a DANFE (PDF) e o XML da nota ao cliente por e-mail ou WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Mensagem</Label>
            <Textarea
              rows={5}
              value={message || defaultMessage}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>E-mail</Label>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@email.com"
              />
              <Button className="w-full" onClick={handleEmail} disabled={sendingEmail}>
                {sendingEmail ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="mr-2 h-4 w-4" />
                )}
                Enviar por e-mail
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label>WhatsApp</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(00) 00000-0000"
              />
              <Button
                variant="outline"
                className="w-full"
                onClick={handleWhatsApp}
                disabled={sendingWhats}
              >
                {sendingWhats ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <MessageCircle className="mr-2 h-4 w-4" />
                )}
                Enviar por WhatsApp
              </Button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {invoice.pdfUrl ? (
              <Button variant="secondary" className="w-full" asChild>
                <a href={invoice.pdfUrl} download target="_blank" rel="noreferrer">
                  <Download className="mr-2 h-4 w-4" /> Baixar PDF (DANFE)
                </a>
              </Button>
            ) : (
              <Button variant="secondary" className="w-full" disabled>
                <Download className="mr-2 h-4 w-4" /> PDF indisponível
              </Button>
            )}
            {invoice.xmlUrl ? (
              <Button variant="secondary" className="w-full" asChild>
                <a href={invoice.xmlUrl} download target="_blank" rel="noreferrer">
                  <Download className="mr-2 h-4 w-4" /> Baixar XML
                </a>
              </Button>
            ) : (
              <Button variant="secondary" className="w-full" disabled>
                <Download className="mr-2 h-4 w-4" /> XML indisponível
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default InvoiceSendDialog;
