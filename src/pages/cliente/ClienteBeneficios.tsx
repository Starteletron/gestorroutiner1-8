import CompanyBenefitsManager from "@/components/cliente/CompanyBenefitsManager";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";
import { Gift } from "lucide-react";

const ClienteBeneficios = () => {
  const { isDark, theme } = useClientThemeClasses();

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className={cn(
          "w-10 h-10 rounded-xl flex items-center justify-center",
          isDark ? "bg-[#1e3a5f]/40" : "bg-[#1e3a5f]/10"
        )}>
          <Gift className={cn("h-5 w-5", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")} />
        </div>
        <div>
          <h2 className={cn("text-lg font-bold", theme.textPrimary)}>
            Benefícios Comerciais
          </h2>
          <p className={cn("text-xs", theme.textSecondary)}>
            Gerencie descontos, cupons e brindes por cliente.
          </p>
        </div>
      </div>

      <CompanyBenefitsManager />
    </div>
  );
};

export default ClienteBeneficios;
