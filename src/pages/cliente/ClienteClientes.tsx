import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Users, HeartPulse, MessageSquareText, Send, Search, X } from "lucide-react";
import { TomadoresList } from "@/components/cliente/TomadoresList";
import ClienteLifecycleDashboard from "@/components/cliente/ClienteLifecycleDashboard";
import ClienteWhatsAppTemplates from "@/components/cliente/ClienteWhatsAppTemplates";
import ClienteDisparoMassa from "@/components/cliente/ClienteDisparoMassa";

const ClienteClientes = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const [activeTab, setActiveTab] = usePersistentFilter<string>("ClienteClientes:activeTab", "clientes");
  const [searchTerm, setSearchTerm] = usePersistentFilter<string>("ClienteClientes:searchTerm", "");

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={theme.textSecondary}>Selecione uma empresa para gerenciar os clientes.</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-4 overflow-x-hidden">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full min-w-0">
        {/* Abas: quebram linha no celular/tablet em vez de gerar rolagem horizontal */}
        <TabsList
          className={cn(
            "w-full h-auto flex flex-wrap justify-start gap-1 p-1",
            isDark ? "bg-[#0a0a0a] border border-white/10" : "bg-white border border-slate-200"
          )}
        >
          <TabsTrigger
            value="clientes"
            className={cn(
              "gap-1.5 text-xs sm:text-sm whitespace-nowrap",
              isDark && "data-[state=active]:bg-white/10 data-[state=active]:text-white"
            )}
          >
            <Users className="h-4 w-4 shrink-0" />
            Gestão de Clientes
          </TabsTrigger>
          <TabsTrigger
            value="lifecycle"
            className={cn(
              "gap-1.5 text-xs sm:text-sm whitespace-nowrap",
              isDark && "data-[state=active]:bg-white/10 data-[state=active]:text-white"
            )}
          >
            <HeartPulse className="h-4 w-4 shrink-0" />
            Ciclo de Vida &amp; Retenção
          </TabsTrigger>
          <TabsTrigger
            value="templates"
            className={cn(
              "gap-1.5 text-xs sm:text-sm whitespace-nowrap",
              isDark && "data-[state=active]:bg-white/10 data-[state=active]:text-white"
            )}
          >
            <MessageSquareText className="h-4 w-4 shrink-0" />
            Templates WhatsApp
          </TabsTrigger>
          <TabsTrigger
            value="disparo"
            className={cn(
              "gap-1.5 text-xs sm:text-sm whitespace-nowrap",
              isDark && "data-[state=active]:bg-white/10 data-[state=active]:text-white"
            )}
          >
            <Send className="h-4 w-4 shrink-0" />
            Disparo em Massa
          </TabsTrigger>
        </TabsList>

        {/* Barra de pesquisa fixa, logo abaixo das abas, em largura total (desktop, tablet e celular) */}
        <div className="relative w-full min-w-0 mt-3">
          <Search
            className={cn(
              "absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none",
              isDark ? "text-gray-400" : "text-muted-foreground"
            )}
          />
          <Input
            type="search"
            inputMode="search"
            autoComplete="off"
            aria-label="Buscar cliente"
            placeholder="Buscar cliente por nome, CPF/CNPJ ou telefone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={cn(
              "pl-9 pr-9 w-full min-w-0 h-11 text-sm",
              isDark && "bg-[#161b22] border-white/10 text-white placeholder:text-gray-500"
            )}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              aria-label="Limpar busca"
              className={cn(
                "absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded",
                isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-muted text-muted-foreground"
              )}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <TabsContent value="clientes" className="mt-4 w-full min-w-0">
          <TomadoresList searchTerm={searchTerm} onSearchTermChange={setSearchTerm} hideSearch />
        </TabsContent>

        <TabsContent value="lifecycle" className="mt-4 w-full min-w-0">
          <ClienteLifecycleDashboard />
        </TabsContent>

        <TabsContent value="templates" className="mt-4 w-full min-w-0">
          <ClienteWhatsAppTemplates />
        </TabsContent>

        <TabsContent value="disparo" className="mt-4 w-full min-w-0">
          <ClienteDisparoMassa />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteClientes;
