import { useDepartment, DEPARTMENT_LABELS } from "@/contexts/DepartmentContext";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, Building, FileText, Calculator, Users, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import { Database } from "@/integrations/supabase/types";

type DepartmentType = Database["public"]["Enums"]["department_type"];

const DEPARTMENT_ICONS: Record<DepartmentType, React.ComponentType<{ className?: string }>> = {
  processual: FileText,
  fiscal: Calculator,
  contabil: Building,
  dp: Users,
  financeiro: DollarSign,
};

interface DepartmentSelectorProps {
  className?: string;
  variant?: "default" | "compact";
}

const DepartmentSelector = ({ className, variant = "default" }: DepartmentSelectorProps) => {
  const { userDepartments, selectedDepartment, setSelectedDepartment, hasMultipleDepartments, loading } = useDepartment();

  // Não renderiza nada durante o loading para evitar flash
  if (loading) {
    return null;
  }

  // Só mostra se tiver múltiplos departamentos E um selecionado
  if (!hasMultipleDepartments || !selectedDepartment) {
    return null;
  }

  const Icon = DEPARTMENT_ICONS[selectedDepartment];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={cn(
            "gap-2 border-accent/30 bg-accent/5 hover:bg-accent/10",
            variant === "compact" && "h-8 px-2 text-xs",
            className
          )}
        >
          <Icon className={cn("h-4 w-4", variant === "compact" && "h-3 w-3")} />
          <span className={variant === "compact" ? "sr-only sm:not-sr-only" : ""}>
            {DEPARTMENT_LABELS[selectedDepartment]}
          </span>
          <ChevronDown className={cn("h-4 w-4 opacity-50", variant === "compact" && "h-3 w-3")} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {userDepartments.map((dept) => {
          const DeptIcon = DEPARTMENT_ICONS[dept];
          return (
            <DropdownMenuItem
              key={dept}
              onClick={() => setSelectedDepartment(dept)}
              className={cn(
                "gap-2 cursor-pointer",
                dept === selectedDepartment && "bg-accent/10 font-medium"
              )}
            >
              <DeptIcon className="h-4 w-4" />
              {DEPARTMENT_LABELS[dept]}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default DepartmentSelector;
