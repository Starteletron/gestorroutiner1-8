import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Json } from "@/integrations/supabase/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Target,
  HelpCircle,
  MapPin,
  Calendar,
  Users,
  Wrench,
  DollarSign,
  Trophy,
  Plus,
  Trash2,
  Save,
  GripVertical,
  ChevronDown,
  ChevronUp,
  Presentation
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import ActionPlanPresentation from "./ActionPlanPresentation";

interface ActionPlan5W2HProps {
  companyId: string;
  companyName: string;
}

interface ActionPlanItem {
  id: string;
  text: string;
}

interface ActionPlanSection {
  key: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  color: string;
  placeholder: string;
}

const SECTIONS: ActionPlanSection[] = [
  {
    key: "what",
    title: "WHAT",
    subtitle: "O que será feito?",
    icon: <Target className="h-5 w-5" />,
    color: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    placeholder: "Ex: Criar capital de giro inicial de R$ 10.000,00"
  },
  {
    key: "why",
    title: "WHY",
    subtitle: "Por que será feito?",
    icon: <HelpCircle className="h-5 w-5" />,
    color: "bg-purple-500/10 text-purple-600 border-purple-500/20",
    placeholder: "Ex: Reduzir custos financeiros com juros"
  },
  {
    key: "where_apply",
    title: "WHERE",
    subtitle: "Onde será feito?",
    icon: <MapPin className="h-5 w-5" />,
    color: "bg-green-500/10 text-green-600 border-green-500/20",
    placeholder: "Ex: No controle financeiro interno da empresa"
  },
  {
    key: "when_phases",
    title: "WHEN",
    subtitle: "Quando será feito?",
    icon: <Calendar className="h-5 w-5" />,
    color: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    placeholder: "Ex: Fase 1 - Reservas mensais até atingir R$ 10.000,00"
  },
  {
    key: "who",
    title: "WHO",
    subtitle: "Quem será responsável?",
    icon: <Users className="h-5 w-5" />,
    color: "bg-cyan-500/10 text-cyan-600 border-cyan-500/20",
    placeholder: "Ex: Responsável financeiro da empresa"
  },
  {
    key: "how",
    title: "HOW",
    subtitle: "Como será feito?",
    icon: <Wrench className="h-5 w-5" />,
    color: "bg-rose-500/10 text-rose-600 border-rose-500/20",
    placeholder: "Ex: Analisar o lucro mensal"
  },
  {
    key: "how_much",
    title: "HOW MUCH",
    subtitle: "Quanto custará?",
    icon: <DollarSign className="h-5 w-5" />,
    color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    placeholder: "Ex: Fase 1: R$ 10.000,00 de capital inicial"
  },
  {
    key: "resultado_esperado",
    title: "RESULTADO ESPERADO",
    subtitle: "O que se espera alcançar?",
    icon: <Trophy className="h-5 w-5" />,
    color: "bg-yellow-500/10 text-yellow-600 border-yellow-500/20",
    placeholder: "Ex: Empresa iniciando cada mês com R$ 23.000,00 em caixa"
  }
];

export default function ActionPlan5W2H({ companyId, companyName }: ActionPlan5W2HProps) {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState("Plano de Ação – Formação do Capital de Giro");
  const [sections, setSections] = useState<Record<string, ActionPlanItem[]>>({});
  const [newItems, setNewItems] = useState<Record<string, string>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [showPresentation, setShowPresentation] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    SECTIONS.forEach(s => { initial[s.key] = true; });
    return initial;
  });

  // Fetch existing action plan
  const { data: actionPlan, isLoading } = useQuery({
    queryKey: ["company-action-plan", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_action_plans")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();

      if (error) throw error;
      return data;
    }
  });

  // Helper to parse JSON items
  const parseItems = (items: Json | null | undefined): ActionPlanItem[] => {
    if (!items || !Array.isArray(items)) return [];
    return items
      .filter((item): item is { id: string; text: string } => 
        typeof item === 'object' && item !== null && 'id' in item && 'text' in item
      )
      .map(item => ({ id: String(item.id), text: String(item.text) }));
  };

  // Initialize sections from data
  useEffect(() => {
    if (actionPlan) {
      setTitulo(actionPlan.titulo || "Plano de Ação");
      const loaded: Record<string, ActionPlanItem[]> = {};
      SECTIONS.forEach(section => {
        const items = actionPlan[section.key as keyof typeof actionPlan];
        loaded[section.key] = parseItems(items as Json);
      });
      setSections(loaded);
    } else {
      // Initialize empty sections
      const empty: Record<string, ActionPlanItem[]> = {};
      SECTIONS.forEach(s => { empty[s.key] = []; });
      setSections(empty);
    }
    setHasChanges(false);
  }, [actionPlan]);

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        company_id: companyId,
        titulo,
        what: (sections.what || []) as unknown as Json,
        why: (sections.why || []) as unknown as Json,
        where_apply: (sections.where_apply || []) as unknown as Json,
        when_phases: (sections.when_phases || []) as unknown as Json,
        who: (sections.who || []) as unknown as Json,
        how: (sections.how || []) as unknown as Json,
        how_much: (sections.how_much || []) as unknown as Json,
        resultado_esperado: (sections.resultado_esperado || []) as unknown as Json
      };

      if (actionPlan?.id) {
        const { error } = await supabase
          .from("company_action_plans")
          .update(payload)
          .eq("id", actionPlan.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("company_action_plans")
          .insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-action-plan", companyId] });
      toast.success("Plano de Ação salvo com sucesso!");
      setHasChanges(false);
    },
    onError: (error) => {
      console.error("Erro ao salvar:", error);
      toast.error("Erro ao salvar o plano. Tente novamente.");
    }
  });

  const addItem = (sectionKey: string) => {
    const text = newItems[sectionKey]?.trim();
    if (!text) return;

    const newItem: ActionPlanItem = {
      id: crypto.randomUUID(),
      text
    };

    setSections(prev => ({
      ...prev,
      [sectionKey]: [...(prev[sectionKey] || []), newItem]
    }));
    setNewItems(prev => ({ ...prev, [sectionKey]: "" }));
    setHasChanges(true);
  };

  const removeItem = (sectionKey: string, itemId: string) => {
    setSections(prev => ({
      ...prev,
      [sectionKey]: (prev[sectionKey] || []).filter(item => item.id !== itemId)
    }));
    setHasChanges(true);
  };

  const updateItem = (sectionKey: string, itemId: string, newText: string) => {
    setSections(prev => ({
      ...prev,
      [sectionKey]: (prev[sectionKey] || []).map(item =>
        item.id === itemId ? { ...item, text: newText } : item
      )
    }));
    setHasChanges(true);
  };

  const toggleSection = (key: string) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">Carregando plano de ação...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex-1 min-w-[300px]">
          <Input
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value);
              setHasChanges(true);
            }}
            className="text-xl font-bold border-none bg-transparent px-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            placeholder="Título do Plano de Ação"
          />
          <p className="text-sm text-muted-foreground mt-1">
            Método 5W2H - Planejamento estruturado para ações estratégicas
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setShowPresentation(true)}
            className="gap-2"
          >
            <Presentation className="h-4 w-4" />
            Apresentar
          </Button>
          <Button 
            onClick={() => saveMutation.mutate()} 
            disabled={!hasChanges || saveMutation.isPending}
            className="gap-2"
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "Salvando..." : "Salvar Plano"}
          </Button>
        </div>
      </div>

      {/* Presentation Modal */}
      <ActionPlanPresentation
        companyId={companyId}
        companyName={companyName}
        open={showPresentation}
        onOpenChange={setShowPresentation}
      />

      {/* Sections Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SECTIONS.map((section) => (
          <Collapsible
            key={section.key}
            open={expandedSections[section.key]}
            onOpenChange={() => toggleSection(section.key)}
          >
            <Card className="shadow-sm overflow-hidden">
              <CollapsibleTrigger asChild>
                <CardHeader className={cn("cursor-pointer transition-colors hover:bg-muted/50", section.color)}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-background/50">
                        {section.icon}
                      </div>
                      <div>
                        <CardTitle className="text-base flex items-center gap-2">
                          {section.title}
                          <Badge variant="secondary" className="text-xs font-normal">
                            {(sections[section.key] || []).length} itens
                          </Badge>
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          {section.subtitle}
                        </CardDescription>
                      </div>
                    </div>
                    {expandedSections[section.key] ? (
                      <ChevronUp className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                </CardHeader>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <CardContent className="pt-4 space-y-3">
                  {/* Existing items */}
                  {(sections[section.key] || []).map((item, index) => (
                    <div
                      key={item.id}
                      className="flex items-start gap-2 group"
                    >
                      <div className="flex items-center gap-1 pt-2.5 text-muted-foreground">
                        <GripVertical className="h-4 w-4 opacity-0 group-hover:opacity-50" />
                        <span className="text-xs font-medium w-5">{index + 1}.</span>
                      </div>
                      <Input
                        value={item.text}
                        onChange={(e) => updateItem(section.key, item.id, e.target.value)}
                        className="flex-1"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 opacity-0 group-hover:opacity-100 transition-opacity text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => removeItem(section.key, item.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}

                  {/* Add new item */}
                  <div className="flex items-center gap-2 pt-2">
                    <Input
                      value={newItems[section.key] || ""}
                      onChange={(e) => setNewItems(prev => ({ ...prev, [section.key]: e.target.value }))}
                      placeholder={section.placeholder}
                      className="flex-1"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addItem(section.key);
                        }
                      }}
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 shrink-0"
                      onClick={() => addItem(section.key)}
                      disabled={!newItems[section.key]?.trim()}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        ))}
      </div>

      {/* Unsaved changes indicator */}
      {hasChanges && (
        <div className="fixed bottom-4 right-4 bg-primary text-primary-foreground px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 animate-in slide-in-from-bottom-5 z-50">
          <span className="text-sm font-medium">Alterações não salvas</span>
        </div>
      )}
    </div>
  );
}
