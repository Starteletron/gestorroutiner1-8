import { useState } from "react";
import { Phone, Mail, MapPin, Send, MessageCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { SITE_CONFIG } from "@/lib/constants";
import { supabase } from "@/integrations/supabase/client";

const escapeHtml = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const Contato = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: "", company: "", document: "", whatsapp: "", email: "", subject: "", message: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const row = (label: string, value: string) => `
        <tr>
          <td style="padding:8px 12px;background:#f1f5f9;font-weight:600;color:#0f172a;width:160px">${label}</td>
          <td style="padding:8px 12px;color:#334155">${escapeHtml(value || "Não informado")}</td>
        </tr>`;

      const html = `
        <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px">
          <h2 style="color:#0284C7;margin-bottom:4px">Novo contato via site</h2>
          <p style="color:#64748b;margin-top:0">Mensagem enviada pelo formulário "Fale Conosco" do Gestor Routiner.</p>
          <table style="border-collapse:collapse;width:100%;border:1px solid #e2e8f0">
            ${row("Nome", formData.name)}
            ${row("Empresa", formData.company)}
            ${row("CNPJ/CPF", formData.document)}
            ${row("WhatsApp", formData.whatsapp)}
            ${row("E-mail", formData.email)}
            ${row("Assunto", formData.subject || "Contato via Site")}
          </table>
          <h3 style="color:#0f172a;margin-top:24px">Mensagem</h3>
          <p style="color:#334155;line-height:1.6;white-space:pre-wrap">${escapeHtml(formData.message)}</p>
        </div>
      `;

      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          to: [SITE_CONFIG.adminEmail],
          subject: `[Site] ${formData.subject || "Novo contato via site"} — ${formData.name}`,
          html,
          replyTo: formData.email,
        },
      });

      if (error) throw error;

      toast({ title: "Mensagem enviada!", description: "Entraremos em contato em breve." });
      setFormData({ name: "", company: "", document: "", whatsapp: "", email: "", subject: "", message: "" });
    } catch (err: unknown) {
      console.error("Erro ao enviar:", err);
      toast({ title: "Erro ao enviar", description: "Tente novamente ou fale pelo WhatsApp.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleWhatsApp = () => {
    const message = formData.message
      ? `Olá! Meu nome é ${formData.name || "Cliente"}. ${formData.message}`
      : "Olá! Gostaria de mais informações.";
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const inputCls =
    "bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 h-11 rounded-xl";

  return (
    <div className="bg-white text-slate-900 font-body py-20 lg:py-28 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_50%_0%,rgba(2,132,199,0.10)_0%,rgba(255,255,255,0)_70%)]" />

      <div className="container px-4 relative z-10">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0284C7]/10 border border-[#0284C7]/20 text-sm font-semibold text-[#0284C7] mb-6">
            <MessageCircle className="h-3.5 w-3.5" />
            Contato
          </div>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900 mb-4">
            Fale Conosco
          </h1>
          <p className="text-slate-600 text-lg">
            Conte o que sua empresa precisa. Nosso time responde rápido por e-mail ou WhatsApp.
          </p>
        </div>

        <div className="grid lg:grid-cols-[1.2fr_1fr] gap-8 max-w-6xl mx-auto items-start">
          {/* Form */}
          <div className="rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 p-6 lg:p-8">
            <h2 className="font-display text-xl font-bold text-slate-900 mb-1">Envie sua mensagem</h2>
            <p className="text-sm text-slate-500 mb-6">Campos com * são obrigatórios.</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-slate-700">Nome *</Label>
                  <Input id="name" name="name" value={formData.name} onChange={handleChange} required placeholder="Seu nome" className={inputCls} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company" className="text-slate-700">Empresa</Label>
                  <Input id="company" name="company" value={formData.company} onChange={handleChange} placeholder="Nome da empresa" className={inputCls} />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="document" className="text-slate-700">CNPJ/CPF</Label>
                  <Input id="document" name="document" value={formData.document} onChange={handleChange} placeholder="Opcional" className={inputCls} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="whatsapp" className="text-slate-700">WhatsApp *</Label>
                  <Input id="whatsapp" name="whatsapp" type="tel" value={formData.whatsapp} onChange={handleChange} required placeholder="(00) 00000-0000" className={inputCls} />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-slate-700">E-mail *</Label>
                  <Input id="email" name="email" type="email" value={formData.email} onChange={handleChange} required placeholder="seu@email.com" className={inputCls} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="subject" className="text-slate-700">Assunto</Label>
                  <Input id="subject" name="subject" value={formData.subject} onChange={handleChange} placeholder="Assunto da mensagem" className={inputCls} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="message" className="text-slate-700">Mensagem *</Label>
                <Textarea id="message" name="message" value={formData.message} onChange={handleChange} required placeholder="Como podemos ajudar?" rows={5} className="bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl" />
              </div>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button
                  type="submit"
                  disabled={loading}
                  className="flex-1 gap-2 bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold rounded-xl h-12"
                >
                  <Send className="h-4 w-4" />
                  {loading ? "Enviando..." : "Enviar mensagem"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleWhatsApp}
                  className="gap-2 border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl h-12"
                >
                  <MessageCircle className="h-4 w-4 text-[#0284C7]" />
                  WhatsApp
                </Button>
              </div>
            </form>
          </div>

          {/* Info */}
          <div className="space-y-6">
            <div className="rounded-3xl bg-slate-900 p-6 lg:p-8 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-56 h-56 bg-[#0284C7]/25 rounded-full blur-[90px] -mr-20 -mt-20" />
              <div className="relative z-10">
                <h2 className="font-display text-xl font-bold text-white mb-6">Informações de contato</h2>
                <ul className="space-y-5">
                  <li className="flex items-start gap-4">
                    <div className="p-3 rounded-xl bg-white/10"><Phone className="h-5 w-5 text-[#38BDF8]" /></div>
                    <div>
                      <p className="font-semibold text-white">WhatsApp</p>
                      <a href={`https://wa.me/${SITE_CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer" className="text-slate-400 hover:text-white transition-colors">
                        {SITE_CONFIG.phone}
                      </a>
                    </div>
                  </li>
                  <li className="flex items-start gap-4">
                    <div className="p-3 rounded-xl bg-white/10"><Mail className="h-5 w-5 text-[#38BDF8]" /></div>
                    <div>
                      <p className="font-semibold text-white">E-mail</p>
                      <a href={`mailto:${SITE_CONFIG.email}`} className="text-slate-400 hover:text-white transition-colors break-all">
                        {SITE_CONFIG.email}
                      </a>
                    </div>
                  </li>
                  <li className="flex items-start gap-4">
                    <div className="p-3 rounded-xl bg-white/10"><MapPin className="h-5 w-5 text-[#38BDF8]" /></div>
                    <div>
                      <p className="font-semibold text-white">Localização</p>
                      <p className="text-slate-400">{SITE_CONFIG.address}</p>
                    </div>
                  </li>
                  <li className="flex items-start gap-4">
                    <div className="p-3 rounded-xl bg-white/10"><Clock className="h-5 w-5 text-[#38BDF8]" /></div>
                    <div>
                      <p className="font-semibold text-white">Atendimento</p>
                      <p className="text-slate-400">{SITE_CONFIG.hours}</p>
                    </div>
                  </li>
                </ul>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-6">
              <h3 className="font-display font-bold text-slate-900 mb-2">Atendimento rápido</h3>
              <p className="text-sm text-slate-600 mb-4">
                Prefere falar direto com alguém? Inicie uma conversa agora pelo WhatsApp.
              </p>
              <Button
                onClick={handleWhatsApp}
                className="w-full gap-2 bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold rounded-xl h-12"
              >
                <MessageCircle className="h-5 w-5" />
                Iniciar conversa no WhatsApp
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contato;
