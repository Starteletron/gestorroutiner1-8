import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ShoppingCart, History } from "lucide-react";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useClient } from "@/contexts/ClientContext";
import PDVPedidosSite from "./pdv/PDVPedidosSite";
import PDVHistorico from "./pdv/PDVHistorico";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

interface TabIconTriggerProps {
  value: string;
  icon: any;
  label: string;
  activeTab: string;
  isDark: boolean;
}

const TabIconTrigger = ({ value, icon: Icon, label, activeTab, isDark }: TabIconTriggerProps) => {
  const isActive = activeTab === value;
  return (
    <TabsTrigger
      value={value}
      title={label}
      aria-label={label}
      className={cn(
        "relative flex items-center justify-center gap-2 rounded-none px-3 py-2.5 transition-all duration-200",
        "data-[state=active]:shadow-none data-[state=active]:bg-transparent",
        isDark
          ? cn("text-slate-400 hover:text-white", "data-[state=active]:text-white")
          : cn("text-slate-500 hover:text-[#1e3a5f]", "data-[state=active]:text-[#1e3a5f]")
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="max-w-[10rem] truncate text-xs font-medium">{label}</span>
      {isActive && (
        <span
          className={cn(
            "absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-3/4 rounded-full",
            isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]"
          )}
        />
      )}
    </TabsTrigger>
  );
};

const ClienteGestaoPedidos = () => {
  const { selectedCompany, companies, setSelectedCompany } = useClient();
  const { isDark } = useClientThemeClasses();
  const [activeTab, setActiveTab] = useState("pedidos");

  useEffect(() => {
    if (!selectedCompany && companies.length === 1) {
      setSelectedCompany(companies[0]);
    }
  }, [selectedCompany, companies, setSelectedCompany]);

  return (
    <div className="space-y-3">
      {companies.length > 1 && (
        <div className="flex justify-end">
          <Select
            value={selectedCompany?.id || ""}
            onValueChange={(companyId) => {
              const company = companies.find((item) => item.id === companyId) || null;
              setSelectedCompany(company);
            }}
          >
            <SelectTrigger className="w-full sm:w-80">
              <SelectValue placeholder="Selecione uma empresa" />
            </SelectTrigger>
            <SelectContent>
              {companies.map((company) => (
                <SelectItem key={company.id} value={company.id}>
                  {company.razao_social || company.nome_fantasia || company.cnpj || "Empresa"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {!selectedCompany && companies.length !== 0 && (
        <div className="rounded-lg border bg-card p-6 text-center text-muted-foreground">
          Selecione uma empresa para acessar a gestão de pedidos.
        </div>
      )}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="p-1.5">
          <ReorderableTabsList groupKey="ClienteGestaoPedidos" className="w-full max-w-full flex-wrap justify-start gap-1 bg-transparent h-auto p-0">
            <TabIconTrigger value="pedidos" icon={ShoppingCart} label="Pedidos do Site" activeTab={activeTab} isDark={isDark} />
            <TabIconTrigger value="historico" icon={History} label="Histórico de Vendas" activeTab={activeTab} isDark={isDark} />
          </ReorderableTabsList>
        </div>

        <TabsContent value="pedidos" className="mt-3">
          <PDVPedidosSite />
        </TabsContent>
        <TabsContent value="historico" className="mt-3">
          <PDVHistorico />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ClienteGestaoPedidos;
