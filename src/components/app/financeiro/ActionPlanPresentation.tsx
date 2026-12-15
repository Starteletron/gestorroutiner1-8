import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Json } from "@/integrations/supabase/types";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Target,
  HelpCircle,
  MapPin,
  Calendar,
  Users,
  Wrench,
  DollarSign,
  Trophy,
  Presentation,
  Printer,
  X,
  CheckCircle2
} from "lucide-react";
import { cn } from "@/lib/utils";

// Print styles injected when printing
const printStyles = `
@media print {
  @page {
    size: landscape;
    margin: 10mm;
  }
  
  body * {
    visibility: hidden;
  }
  
  .action-plan-print-area,
  .action-plan-print-area * {
    visibility: visible !important;
  }
  
  .action-plan-print-area {
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    background: white !important;
  }
  
  .print-hidden {
    display: none !important;
  }
  
  .print-grid {
    display: grid !important;
    grid-template-columns: repeat(4, 1fr) !important;
    gap: 8px !important;
  }
  
  .print-card {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}
`;

interface ActionPlanPresentationProps {
  companyId: string;
  companyName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ActionPlanItem {
  id: string;
  text: string;
}

interface PresentationSection {
  key: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  gradient: string;
  bgColor: string;
}

const PRESENTATION_SECTIONS: PresentationSection[] = [
  {
    key: "what",
    title: "O QUE",
    subtitle: "Será feito",
    icon: <Target className="h-6 w-6" />,
    gradient: "from-blue-500 to-blue-600",
    bgColor: "bg-blue-50 dark:bg-blue-950/30"
  },
  {
    key: "why",
    title: "POR QUÊ",
    subtitle: "Motivo",
    icon: <HelpCircle className="h-6 w-6" />,
    gradient: "from-purple-500 to-purple-600",
    bgColor: "bg-purple-50 dark:bg-purple-950/30"
  },
  {
    key: "where_apply",
    title: "ONDE",
    subtitle: "Local de aplicação",
    icon: <MapPin className="h-6 w-6" />,
    gradient: "from-green-500 to-green-600",
    bgColor: "bg-green-50 dark:bg-green-950/30"
  },
  {
    key: "when_phases",
    title: "QUANDO",
    subtitle: "Cronograma",
    icon: <Calendar className="h-6 w-6" />,
    gradient: "from-amber-500 to-amber-600",
    bgColor: "bg-amber-50 dark:bg-amber-950/30"
  },
  {
    key: "who",
    title: "QUEM",
    subtitle: "Responsáveis",
    icon: <Users className="h-6 w-6" />,
    gradient: "from-cyan-500 to-cyan-600",
    bgColor: "bg-cyan-50 dark:bg-cyan-950/30"
  },
  {
    key: "how",
    title: "COMO",
    subtitle: "Metodologia",
    icon: <Wrench className="h-6 w-6" />,
    gradient: "from-rose-500 to-rose-600",
    bgColor: "bg-rose-50 dark:bg-rose-950/30"
  },
  {
    key: "how_much",
    title: "QUANTO",
    subtitle: "Investimento",
    icon: <DollarSign className="h-6 w-6" />,
    gradient: "from-emerald-500 to-emerald-600",
    bgColor: "bg-emerald-50 dark:bg-emerald-950/30"
  },
  {
    key: "resultado_esperado",
    title: "RESULTADO",
    subtitle: "Meta esperada",
    icon: <Trophy className="h-6 w-6" />,
    gradient: "from-yellow-500 to-yellow-600",
    bgColor: "bg-yellow-50 dark:bg-yellow-950/30"
  }
];

const parseItems = (items: Json | null | undefined): ActionPlanItem[] => {
  if (!items || !Array.isArray(items)) return [];
  return items
    .filter((item): item is { id: string; text: string } =>
      typeof item === 'object' && item !== null && 'id' in item && 'text' in item
    )
    .map(item => ({ id: String(item.id), text: String(item.text) }));
};

export default function ActionPlanPresentation({
  companyId,
  companyName,
  open,
  onOpenChange
}: ActionPlanPresentationProps) {
  // Inject print styles when component mounts
  useEffect(() => {
    const styleId = 'action-plan-print-styles';
    if (!document.getElementById(styleId)) {
      const styleSheet = document.createElement('style');
      styleSheet.id = styleId;
      styleSheet.textContent = printStyles;
      document.head.appendChild(styleSheet);
    }
    return () => {
      const existingStyle = document.getElementById(styleId);
      if (existingStyle) {
        existingStyle.remove();
      }
    };
  }, []);

  const { data: actionPlan } = useQuery({
    queryKey: ["company-action-plan", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_action_plans")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    enabled: open
  });

  const getSectionItems = (key: string): ActionPlanItem[] => {
    if (!actionPlan) return [];
    const items = actionPlan[key as keyof typeof actionPlan];
    return parseItems(items as Json);
  };

  const totalItems = PRESENTATION_SECTIONS.reduce((acc, section) => {
    return acc + getSectionItems(section.key).length;
  }, 0);

  const filledSections = PRESENTATION_SECTIONS.filter(
    section => getSectionItems(section.key).length > 0
  ).length;

  const completionPercentage = Math.round((filledSections / PRESENTATION_SECTIONS.length) * 100);

  const handlePrint = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] w-[95vw] h-[95vh] p-0 overflow-hidden">
        <div className="action-plan-print-area h-full flex flex-col bg-background">
          {/* Header */}
          <div className="bg-gradient-to-r from-primary to-primary/80 text-primary-foreground p-6 print:p-3 shrink-0">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold print:text-lg">
                  {actionPlan?.titulo || "Plano de Ação Estratégico"}
                </h1>
                <p className="text-primary-foreground/80 mt-1 print:text-sm">{companyName}</p>
              </div>
              <div className="flex items-center gap-3 print-hidden">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handlePrint}
                  className="gap-2"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onOpenChange(false)}
                  className="text-primary-foreground hover:bg-primary-foreground/20"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
            </div>

            {/* Progress indicator */}
            <div className="mt-4 flex items-center gap-4 print:mt-2">
              <div className="flex-1">
                <div className="flex justify-between text-sm mb-1 print:text-xs">
                  <span>Progresso do Plano</span>
                  <span>{completionPercentage}% completo</span>
                </div>
                <Progress value={completionPercentage} className="h-2 bg-primary-foreground/20" />
              </div>
              <Badge variant="secondary" className="text-sm print:text-xs">
                {totalItems} itens definidos
              </Badge>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-auto p-6 print:p-3 print:overflow-visible">
            <div className="print-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 print:gap-2">
              {PRESENTATION_SECTIONS.map((section) => {
                const items = getSectionItems(section.key);
                const hasItems = items.length > 0;

                return (
                  <div
                    key={section.key}
                    className={cn(
                      "print-card rounded-xl border overflow-hidden transition-all",
                      hasItems ? "shadow-sm" : "opacity-60"
                    )}
                  >
                    {/* Section header */}
                    <div className={cn("p-3 print:p-2 bg-gradient-to-r text-white", section.gradient)}>
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 print:p-1 bg-white/20 rounded-lg">
                          {section.icon}
                        </div>
                        <div>
                          <h3 className="font-bold text-base print:text-sm">{section.title}</h3>
                          <p className="text-white/80 text-xs">{section.subtitle}</p>
                        </div>
                      </div>
                    </div>

                    {/* Section content */}
                    <div className={cn("p-3 print:p-2 min-h-[80px] print:min-h-0", section.bgColor)}>
                      {hasItems ? (
                        <ul className="space-y-1">
                          {items.map((item) => (
                            <li key={item.id} className="flex items-start gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5 text-green-600 dark:text-green-400 mt-0.5 shrink-0 print:h-3 print:w-3" />
                              <span className="text-xs text-foreground print:text-[10px] print:leading-tight">{item.text}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-muted-foreground text-xs italic">
                          Nenhum item definido
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="mt-6 pt-4 border-t text-center text-muted-foreground text-xs print:mt-3 print:pt-2">
              <p>Metodologia 5W2H • Planejamento Estratégico Empresarial</p>
              <p className="mt-1">
                Gerado em {new Date().toLocaleDateString('pt-BR', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric'
                })}
              </p>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Trigger button component for easy integration
export function ActionPlanPresentationTrigger({
  companyId,
  companyName
}: {
  companyId: string;
  companyName: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="gap-2"
      >
        <Presentation className="h-4 w-4" />
        Apresentar Plano
      </Button>
      <ActionPlanPresentation
        companyId={companyId}
        companyName={companyName}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
