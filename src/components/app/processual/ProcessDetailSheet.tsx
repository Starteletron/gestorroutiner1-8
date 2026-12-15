import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Building2,
  Calendar,
  CheckCircle,
  Clock,
  FileText,
  History,
  ListChecks,
  Plus,
  Trash2,
  UserPlus,
  Loader2,
  MapPin,
  Mail,
  Phone,
  User,
  Shield,
  Award,
  CreditCard,
  GripVertical,
  Copy,
  ExternalLink,
  Link as LinkIcon,
  MessageSquarePlus,
  StickyNote,
  Edit,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  FolderOpen,
} from "lucide-react";

// Helper component for copy button
function CopyButton({ value, label }: { value: string; label?: string }) {
  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    toast.success(label ? `${label} copiado!` : "Copiado!");
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-6 w-6 p-0"
      onClick={handleCopy}
      title="Copiar"
    >
      <Copy className="h-3 w-3" />
    </Button>
  );
}
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { PROCESS_TYPES, PROCESS_STATUS, PROCESS_PRIORITY } from "@/lib/process-constants";

// Sortable Step Item Component
interface SortableStepProps {
  step: any;
  onToggle: (stepId: string, concluido: boolean) => void;
  onDelete: (stepId: string) => void;
}

function SortableStepItem({ step, onToggle, onDelete }: SortableStepProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: step.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-start gap-2 p-3 rounded-lg border ${
        step.concluido ? "bg-muted/50" : ""
      } ${isDragging ? "shadow-lg ring-2 ring-primary" : ""}`}
    >
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground hover:text-foreground touch-none"
        aria-label="Arrastar para reordenar"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Checkbox
        checked={step.concluido}
        onCheckedChange={(checked) => onToggle(step.id, !!checked)}
      />
      <div className="flex-1 min-w-0">
        <p className={`font-medium ${step.concluido ? "line-through text-muted-foreground" : ""}`}>
          {step.titulo}
        </p>
        {step.concluido && step.concluido_em && (
          <p className="text-xs text-muted-foreground">
            Concluído em {format(new Date(step.concluido_em), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
        onClick={() => onDelete(step.id)}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

interface ProcessDetailSheetProps {
  processId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProcessDetailSheet({ processId, open, onOpenChange }: ProcessDetailSheetProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("etapas");
  const [newStepTitle, setNewStepTitle] = useState("");
  const [newDocName, setNewDocName] = useState("");
  const [showConvertDialog, setShowConvertDialog] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState("");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState("");
  const [editNoteContent, setEditNoteContent] = useState("");
  
  // Visibility toggles for sections
  const [showDocProtocolos, setShowDocProtocolos] = useState(true);
  const [showSocios, setShowSocios] = useState(true);
  const [showCompanyInfo, setShowCompanyInfo] = useState(true);

  // Fetch process details
  const { data: process, isLoading } = useQuery({
    queryKey: ["process-detail", processId],
    queryFn: async () => {
      if (!processId) return null;
      const { data, error } = await supabase
        .from("company_processes")
        .select(`
          *,
          companies!company_processes_company_id_fkey(
            id, razao_social, nome_fantasia, cnpj, inscricao_estadual, inscricao_municipal,
            cnae_principal, created_at, diretorio_processual,
            endereco_rua, endereco_numero, endereco_complemento, endereco_bairro, 
            endereco_cidade, endereco_uf, endereco_cep
          ),
          process_steps(*),
          process_documents(*),
          process_history(*),
          process_notes(*)
        `)
        .eq("id", processId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!processId && open,
  });

  // Fetch company members (sócios) when there's a linked company
  const { data: companyMembers } = useQuery({
    queryKey: ["process-company-members", process?.company_id],
    queryFn: async () => {
      if (!process?.company_id) return [];
      const { data, error } = await supabase
        .from("company_members")
        .select("*")
        .eq("company_id", process.company_id)
        .eq("status", "ativo")
        .order("funcao", { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!process?.company_id,
  });

  // Fetch whether GOV.BR password exists (encrypted storage check)
  const { data: hasGovPassword } = useQuery({
    queryKey: ["has-gov-password", processId],
    queryFn: async () => {
      if (!processId) return false;
      const { data, error } = await supabase.rpc('has_gov_password', {
        process_id: processId
      });
      if (error) return false;
      return data as boolean;
    },
    enabled: !!processId && open,
  });

  // Update process status
  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      const updates: any = { status };
      if (status === "concluido") {
        updates.data_conclusao = new Date().toISOString().split("T")[0];
      }
      const { error } = await supabase
        .from("company_processes")
        .update(updates)
        .eq("id", processId);
      if (error) throw error;

      // Add history
      await supabase.from("process_history").insert({
        process_id: processId,
        tipo: "status",
        descricao: `Status alterado para: ${PROCESS_STATUS.find((s) => s.value === status)?.label}`,
        created_by: user?.id,
      });
    },
    onSuccess: (_, status) => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
      toast.success("Status atualizado!");
      
      // Se for abertura e concluído, perguntar se quer converter
      if (status === "concluido" && process?.tipo === "abertura" && !process?.convertido_cliente) {
        setShowConvertDialog(true);
      }
    },
  });

  // Convert to client (create company from process data)
  const convertToClient = async () => {
    if (!process) return;
    
    setIsConverting(true);
    try {
      // Create the company using socio data
      const { data: newCompany, error: companyError } = await supabase
        .from("companies")
        .insert({
          razao_social: process.nova_nome_fantasia || process.socio_nome_completo || process.titulo,
          cnpj: process.nova_cnpj || "",
          nome_fantasia: process.nova_nome_fantasia || null,
          email: process.socio_email || null,
          telefone: process.socio_telefone || null,
          endereco_cep: process.nova_endereco_cep || null,
          endereco_rua: process.nova_endereco_rua || null,
          endereco_numero: process.nova_endereco_numero || null,
          endereco_bairro: process.nova_endereco_bairro || null,
          endereco_cidade: process.nova_endereco_cidade || null,
          endereco_uf: process.nova_endereco_uf || null,
          cnaes: process.cnaes_pretendidos || null,
          certificado_digital_tipo: process.certificado_tipo || null,
          certificado_digital_vencimento: process.certificado_validade || null,
          status: "ativo",
        })
        .select()
        .single();

      if (companyError) throw companyError;

      // Create the socio as company member
      if (process.socio_nome_completo) {
        await supabase.from("company_members").insert({
          company_id: newCompany.id,
          nome: process.socio_nome_completo,
          cpf: process.socio_cpf || null,
          email: process.socio_email || "",
          telefone: process.socio_telefone || null,
          funcao: "socio",
          status: "ativo",
          certificado_digital_tipo: process.certificado_tipo || null,
          certificado_digital_vencimento: process.certificado_validade || null,
        });
      }

      if (companyError) throw companyError;

      // Update process to link to new company
      const { error: updateError } = await supabase
        .from("company_processes")
        .update({
          convertido_cliente: true,
          empresa_criada_id: newCompany.id,
          company_id: newCompany.id,
        })
        .eq("id", processId);

      if (updateError) throw updateError;

      // Add history entry
      await supabase.from("process_history").insert({
        process_id: processId,
        tipo: "conversao",
        descricao: `Empresa criada como cliente: ${newCompany.razao_social}`,
        created_by: user?.id,
      });

      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
      queryClient.invalidateQueries({ queryKey: ["companies"] });

      toast.success("Empresa cadastrada com sucesso!");
      setShowConvertDialog(false);
      
      // Navigate to new company
      navigate(`/app/empresas/${newCompany.id}`);
    } catch (error: any) {
      toast.error(error.message || "Erro ao criar empresa");
    } finally {
      setIsConverting(false);
    }
  };

  // Toggle step completion
  const toggleStep = useMutation({
    mutationFn: async ({ stepId, concluido }: { stepId: string; concluido: boolean }) => {
      const { error } = await supabase
        .from("process_steps")
        .update({
          concluido,
          concluido_em: concluido ? new Date().toISOString() : null,
          concluido_por: concluido ? user?.id : null,
        })
        .eq("id", stepId);
      if (error) throw error;

      // Update current step
      if (concluido && process?.process_steps) {
        const sortedSteps = [...process.process_steps].sort((a, b) => a.ordem - b.ordem);
        const nextPendingStep = sortedSteps.find((s) => s.id !== stepId && !s.concluido);
        if (nextPendingStep) {
          await supabase
            .from("company_processes")
            .update({ etapa_atual: nextPendingStep.titulo })
            .eq("id", processId);
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      queryClient.invalidateQueries({ queryKey: ["company-processes"] });
    },
  });

  // Add new step
  const addStep = useMutation({
    mutationFn: async (titulo: string) => {
      const maxOrdem = Math.max(...(process?.process_steps?.map((s: any) => s.ordem) || [0]));
      const { error } = await supabase.from("process_steps").insert({
        process_id: processId,
        titulo,
        ordem: maxOrdem + 1,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      setNewStepTitle("");
      toast.success("Etapa adicionada!");
    },
  });

  // Delete step
  const deleteStep = useMutation({
    mutationFn: async (stepId: string) => {
      const { error } = await supabase.from("process_steps").delete().eq("id", stepId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
    },
  });

  // Reorder steps
  const reorderSteps = useMutation({
    mutationFn: async (reorderedSteps: { id: string; ordem: number }[]) => {
      // Update all steps with their new order
      const updates = reorderedSteps.map((step) =>
        supabase.from("process_steps").update({ ordem: step.ordem }).eq("id", step.id)
      );
      const results = await Promise.all(updates);
      const errors = results.filter((r) => r.error);
      if (errors.length > 0) throw errors[0].error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      toast.success("Ordem das etapas atualizada!");
    },
    onError: () => {
      toast.error("Erro ao reordenar etapas");
    },
  });

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = sortedSteps.findIndex((step) => step.id === active.id);
      const newIndex = sortedSteps.findIndex((step) => step.id === over.id);

      const newOrder = arrayMove(sortedSteps, oldIndex, newIndex);
      const reorderedWithNewOrdem = newOrder.map((step, index) => ({
        id: step.id,
        ordem: index + 1,
      }));

      reorderSteps.mutate(reorderedWithNewOrdem);
    }
  };

  // Update document status
  const updateDocStatus = useMutation({
    mutationFn: async ({ docId, status }: { docId: string; status: string }) => {
      const { error } = await supabase
        .from("process_documents")
        .update({ status })
        .eq("id", docId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
    },
  });

  // Add new document
  const addDocument = useMutation({
    mutationFn: async (nome: string) => {
      const { error } = await supabase.from("process_documents").insert({
        process_id: processId,
        nome,
        obrigatorio: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      setNewDocName("");
      toast.success("Documento adicionado à lista!");
    },
  });

  // Add new note
  const addNote = useMutation({
    mutationFn: async ({ titulo, conteudo }: { titulo: string; conteudo: string }) => {
      const { error } = await supabase.from("process_notes").insert({
        process_id: processId,
        titulo,
        conteudo,
        created_by: user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      setNewNoteTitle("");
      setNewNoteContent("");
      toast.success("Informação adicionada!");
    },
  });

  // Update note
  const updateNote = useMutation({
    mutationFn: async ({ noteId, titulo, conteudo }: { noteId: string; titulo: string; conteudo: string }) => {
      const { error } = await supabase
        .from("process_notes")
        .update({ titulo, conteudo })
        .eq("id", noteId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      setEditingNote(null);
      toast.success("Informação atualizada!");
    },
  });

  // Delete note
  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { error } = await supabase.from("process_notes").delete().eq("id", noteId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["process-detail", processId] });
      toast.success("Informação removida!");
    },
  });

  if (!process) return null;

  const tipoInfo = PROCESS_TYPES.find((t) => t.value === process.tipo);
  const statusInfo = PROCESS_STATUS.find((s) => s.value === process.status);
  const sortedSteps = [...(process.process_steps || [])].sort((a, b) => a.ordem - b.ordem);
  const sortedHistory = [...(process.process_history || [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const completedSteps = sortedSteps.filter((s) => s.concluido).length;
  const pendingDocs = (process.process_documents || []).filter((d: any) => d.status === "pendente").length;
  const isAbertura = process.tipo === "abertura";

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-xl overflow-hidden flex flex-col">
          <SheetHeader className="pb-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <Badge className={`${tipoInfo?.color} text-white`}>{tipoInfo?.label}</Badge>
                  <Badge variant={statusInfo?.value === "concluido" ? "default" : "outline"}>
                    {statusInfo?.label}
                  </Badge>
                  {isAbertura && process.convertido_cliente && (
                    <Badge variant="default" className="bg-green-600">
                      <UserPlus className="h-3 w-3 mr-1" />
                      Cliente
                    </Badge>
                  )}
                </div>
                <SheetTitle className="text-left">{process.titulo}</SheetTitle>
              </div>
            </div>

            {/* Company Info or New Company Info */}
            {process.companies ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Building2 className="h-4 w-4" />
                  <span>{process.companies?.razao_social}</span>
                  <span className="text-xs">({process.companies?.cnpj})</span>
                  {process.companies?.cnpj && <CopyButton value={process.companies.cnpj} label="CNPJ" />}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 ml-auto"
                    onClick={() => setShowCompanyInfo(!showCompanyInfo)}
                    title={showCompanyInfo ? "Ocultar informações" : "Mostrar informações"}
                  >
                    {showCompanyInfo ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </Button>
                </div>
                
                {/* CNAE, IE/IM, Data Abertura e Endereço da Empresa */}
                {showCompanyInfo && (
                  <div className="text-xs text-muted-foreground space-y-1 ml-6">
                    {process.companies?.created_at && (
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        <span className="font-medium">Abertura:</span> {format(new Date(process.companies.created_at), "dd/MM/yyyy", { locale: ptBR })}
                      </div>
                    )}
                    {process.companies?.cnae_principal && (
                      <div className="flex items-center gap-1">
                        <span className="font-medium">CNAE:</span> {process.companies.cnae_principal}
                        <CopyButton value={process.companies.cnae_principal} label="CNAE" />
                      </div>
                    )}
                    {(process.companies?.inscricao_estadual || process.companies?.inscricao_municipal) && (
                      <div className="flex flex-wrap gap-3">
                        {process.companies?.inscricao_estadual && (
                          <span className="flex items-center gap-1">
                            IE: {process.companies.inscricao_estadual}
                            <CopyButton value={process.companies.inscricao_estadual} label="IE" />
                          </span>
                        )}
                        {process.companies?.inscricao_municipal && (
                          <span className="flex items-center gap-1">
                            IM: {process.companies.inscricao_municipal}
                            <CopyButton value={process.companies.inscricao_municipal} label="IM" />
                          </span>
                        )}
                      </div>
                    )}
                    {process.companies?.endereco_rua && (
                      <p className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {[
                          process.companies.endereco_rua,
                          process.companies.endereco_numero,
                          process.companies.endereco_complemento,
                          process.companies.endereco_bairro,
                          process.companies.endereco_cidade && process.companies.endereco_uf 
                            ? `${process.companies.endereco_cidade}/${process.companies.endereco_uf}` 
                            : process.companies.endereco_cidade,
                          process.companies.endereco_cep && `CEP: ${process.companies.endereco_cep}`
                        ].filter(Boolean).join(", ")}
                      </p>
                    )}
                    {process.companies?.diretorio_processual && (
                      <div className="flex items-center gap-1 pt-1">
                        <FolderOpen className="h-3 w-3" />
                        <span className="font-medium">Pasta Processual:</span>
                        <span className="truncate max-w-[200px]" title={process.companies.diretorio_processual}>
                          {process.companies.diretorio_processual}
                        </span>
                        <CopyButton value={process.companies.diretorio_processual} label="Diretório Processual" />
                      </div>
                    )}
                  </div>
                )}
                
                {/* Dados dos Sócios da Empresa Vinculada */}
                {companyMembers && companyMembers.length > 0 && (
                  <Card className="mt-2 bg-muted/30">
                    <CardContent className="p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm font-medium">
                          <User className="h-4 w-4" />
                          Sócios ({companyMembers.length})
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0"
                          onClick={() => setShowSocios(!showSocios)}
                          title={showSocios ? "Ocultar sócios" : "Mostrar sócios"}
                        >
                          {showSocios ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                      </div>
                      {showSocios && (
                        <div className="space-y-3">
                          {companyMembers.map((member: any) => (
                            <div key={member.id} className="text-sm border-l-2 border-primary/30 pl-3">
                              <div className="flex items-center gap-2">
                                <p className="font-medium">{member.nome}</p>
                                {member.funcao === "socio" && (
                                  <Badge variant="outline" className="text-xs">Sócio</Badge>
                                )}
                                {member.funcao === "socio_administrador" && (
                                  <Badge variant="default" className="text-xs">Administrador</Badge>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mt-1">
                                {member.cpf && (
                                  <span className="flex items-center gap-1">
                                    <CreditCard className="h-3 w-3" />
                                    {member.cpf}
                                    <CopyButton value={member.cpf} label="CPF" />
                                  </span>
                                )}
                                {member.email && (
                                  <span className="flex items-center gap-1">
                                    <Mail className="h-3 w-3" />
                                    {member.email}
                                  </span>
                                )}
                                {member.telefone && (
                                  <span className="flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {member.telefone}
                                  </span>
                                )}
                              </div>
                              {/* Endereço do Sócio */}
                              {(member.endereco_rua || member.endereco_cidade) && (
                                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {[
                                    member.endereco_rua,
                                    member.endereco_numero,
                                    member.endereco_bairro,
                                    member.endereco_cidade && member.endereco_uf 
                                      ? `${member.endereco_cidade}/${member.endereco_uf}` 
                                      : member.endereco_cidade,
                                    member.endereco_cep && `CEP: ${member.endereco_cep}`
                                  ].filter(Boolean).join(", ")}
                                </p>
                              )}
                              {member.certificado_digital_tipo && (
                                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                                  <Award className="h-3 w-3" />
                                  {member.certificado_digital_tipo}
                                  {member.certificado_digital_vencimento && (
                                    <span> (Val: {format(new Date(member.certificado_digital_vencimento), "dd/MM/yyyy")})</span>
                                  )}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            ) : isAbertura && process.socio_nome_completo && (
              <Card className="mt-2 bg-muted/30">
                <CardContent className="p-3 space-y-3">
                  {/* Dados do Sócio */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        <User className="h-4 w-4" />
                        Dados do Sócio
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 w-6 p-0"
                        onClick={() => setShowSocios(!showSocios)}
                        title={showSocios ? "Ocultar dados do sócio" : "Mostrar dados do sócio"}
                      >
                        {showSocios ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </Button>
                    </div>
                    {showSocios && (
                      <div className="text-sm space-y-1">
                        <p className="font-medium">{process.socio_nome_completo}</p>
                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                          {process.socio_cpf && (
                            <span className="flex items-center gap-1">
                              <CreditCard className="h-3 w-3" />
                              CPF: {process.socio_cpf}
                            </span>
                          )}
                          {process.socio_rg && (
                            <span>RG/CNH: {process.socio_rg}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                          {process.socio_email && (
                            <span className="flex items-center gap-1">
                              <Mail className="h-3 w-3" />
                              {process.socio_email}
                            </span>
                          )}
                          {process.socio_telefone && (
                            <span className="flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {process.socio_telefone}
                            </span>
                          )}
                        </div>
                        {hasGovPassword && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Shield className="h-3 w-3" />
                            Senha GOV.BR cadastrada
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {showSocios && (
                    <>
                      <Separator />

                      {/* Dados da Empresa */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            <Building2 className="h-4 w-4" />
                            Dados da Empresa
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0"
                            onClick={() => setShowCompanyInfo(!showCompanyInfo)}
                            title={showCompanyInfo ? "Ocultar dados da empresa" : "Mostrar dados da empresa"}
                          >
                            {showCompanyInfo ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </Button>
                        </div>
                        {showCompanyInfo && (
                          <div className="text-sm space-y-1">
                            {process.nova_nome_fantasia && (
                              <p>Nome Fantasia: <span className="font-medium">{process.nova_nome_fantasia}</span></p>
                            )}
                            {process.cnaes_pretendidos && (
                              <p className="text-xs text-muted-foreground">CNAEs: {process.cnaes_pretendidos}</p>
                            )}
                            {process.nova_endereco_cidade && (
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {process.nova_endereco_rua}, {process.nova_endereco_numero} - {process.nova_endereco_bairro}, {process.nova_endereco_cidade}/{process.nova_endereco_uf}
                              </p>
                            )}
                            {process.inscricao_imobiliaria && (
                              <p className="text-xs text-muted-foreground">IPTU: {process.inscricao_imobiliaria}</p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Certificado Digital */}
                      {process.possui_certificado_digital && (
                        <>
                          <Separator />
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm font-medium">
                              <Award className="h-4 w-4" />
                              Certificado Digital
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {process.certificado_tipo && <span>{process.certificado_tipo}</span>}
                              {process.certificado_titular && <span> - {process.certificado_titular}</span>}
                              {process.certificado_validade && <span> (Validade: {format(new Date(process.certificado_validade), "dd/MM/yyyy")})</span>}
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Quick Stats */}
            <div className="flex items-center gap-4 text-sm pt-2">
              <div className="flex items-center gap-1">
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span>{completedSteps}/{sortedSteps.length} etapas</span>
              </div>
              <div className="flex items-center gap-1">
                <FileText className="h-4 w-4 text-orange-500" />
                <span>{pendingDocs} docs pendentes</span>
              </div>
              {process.data_previsao && (
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  <span>{format(new Date(process.data_previsao), "dd/MM/yyyy")}</span>
                </div>
              )}
            </div>

            {/* Documentos e Protocolos */}
            {(process.protocolo_viabilidade || process.protocolo_dbe || process.numero_nire || process.mapa_url || process.dbe_url) && (
              <Card className="mt-3 bg-muted/30">
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <LinkIcon className="h-4 w-4" />
                      Documentos e Protocolos
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => setShowDocProtocolos(!showDocProtocolos)}
                      title={showDocProtocolos ? "Ocultar documentos e protocolos" : "Mostrar documentos e protocolos"}
                    >
                      {showDocProtocolos ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                  </div>
                  {showDocProtocolos && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {process.protocolo_viabilidade && (
                        <div className="flex items-center gap-1 bg-background/50 rounded px-2 py-1">
                          <span className="text-muted-foreground">Viabilidade:</span>
                          <span className="font-medium truncate flex-1">{process.protocolo_viabilidade}</span>
                          <CopyButton value={process.protocolo_viabilidade} label="Protocolo de Viabilidade" />
                        </div>
                      )}
                      {process.protocolo_dbe && (
                        <div className="flex items-center gap-1 bg-background/50 rounded px-2 py-1">
                          <span className="text-muted-foreground">DBE:</span>
                          <span className="font-medium truncate flex-1">{process.protocolo_dbe}</span>
                          <CopyButton value={process.protocolo_dbe} label="Protocolo DBE" />
                        </div>
                      )}
                      {process.numero_nire && (
                        <div className="flex items-center gap-1 bg-background/50 rounded px-2 py-1">
                          <span className="text-muted-foreground">NIRE:</span>
                          <span className="font-medium truncate flex-1">{process.numero_nire}</span>
                          <CopyButton value={process.numero_nire} label="NIRE" />
                        </div>
                      )}
                    </div>
                  )}
                  {showDocProtocolos && (process.mapa_url || process.dbe_url) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {process.mapa_url && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => window.open(process.mapa_url, "_blank")}
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          Abrir MAP
                        </Button>
                      )}
                      {process.dbe_url && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => window.open(process.dbe_url, "_blank")}
                        >
                          <ExternalLink className="h-3 w-3 mr-1" />
                          Abrir DBE
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Convert to Client Button (for completed abertura) */}
            {isAbertura && process.status === "concluido" && !process.convertido_cliente && (
              <Button 
                className="w-full mt-3 btn-gold" 
                onClick={() => setShowConvertDialog(true)}
              >
                <UserPlus className="h-4 w-4 mr-2" />
                Converter em Cliente
              </Button>
            )}

            {/* Status Selector */}
            <div className="pt-3">
              <Select value={process.status} onValueChange={(v) => updateStatus.mutate(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROCESS_STATUS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </SheetHeader>

          <Separator />

          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
            <TabsList className="grid grid-cols-4">
              <TabsTrigger value="etapas" className="flex items-center gap-1">
                <ListChecks className="h-4 w-4" />
                Etapas
              </TabsTrigger>
              <TabsTrigger value="documentos" className="flex items-center gap-1">
                <FileText className="h-4 w-4" />
                Docs
              </TabsTrigger>
              <TabsTrigger value="info" className="flex items-center gap-1">
                <StickyNote className="h-4 w-4" />
                Info
              </TabsTrigger>
              <TabsTrigger value="historico" className="flex items-center gap-1">
                <History className="h-4 w-4" />
                Histórico
              </TabsTrigger>
            </TabsList>

            <ScrollArea className="flex-1 pt-4">
              {/* Etapas Tab */}
              <TabsContent value="etapas" className="mt-0 space-y-3">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={sortedSteps.map((s) => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2">
                      {sortedSteps.map((step) => (
                        <SortableStepItem
                          key={step.id}
                          step={step}
                          onToggle={(stepId, concluido) =>
                            toggleStep.mutate({ stepId, concluido })
                          }
                          onDelete={(stepId) => deleteStep.mutate(stepId)}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>

                {sortedSteps.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nenhuma etapa cadastrada
                  </p>
                )}

                {/* Add new step */}
                <div className="flex items-center gap-2 pt-2">
                  <Input
                    placeholder="Nova etapa..."
                    value={newStepTitle}
                    onChange={(e) => setNewStepTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newStepTitle.trim()) {
                        addStep.mutate(newStepTitle.trim());
                      }
                    }}
                  />
                  <Button
                    size="sm"
                    onClick={() => newStepTitle.trim() && addStep.mutate(newStepTitle.trim())}
                    disabled={!newStepTitle.trim()}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </TabsContent>

              {/* Documentos Tab */}
              <TabsContent value="documentos" className="mt-0 space-y-3">
                {(process.process_documents || []).map((doc: any) => (
                  <div key={doc.id} className="flex items-center gap-3 p-3 rounded-lg border">
                    <FileText className={`h-5 w-5 ${doc.status === "pendente" ? "text-orange-500" : "text-green-500"}`} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">{doc.nome}</p>
                      {doc.obrigatorio && <Badge variant="outline" className="text-xs">Obrigatório</Badge>}
                    </div>
                    <Select
                      value={doc.status}
                      onValueChange={(v) => updateDocStatus.mutate({ docId: doc.id, status: v })}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pendente">Pendente</SelectItem>
                        <SelectItem value="recebido">Recebido</SelectItem>
                        <SelectItem value="aprovado">Aprovado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ))}

                {/* Add new document */}
                <div className="flex items-center gap-2 pt-2">
                  <Input
                    placeholder="Novo documento..."
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newDocName.trim()) {
                        addDocument.mutate(newDocName.trim());
                      }
                    }}
                  />
                  <Button
                    size="sm"
                    onClick={() => newDocName.trim() && addDocument.mutate(newDocName.trim())}
                    disabled={!newDocName.trim()}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </TabsContent>

              {/* Info/Notes Tab */}
              <TabsContent value="info" className="mt-0 space-y-3">
                {(process.process_notes || []).map((note: any) => (
                  <div key={note.id} className="p-3 rounded-lg border space-y-2">
                    {editingNote === note.id ? (
                      <div className="space-y-2">
                        <Input
                          value={editNoteTitle}
                          onChange={(e) => setEditNoteTitle(e.target.value)}
                          placeholder="Título"
                        />
                        <Textarea
                          value={editNoteContent}
                          onChange={(e) => setEditNoteContent(e.target.value)}
                          placeholder="Conteúdo"
                          rows={3}
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() =>
                              updateNote.mutate({
                                noteId: note.id,
                                titulo: editNoteTitle.trim(),
                                conteudo: editNoteContent.trim(),
                              })
                            }
                            disabled={!editNoteTitle.trim()}
                          >
                            Salvar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingNote(null)}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="font-medium">{note.titulo}</p>
                            {note.conteudo && (
                              <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                                {note.conteudo}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              onClick={() => {
                                setEditingNote(note.id);
                                setEditNoteTitle(note.titulo);
                                setEditNoteContent(note.conteudo || "");
                              }}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              onClick={() => deleteNote.mutate(note.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(note.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                        </p>
                      </>
                    )}
                  </div>
                ))}

                {(process.process_notes || []).length === 0 && (
                  <p className="text-center text-muted-foreground py-4">
                    Nenhuma informação adicional
                  </p>
                )}

                {/* Add new note */}
                <Card className="border-dashed">
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                      <MessageSquarePlus className="h-4 w-4" />
                      Adicionar Informação
                    </div>
                    <Input
                      placeholder="Título (ex: Protocolo REDESIM, Observação...)"
                      value={newNoteTitle}
                      onChange={(e) => setNewNoteTitle(e.target.value)}
                    />
                    <Textarea
                      placeholder="Conteúdo / Descrição (opcional)"
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      rows={2}
                    />
                    <Button
                      size="sm"
                      onClick={() =>
                        newNoteTitle.trim() &&
                        addNote.mutate({
                          titulo: newNoteTitle.trim(),
                          conteudo: newNoteContent.trim(),
                        })
                      }
                      disabled={!newNoteTitle.trim()}
                      className="w-full"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Adicionar
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Histórico Tab */}
              <TabsContent value="historico" className="mt-0 space-y-3">
                {sortedHistory.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">Nenhum histórico registrado</p>
                ) : (
                  sortedHistory.map((entry: any) => (
                    <div key={entry.id} className="flex items-start gap-3 p-3 rounded-lg border">
                      <Clock className="h-4 w-4 text-muted-foreground mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm">{entry.descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(entry.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </SheetContent>
      </Sheet>

      {/* Convert to Client Dialog */}
      <AlertDialog open={showConvertDialog} onOpenChange={setShowConvertDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              Converter em Cliente?
            </AlertDialogTitle>
            <AlertDialogDescription>
              A empresa "{process?.nova_razao_social || process?.titulo}" será cadastrada como cliente 
              usando os dados do processo de abertura.
              {process?.nova_cnpj && (
                <span className="block mt-2 font-mono text-sm">CNPJ: {process.nova_cnpj}</span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isConverting}>Não, apenas finalizou</AlertDialogCancel>
            <AlertDialogAction 
              onClick={convertToClient} 
              disabled={isConverting}
              className="btn-gold"
            >
              {isConverting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Sim, cadastrar como cliente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
