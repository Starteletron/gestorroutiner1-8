import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  Building2, 
  Calendar, 
  MoreVertical, 
  FileText, 
  CheckCircle, 
  Clock, 
  AlertTriangle,
  Pencil,
  ArrowRight,
  User,
  ListChecks,
  AlertCircle,
  Timer,
  Trash2,
  Eye,
  EyeOff
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { format, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { PROCESS_TYPES, PROCESS_STATUS, PROCESS_PRIORITY, ALTERACAO_SUBTYPES } from "@/lib/process-constants";

interface ProcessCardProps {
  process: any;
  onClick?: () => void;
  onEdit?: () => void;
}

export function ProcessCard({ process, onClick, onEdit }: ProcessCardProps) {
  const [isHidden, setIsHidden] = useState(false);
  const queryClient = useQueryClient();

  const tipoInfo = PROCESS_TYPES.find((t) => t.value === process.tipo);
  const statusInfo = PROCESS_STATUS.find((s) => s.value === process.status);
  const prioridadeInfo = PROCESS_PRIORITY.find((p) => p.value === process.prioridade);
  const subtypeInfo = ALTERACAO_SUBTYPES.find((s) => s.value === process.subtype);

  // Calculate deadline days
  const daysUntilDeadline = process.data_previsao
    ? differenceInDays(new Date(process.data_previsao), new Date())
    : null;

  // Calculate legal deadline days
  const daysUntilLegalDeadline = process.prazo_legal
    ? differenceInDays(new Date(process.prazo_legal), new Date())
    : null;

  // Calculate internal deadline days
  const daysUntilInternalDeadline = process.prazo_interno
    ? differenceInDays(new Date(process.prazo_interno), new Date())
    : null;

  // Determine if legal deadline is critical (past or within 3 days)
  const isLegalDeadlineCritical = daysUntilLegalDeadline !== null && daysUntilLegalDeadline <= 3;
  const isLegalDeadlinePast = daysUntilLegalDeadline !== null && daysUntilLegalDeadline < 0;

  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      const updates: any = { status };
      if (status === "concluido") {
        updates.data_conclusao = new Date().toISOString().split("T")[0];
      }
      const { error } = await supabase
        .from("company_processes")
        .update(updates)
        .eq("id", process.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
      toast.success("Status atualizado!");
    },
  });

  const deleteProcess = useMutation({
    mutationFn: async () => {
      // First delete related steps and documents
      await supabase.from("process_steps").delete().eq("process_id", process.id);
      await supabase.from("process_documents").delete().eq("process_id", process.id);
      
      const { error } = await supabase
        .from("company_processes")
        .delete()
        .eq("id", process.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
      toast.success("Processo excluído com sucesso!");
    },
    onError: (error: any) => {
      toast.error("Erro ao excluir processo: " + error.message);
    },
  });

  // Calculate progress
  const totalSteps = process.process_steps?.length || 0;
  const completedSteps = process.process_steps?.filter((s: any) => s.concluido).length || 0;
  const progress = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  // Calculate pending docs
  const totalDocs = process.process_documents?.length || 0;
  const pendingDocs = process.process_documents?.filter((d: any) => d.status === "pendente").length || 0;
  const completedDocs = totalDocs - pendingDocs;

  // Get priority color classes
  const getPriorityStyles = () => {
    switch (process.prioridade) {
      case "urgente":
        return "border-l-4 border-l-red-500";
      case "alta":
        return "border-l-4 border-l-orange-500";
      case "media":
        return "border-l-4 border-l-yellow-500";
      default:
        return "border-l-4 border-l-slate-300";
    }
  };

  // Get urgency indicator
  const getDeadlineUrgency = () => {
    if (isLegalDeadlinePast) return { icon: AlertCircle, color: "text-red-500", bg: "bg-red-50 dark:bg-red-950/30" };
    if (isLegalDeadlineCritical) return { icon: AlertTriangle, color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30" };
    return null;
  };

  const urgency = getDeadlineUrgency();

  return (
    <Card
      className={`cursor-pointer hover:shadow-lg transition-all duration-200 group ${getPriorityStyles()} ${
        isLegalDeadlinePast ? "ring-2 ring-red-500/50" : 
        isLegalDeadlineCritical ? "ring-1 ring-orange-500/30" : ""
      }`}
      onClick={onClick}
    >
      <CardContent className="p-0">
        {/* Header with type badge and menu */}
        <div className={`px-4 pt-3 pb-2 ${urgency?.bg || ""}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge className={`${tipoInfo?.color} text-white text-xs font-medium`}>
                  {tipoInfo?.label}
                </Badge>
                {subtypeInfo && (
                  <Badge variant="outline" className="text-xs">
                    {subtypeInfo.label}
                  </Badge>
                )}
                {prioridadeInfo?.value === "urgente" && (
                  <Badge variant="destructive" className="text-xs animate-pulse">
                    <AlertTriangle className="h-3 w-3 mr-1" />
                    URGENTE
                  </Badge>
                )}
                {prioridadeInfo?.value === "alta" && (
                  <Badge variant="outline" className="text-xs border-orange-500 text-orange-600">
                    Alta
                  </Badge>
                )}
              </div>
              <h4 className="font-semibold text-sm leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                {process.titulo}
              </h4>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="bg-background w-48">
                <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit?.(); }}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Editar Processo
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                  Mover para:
                </div>
                {PROCESS_STATUS.filter((s) => s.value !== process.status && s.value !== "cancelado").map((status) => (
                  <DropdownMenuItem
                    key={status.value}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateStatus.mutate(status.value);
                    }}
                    className="pl-4"
                  >
                    <div className={`w-2 h-2 rounded-full ${status.color} mr-2`} />
                    {status.label}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <DropdownMenuItem
                      onSelect={(e) => e.preventDefault()}
                      onClick={(e) => e.stopPropagation()}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Excluir Processo
                    </DropdownMenuItem>
                  </AlertDialogTrigger>
                  <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Excluir processo?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Esta ação não pode ser desfeita. O processo "{process.titulo}" e todos os seus documentos e etapas serão permanentemente excluídos.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => deleteProcess.mutate()}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Excluir
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Company info */}
        <div className="px-4 py-2 border-t bg-muted/30">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground flex-1 min-w-0">
              <Building2 className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="truncate font-medium">
                {isHidden ? "••••••••••••" : (process.companies?.razao_social || "Sem empresa vinculada")}
              </span>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 hover:bg-muted"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsHidden(!isHidden);
                  }}
                >
                  {isHidden ? (
                    <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">
                {isHidden ? "Mostrar informações" : "Ocultar informações"}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Progress section */}
        <div className="px-4 py-3 space-y-3">
          {/* Steps progress */}
          {totalSteps > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <ListChecks className="h-3.5 w-3.5" />
                  <span>Etapas</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-foreground">{completedSteps}</span>
                  <span className="text-muted-foreground">/</span>
                  <span className="text-muted-foreground">{totalSteps}</span>
                </div>
              </div>
              <Progress value={progress} className="h-1.5" />
            </div>
          )}

          {/* Documents count */}
          {totalDocs > 0 && (
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <FileText className="h-3.5 w-3.5" />
                <span>Documentos</span>
              </div>
              <div className="flex items-center gap-2">
                {pendingDocs > 0 && (
                  <span className="text-orange-600 font-medium">{pendingDocs} pendentes</span>
                )}
                {completedDocs > 0 && (
                  <span className="text-green-600">{completedDocs} ✓</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Deadlines section */}
        {(daysUntilLegalDeadline !== null || daysUntilInternalDeadline !== null) && (
          <div className="px-4 pb-3 space-y-2">
            {/* Legal deadline */}
            {daysUntilLegalDeadline !== null && (
              <div
                className={`flex items-center justify-between p-2 rounded-md text-xs ${
                  daysUntilLegalDeadline < 0
                    ? "bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-400"
                    : daysUntilLegalDeadline <= 3
                    ? "bg-orange-100 dark:bg-orange-950/50 text-orange-700 dark:text-orange-400"
                    : daysUntilLegalDeadline <= 7
                    ? "bg-yellow-100 dark:bg-yellow-950/50 text-yellow-700 dark:text-yellow-400"
                    : "bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {daysUntilLegalDeadline < 0 ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : daysUntilLegalDeadline <= 3 ? (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  ) : (
                    <Timer className="h-3.5 w-3.5" />
                  )}
                  <span className="font-medium">Prazo Legal</span>
                </div>
                <span className="font-bold">
                  {daysUntilLegalDeadline < 0
                    ? `${Math.abs(daysUntilLegalDeadline)}d ATRASADO`
                    : daysUntilLegalDeadline === 0
                    ? "VENCE HOJE!"
                    : `${daysUntilLegalDeadline}d`}
                </span>
              </div>
            )}

            {/* Internal deadline */}
            {daysUntilInternalDeadline !== null && (
              <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Prazo Interno</span>
                </div>
                <span className={daysUntilInternalDeadline < 0 ? "text-orange-600 font-medium" : ""}>
                  {daysUntilInternalDeadline < 0
                    ? `${Math.abs(daysUntilInternalDeadline)}d atrasado`
                    : daysUntilInternalDeadline === 0
                    ? "Hoje"
                    : `${daysUntilInternalDeadline}d`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Current step indicator */}
        {process.etapa_atual && (
          <div className="px-4 pb-3">
            <div className="flex items-center gap-2 text-xs p-2 bg-primary/5 rounded-md border border-primary/10">
              <ArrowRight className="h-3.5 w-3.5 text-primary flex-shrink-0" />
              <span className="text-muted-foreground">Etapa:</span>
              <span className="font-medium text-primary truncate">
                {isHidden ? "••••••••" : process.etapa_atual}
              </span>
            </div>
          </div>
        )}

        {/* Status footer */}
        <div className="px-4 py-2 border-t bg-muted/20 flex items-center justify-between">
          <Badge variant="outline" className="text-xs">
            <div className={`w-1.5 h-1.5 rounded-full ${statusInfo?.color} mr-1.5`} />
            {statusInfo?.label}
          </Badge>
          {process.created_at && (
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(process.created_at), "dd/MM/yy", { locale: ptBR })}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
