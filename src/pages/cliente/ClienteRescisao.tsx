import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import RescisaoHome from "@/components/cliente/contabilidade/rescisao/RescisaoHome";

export default function ClienteRescisao() {
  const { selectedCompany } = useClient();
  const { theme, isDark } = useClientThemeClasses();

  if (!selectedCompany) return null;

  return (
    <div className="container mx-auto py-6 space-y-6">
      <RescisaoHome companyId={selectedCompany.id} />
    </div>
  );
}
