import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import ServiceCatalogManager from "@/components/fiscal/ServiceCatalogManager";
import { Briefcase, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export default function ClienteServicos() {
  const { selectedCompany, loading } = useClient();
  const { isDark } = useClientTheme();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!selectedCompany?.id) {
    return (
      <div className="p-6 text-muted-foreground">Selecione uma empresa para gerenciar os serviços.</div>
    );
  }

  return (
    <div className={cn("mobile-native-page space-y-6 p-3 text-foreground md:p-6", isDark && "dark")}>
      <div className="hidden items-center gap-3 sm:flex">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Briefcase className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Serviços</h1>
          <p className="text-sm text-muted-foreground">
            Cadastre a descrição, o preço e a disponibilidade dos serviços. A parte fiscal é feita pela contabilidade.
          </p>
        </div>
      </div>

      <ServiceCatalogManager companyId={selectedCompany.id} mode="client" />
    </div>
  );
}
