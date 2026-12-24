import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { RhWeeklyPayrollTab } from "@/components/cliente/RhWeeklyPayrollTab";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

const ClienteRhSalarios = () => {
  const { selectedCompany, loading } = useClient();
  const { isDark, theme } = useClientThemeClasses();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!selectedCompany) {
    return (
      <Card className={cn(isDark ? "bg-white/[0.03] border-white/10" : "bg-white border-slate-200")}>
        <CardContent className="py-12 text-center">
          <p className={cn("text-sm", theme.textSecondary)}>Selecione uma empresa para gerenciar os salários.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className={cn("p-2.5 rounded-lg", isDark ? "bg-white/10" : "bg-slate-900/5")}>
          <Wallet className={cn("h-5 w-5", isDark ? "text-white" : "text-slate-900")} />
        </div>
        <div>
          <h1 className={cn("text-xl font-bold", isDark ? "text-white" : "text-slate-900")}>
            Salários · Diárias e Comissões
          </h1>
          <p className={cn("text-sm", theme.textSecondary)}>
            Controle semanal do que cada vendedor e cada lavador tem a receber de comissão e diária.
          </p>
        </div>
      </div>

      <RhWeeklyPayrollTab companyId={selectedCompany.id} />
    </div>
  );
};

export default ClienteRhSalarios;
