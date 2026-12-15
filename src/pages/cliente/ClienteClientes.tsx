import { useState } from "react";
import PDVClientes from "./pdv/PDVClientes";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Users, Activity, MessageSquareText, Send } from "lucide-react";
import ClienteLifecycleDashboard from "@/components/cliente/ClienteLifecycleDashboard";
import ClienteWhatsAppTemplates from "@/components/cliente/ClienteWhatsAppTemplates";
import ClienteDisparoMassa from "@/components/cliente/ClienteDisparoMassa";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";

const ClienteClientes = () => {
  const [tab, setTab] = useState("gestao");
  const { isDark } = useClientThemeClasses();

  return (
    <div className={cn("space-y-4", isDark ? "text-slate-100" : "text-slate-900")}>
      <Tabs value={tab} onValueChange={setTab} className="w-full space-y-4">
        <TabsList className="w-full justify-start overflow-x-auto bg-muted/60 p-1 border">
          <TabsTrigger value="gestao" className="gap-2">
            <Users className="h-4 w-4" />
            Gestão de Clientes
          </TabsTrigger>
          <TabsTrigger value="ciclo" className="gap-2">
            <Activity className="h-4 w-4" />
            Ciclo de Vida & Retenção
          </TabsTrigger>
          <TabsTrigger value="templates" className="gap-2">
            <MessageSquareText className="h-4 w-4" />
            Templates WhatsApp
          </TabsTrigger>
          <TabsTrigger value="disparo" className="gap-2">
            <Send className="h-4 w-4" />
            Disparo em Massa
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gestao" className="m-0 focus-visible:outline-none">
          <PDVClientes />
        </TabsContent>

        <TabsContent value="ciclo" className="m-0 focus-visible:outline-none">
          <ClienteLifecycleDashboard />
        </TabsContent>

        <TabsContent value="templates" className="m-0 focus-visible:outline-none">
          <ClienteWhatsAppTemplates />
        </TabsContent>

        <TabsContent value="disparo" className="m-0 focus-visible:outline-none">
          <ClienteDisparoMassa />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteClientes;
