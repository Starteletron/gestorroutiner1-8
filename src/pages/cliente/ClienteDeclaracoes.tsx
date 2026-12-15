import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { useLanguage } from "@/contexts/LanguageContext";
import { ClientDeclarationsView } from "@/components/cliente/ClientDeclarationsView";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const ClienteDeclaracoes = () => {
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const { t } = useLanguage();

  if (!selectedCompany) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className={theme.textSecondary}>{t.selectCompanyTaxes}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      <ClientDeclarationsView companyId={selectedCompany.id} />
    </div>
  );
};

export default ClienteDeclaracoes;
