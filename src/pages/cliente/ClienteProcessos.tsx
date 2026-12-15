import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Building2,
  CalendarDays,
  ClipboardList,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";

const PROCESS_TYPE_LABELS: Record<string, string> = {
  abertura: "Abertura de Empresa",
  alteracao: "Alteração Contratual",
  baixa: "Baixa/Encerramento",
  regularizacao: "Regularização",
  certidao: "Certidão",
  certificado_digital: "Certificado Digital",
  outros: "Outros",
};

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  novo: { label: "Novo", color: "bg-blue-500", icon: Clock },
  em_andamento: { label: "Em Andamento", color: "bg-yellow-500", icon: Clock },
  aguardando_cliente: { label: "Aguardando", color: "bg-orange-500", icon: AlertCircle },
  aguardando_orgao: { label: "Órgão", color: "bg-purple-500", icon: Clock },
  concluido: { label: "Concluído", color: "bg-green-500", icon: CheckCircle2 },
  cancelado: { label: "Cancelado", color: "bg-red-500", icon: AlertCircle },
};

const ClienteProcessos = () => {
  const { selectedCompany } = useClient();
  const [selectedProcess, setSelectedProcess] = useState<string | null>(null);
  const isMobile = useIsMobile();

  // Buscar processos da empresa
  const { data: processes, isLoading: loadingProcesses } = useQuery({
    queryKey: ["client-processes", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id) return [];
      
      const { data, error } = await supabase
        .from("company_processes")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .neq("status", "cancelado")
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedCompany?.id,
  });

  // Buscar etapas do processo selecionado
  const { data: processSteps, isLoading: loadingSteps } = useQuery({
    queryKey: ["client-process-steps", selectedProcess],
    queryFn: async () => {
      if (!selectedProcess) return [];
      
      const { data, error } = await supabase
        .from("process_steps")
        .select("*")
        .eq("process_id", selectedProcess)
        .order("ordem", { ascending: true });

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedProcess,
  });

  // Calcular progresso do processo
  const calculateProgress = (processId: string) => {
    const process = processes?.find(p => p.id === processId);
    if (!process) return 0;
    
    if (process.status === "concluido") return 100;
    if (process.status === "novo") return 5;
    
    if (selectedProcess === processId && processSteps) {
      const completed = processSteps.filter(s => s.status === "concluido").length;
      return processSteps.length > 0 ? Math.round((completed / processSteps.length) * 100) : 25;
    }
    
    switch (process.status) {
      case "em_andamento": return 50;
      case "aguardando_cliente": return 40;
      case "aguardando_orgao": return 60;
      default: return 25;
    }
  };

  const selectedProcessData = processes?.find(p => p.id === selectedProcess);

  // Componente de detalhes do processo (reutilizado em desktop e mobile)
  const ProcessDetails = () => {
    if (loadingSteps) {
      return (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* Informações do processo */}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-base sm:text-lg">
              {selectedProcessData?.titulo}
            </h3>
            {selectedProcessData && (
              <Badge
                variant="secondary"
                className={cn(
                  "text-white shrink-0 text-xs",
                  STATUS_CONFIG[selectedProcessData.status]?.color
                )}
              >
                {STATUS_CONFIG[selectedProcessData.status]?.label}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {PROCESS_TYPE_LABELS[selectedProcessData?.tipo || ""] || selectedProcessData?.tipo}
            {selectedProcessData?.subtype && ` - ${selectedProcessData.subtype}`}
          </p>
          {selectedProcessData?.descricao && (
            <p className="text-sm mt-2">{selectedProcessData.descricao}</p>
          )}
        </div>

        <Separator />

        {/* Datas */}
        <div className="grid grid-cols-2 gap-3 text-sm">
          {selectedProcessData?.data_inicio && (
            <div className="p-2 bg-muted/50 rounded-lg">
              <span className="text-xs text-muted-foreground">Início</span>
              <p className="font-medium text-sm">
                {format(new Date(selectedProcessData.data_inicio), "dd/MM/yyyy", { locale: ptBR })}
              </p>
            </div>
          )}
          {selectedProcessData?.data_previsao && (
            <div className="p-2 bg-muted/50 rounded-lg">
              <span className="text-xs text-muted-foreground">Previsão</span>
              <p className="font-medium text-sm">
                {format(new Date(selectedProcessData.data_previsao), "dd/MM/yyyy", { locale: ptBR })}
              </p>
            </div>
          )}
        </div>

        <Separator />

        {/* Checklist de Etapas */}
        <div>
          <h4 className="font-medium mb-3 flex items-center gap-2 text-sm">
            <ClipboardList className="h-4 w-4" />
            Checklist de Etapas
          </h4>
          
          {!processSteps || processSteps.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Nenhuma etapa cadastrada
            </p>
          ) : (
            <div className="space-y-2">
              {processSteps.map((step) => {
                const isCompleted = step.concluido === true;
                const isCurrent = step.status === "em_andamento" && !isCompleted;
                
                return (
                  <div
                    key={step.id}
                    className={cn(
                      "flex items-start gap-2 sm:gap-3 p-2 sm:p-3 rounded-lg border transition-colors",
                      isCompleted && "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900",
                      isCurrent && "bg-primary/5 border-primary",
                      !isCompleted && !isCurrent && "bg-muted/30"
                    )}
                  >
                    <div className="pt-0.5 shrink-0">
                      <Checkbox
                        checked={isCompleted}
                        disabled
                        className={cn(
                          "h-4 w-4 sm:h-5 sm:w-5",
                          isCompleted && "data-[state=checked]:bg-green-500 data-[state=checked]:border-green-500"
                        )}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1">
                        <span className={cn(
                          "font-medium text-xs sm:text-sm break-words",
                          isCompleted && "text-green-700 dark:text-green-400 line-through",
                          isCurrent && "text-primary"
                        )}>
                          {step.titulo}
                        </span>
                        {isCurrent && (
                          <Badge variant="secondary" className="bg-primary text-primary-foreground text-[10px] sm:text-xs shrink-0 w-fit">
                            Em andamento
                          </Badge>
                        )}
                      </div>
                      
                      {step.observacao && (
                        <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 break-words">
                          {step.observacao}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {step.prazo && (
                          <span className="text-[10px] sm:text-xs text-muted-foreground flex items-center gap-1">
                            <CalendarDays className="h-3 w-3 shrink-0" />
                            {format(new Date(step.prazo), "dd/MM/yy", { locale: ptBR })}
                          </span>
                        )}
                        {isCompleted && step.concluido_em && (
                          <span className="text-[10px] sm:text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            {format(new Date(step.concluido_em), "dd/MM/yy", { locale: ptBR })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              
              {/* Resumo do progresso */}
              <div className="mt-3 p-2 sm:p-3 bg-muted/50 rounded-lg">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-muted-foreground">Progresso:</span>
                  <span className="font-medium">
                    {processSteps.filter(s => s.concluido === true).length}/{processSteps.length}
                  </span>
                </div>
                <Progress 
                  value={Math.round((processSteps.filter(s => s.concluido === true).length / processSteps.length) * 100)} 
                  className="h-2 mt-2" 
                />
              </div>
            </div>
          )}
        </div>

        {/* Observações */}
        {selectedProcessData?.observacoes && (
          <>
            <Separator />
            <div>
              <h4 className="font-medium mb-2 text-sm">Observações</h4>
              <p className="text-xs sm:text-sm text-muted-foreground whitespace-pre-wrap">
                {selectedProcessData.observacoes}
              </p>
            </div>
          </>
        )}
      </div>
    );
  };

  if (loadingProcesses) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!processes || processes.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl sm:text-2xl font-bold">Meus Processos</h1>
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <FileText className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground text-sm">Nenhum processo encontrado</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20 md:pb-4 overflow-x-hidden w-full max-w-full">
      <h1 className="text-xl sm:text-2xl font-bold px-1">Meus Processos</h1>

      <div className="grid lg:grid-cols-2 gap-4 w-full max-w-full">
        {/* Lista de Processos */}
        <Card className="overflow-hidden">
          <CardHeader className="pb-2 sm:pb-3 px-2 sm:px-6">
            <CardTitle className="text-sm sm:text-lg flex items-center gap-2">
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span className="truncate">Processos em Andamento</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-2 sm:px-6 py-2">
            <div className="space-y-2 sm:space-y-3 max-h-[60vh] lg:max-h-[500px] overflow-y-auto overflow-x-hidden">
              {processes.map((process) => {
                const statusConfig = STATUS_CONFIG[process.status] || STATUS_CONFIG.novo;
                const progress = calculateProgress(process.id);
                const isSelected = selectedProcess === process.id;
                
                return (
                  <div
                    key={process.id}
                    onClick={() => setSelectedProcess(process.id)}
                    className={cn(
                      "p-2.5 sm:p-4 rounded-lg border cursor-pointer transition-all active:scale-[0.98] w-full",
                      isSelected
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "hover:border-muted-foreground/50 hover:bg-muted/50"
                    )}
                  >
                    <div className="flex items-start justify-between gap-1.5 sm:gap-2 w-full min-w-0">
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <h3 className="font-medium text-xs sm:text-base truncate">{process.titulo}</h3>
                        <p className="text-[10px] sm:text-sm text-muted-foreground truncate">
                          {PROCESS_TYPE_LABELS[process.tipo] || process.tipo}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={cn("text-white shrink-0 text-[9px] sm:text-xs px-1 sm:px-2 py-0.5", statusConfig.color)}
                      >
                        {statusConfig.label}
                      </Badge>
                    </div>
                    
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-[10px] sm:text-xs text-muted-foreground">
                        <span>Progresso</span>
                        <span>{progress}%</span>
                      </div>
                      <Progress value={progress} className="h-1.5 sm:h-2" />
                    </div>

                    <div className="mt-1.5 sm:mt-2 flex items-center justify-between">
                      {process.data_previsao && (
                        <div className="flex items-center gap-1 text-[10px] sm:text-xs text-muted-foreground">
                          <CalendarDays className="h-3 w-3 shrink-0" />
                          <span>{format(new Date(process.data_previsao), "dd/MM/yy", { locale: ptBR })}</span>
                        </div>
                      )}
                      <div className="flex items-center text-[10px] sm:text-xs text-primary ml-auto">
                        <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Detalhes do Processo - Desktop */}
        <Card className="hidden lg:block">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Detalhes do Processo
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!selectedProcess ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Building2 className="h-12 w-12 mb-4 opacity-50" />
                <p className="text-sm">Selecione um processo para ver os detalhes</p>
              </div>
            ) : (
              <ScrollArea className="h-[500px] pr-3">
                <ProcessDetails />
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sheet para Mobile */}
      <Sheet open={!!selectedProcess && isMobile} onOpenChange={(open) => !open && setSelectedProcess(null)}>
        <SheetContent side="bottom" className="h-[85vh] rounded-t-2xl px-3 sm:px-6 overflow-hidden">
          <SheetHeader className="pb-2 px-0">
            <div className="flex items-center gap-2">
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-8 w-8 shrink-0"
                onClick={() => setSelectedProcess(null)}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <SheetTitle className="text-sm sm:text-base truncate">
                Detalhes do Processo
              </SheetTitle>
            </div>
          </SheetHeader>
          <ScrollArea className="h-[calc(85vh-80px)] pr-2 overflow-x-hidden">
            <div className="pb-4">
              <ProcessDetails />
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default ClienteProcessos;
