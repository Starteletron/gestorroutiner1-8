import { useSearchParams } from "react-router-dom";
import { BellRing, FileText, Mail, MessageCircle, MessagesSquare } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CompanyPicker } from "@/components/app/central/CompanyPicker";
import { WhatsAppHistoryTab } from "@/components/app/mensagens/WhatsAppHistoryTab";
import { EmailHistoryTab } from "@/components/app/mensagens/EmailHistoryTab";
import { ClientNoticesTab } from "@/components/app/mensagens/ClientNoticesTab";
import { TemplatesTab } from "@/components/app/mensagens/TemplatesTab";
import { useOfficeCompanies } from "@/hooks/useOfficeCompanies";
import { daysAgoBrasilia, todayBrasilia } from "@/lib/central-rules";

const isDay = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default function CentralMensagens() {
  const [params, setParams] = useSearchParams();
  const set = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
      return next;
    }, { replace: true });

  const tab = params.get("tab") || "whatsapp";
  const to = isDay(params.get("ate")) ? params.get("ate")! : todayBrasilia();
  const fromRaw = isDay(params.get("de")) ? params.get("de")! : daysAgoBrasilia(30);
  const from = fromRaw > to ? to : fromRaw;
  const company = params.get("empresa") || "";
  const q = params.get("q") || "";
  const { companies } = useOfficeCompanies();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <MessagesSquare className="h-8 w-8 shrink-0 text-accent" />
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">Central de Mensagens</h1>
          <p className="text-muted-foreground">Tudo o que o escritório enviou aos clientes por WhatsApp e e-mail</p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => set({ tab: v === "whatsapp" ? null : v, pg: null })}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="whatsapp" className="gap-2"><MessageCircle className="h-4 w-4" />WhatsApp</TabsTrigger>
          <TabsTrigger value="email" className="gap-2"><Mail className="h-4 w-4" />E-mails</TabsTrigger>
          <TabsTrigger value="avisos" className="gap-2"><BellRing className="h-4 w-4" />Avisos aos clientes</TabsTrigger>
          <TabsTrigger value="modelos" className="gap-2"><FileText className="h-4 w-4" />Modelos de mensagem</TabsTrigger>
        </TabsList>

        {(tab === "whatsapp" || tab === "email") && (
          <Card className="mt-6">
            <CardContent className="grid gap-3 py-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="msg-de">Data inicial</Label>
                <Input id="msg-de" type="date" value={from} max={to} onChange={(e) => set({ de: e.target.value || null, pg: null })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="msg-ate">Data final</Label>
                <Input id="msg-ate" type="date" value={to} min={from} onChange={(e) => set({ ate: e.target.value || null, pg: null })} />
              </div>
              {tab === "email" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="msg-empresa">Empresa</Label>
                    <CompanyPicker id="msg-empresa" companies={companies} value={company} allLabel="Todas as empresas" onChange={(id) => set({ empresa: id || null })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="msg-q">Buscar</Label>
                    <Input id="msg-q" placeholder="Empresa ou e-mail..." value={q} onChange={(e) => set({ q: e.target.value || null })} />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        <TabsContent value="whatsapp" className="mt-4">
          <WhatsAppHistoryTab from={from} to={to} company={company} status={params.get("sit") || ""} origin={params.get("origem") || ""}
            q={q} page={Math.max(1, Number(params.get("pg")) || 1)} set={set} />
        </TabsContent>
        <TabsContent value="email" className="mt-4">
          <EmailHistoryTab from={from} to={to} company={company} q={q} />
        </TabsContent>
        <TabsContent value="avisos" className="mt-6">
          <ClientNoticesTab company={company} status={params.get("aviso") || ""} q={q} set={set} />
        </TabsContent>
        <TabsContent value="modelos" className="mt-6">
          <TemplatesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
