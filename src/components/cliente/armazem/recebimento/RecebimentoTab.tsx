import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MapPin, PackageCheck, Settings2, Table as TableIcon, Tag, Warehouse } from "lucide-react";
import { cn } from "@/lib/utils";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import LabelGenerateTab from "./LabelGenerateTab";
import LabelsPanelTab from "./LabelsPanelTab";
import ReceiveScanTab from "./ReceiveScanTab";
import StoreScanTab from "./StoreScanTab";
import StockLocationsTab from "./StockLocationsTab";
import LabelTemplateTab from "./LabelTemplateTab";

/**
 * Fluxo logístico de recebimento:
 * gerar etiquetas → receber (bipar etiqueta) → armazenar (bipar local + etiqueta).
 *
 * A área do cliente controla o tema por contexto (não pela classe `dark` global),
 * por isso aplicamos a classe aqui para que os componentes usem os tokens corretos.
 */
export default function RecebimentoTab() {
  const [tab, setTab] = useState("gerar");
  const { isDark } = useClientThemeClasses();

  const triggerClass =
    "rounded-none border border-transparent px-3 py-2 text-xs font-medium data-[state=active]:border-border data-[state=active]:bg-card data-[state=active]:text-foreground";

  return (
    <div className={cn(isDark && "dark", "bg-background text-foreground")}>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-none border border-border bg-muted/40 p-1">
          <TabsTrigger value="gerar" className={triggerClass}><Tag className="mr-2 h-4 w-4" />Gerar etiquetas</TabsTrigger>
          <TabsTrigger value="painel" className={triggerClass}><TableIcon className="mr-2 h-4 w-4" />Painel de etiquetas</TabsTrigger>
          <TabsTrigger value="receber" className={triggerClass}><PackageCheck className="mr-2 h-4 w-4" />Receber</TabsTrigger>
          <TabsTrigger value="armazenar" className={triggerClass}><Warehouse className="mr-2 h-4 w-4" />Armazenar</TabsTrigger>
          <TabsTrigger value="enderecos" className={triggerClass}><MapPin className="mr-2 h-4 w-4" />Endereços</TabsTrigger>
          <TabsTrigger value="modelo" className={triggerClass}><Settings2 className="mr-2 h-4 w-4" />Personalizar etiqueta</TabsTrigger>
        </TabsList>

        <TabsContent value="gerar"><LabelGenerateTab onGenerated={() => setTab("painel")} /></TabsContent>
        <TabsContent value="painel"><LabelsPanelTab /></TabsContent>
        <TabsContent value="receber"><ReceiveScanTab /></TabsContent>
        <TabsContent value="armazenar"><StoreScanTab /></TabsContent>
        <TabsContent value="enderecos"><StockLocationsTab /></TabsContent>
        <TabsContent value="modelo"><LabelTemplateTab /></TabsContent>
      </Tabs>
    </div>
  );
}
