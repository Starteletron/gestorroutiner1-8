import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Upload } from "lucide-react";
import {
  MessageSquare,
  Search,
  ArrowLeft,
  Building2,
  FileText,
  CheckCircle,
  Link as LinkIcon,
  CreditCard,
  Receipt,
  Calculator,
  Copy,
  FolderOpen,
  MoreVertical,
  Pencil,
  Trash2,
  Ban,
  Mic,
  Square,
  Camera,
  Plus,
  Smile,
  Send,
  Loader2,
  AlertTriangle,
  Bell,
  ChevronRight,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";

interface ClientRequest {
  id: string;
  protocol: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  created_at: string;
  updated_at: string;
  company_id: string;
  companies?: {
    razao_social: string;
    nome_fantasia: string | null;
    cnpj: string;
    diretorio_raiz: string | null;
    diretorio_notas_fiscais: string | null;
  };
}

type ConversaItem = { type: "request"; data: ClientRequest };

interface RequestMessage {
  id: string;
  message: string;
  user_id: string;
  created_at: string;
  is_internal: boolean;
  is_deleted?: boolean | null;
  attachment_url?: string | null;
  attachment_type?: string | null;
  profiles?: {
    full_name: string | null;
    user_type?: string;
    avatar_url?: string | null;
  };
}

const CATEGORY_LABELS: Record<string, string> = {
  alteracao_cadastral: "Alteração Cadastral",
  segunda_via: "Segunda Via",
  nota_fiscal_servico: "Nota Fiscal",
  duvida_fiscal: "Dúvida Fiscal",
  duvida_dp: "Dúvida DP",
  duvida_contabil: "Dúvida Contábil",
  financeiro: "Financeiro",
  guia_paga: "Guia Paga",
  recalculo_guia: "Recálculo de Guia",
  outros: "Outros",
};

const STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  aberto: { label: "Aberto", variant: "secondary" },
  aberta: { label: "Aberta", variant: "secondary" },
  em_andamento: { label: "Em andamento", variant: "default" },
  concluida: { label: "Concluída", variant: "outline" },
  cancelada: { label: "Cancelada", variant: "destructive" },
};

const EMOJI_LIST = [
  "😀", "😃", "😄", "😁", "😅", "😂", "🤣", "😊", "😇", "🙂",
  "😉", "😌", "😍", "🥰", "😘", "😋", "😛", "🤔", "🤨", "😐",
  "👍", "👎", "👋", "🤝", "👏", "🙌", "❤️", "✅", "📄", "📋",
];

const Conversas = () => {
  const { user, isAdmin } = useAuth();
  const { openMedia } = useMediaViewer();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [selectedRequest, setSelectedRequest] = useState<ClientRequest | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [invoiceLink, setInvoiceLink] = useState("");
  const [searchTerm, setSearchTerm] = usePersistentFilter("Conversas:searchTerm", "");
  const [statusFilter, setStatusFilter] = usePersistentFilter<string>("Conversas:statusFilter", "pending");
  // Conclude NFS-e dialog state
  const [concludeNfseOpen, setConcludeNfseOpen] = useState(false);
  const [concludeFile, setConcludeFile] = useState<File | null>(null);
  const [concludeLink, setConcludeLink] = useState("");
  const [concludeAttached, setConcludeAttached] = useState(false);
  const [concludeAttachedUrl, setConcludeAttachedUrl] = useState<string | null>(null);
  const [concludeAttachedType, setConcludeAttachedType] = useState<string | null>(null);
  const [concludeAttaching, setConcludeAttaching] = useState(false);
  const [concludeSubmitting, setConcludeSubmitting] = useState(false);
  const concludeFileRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  
  // Multimedia states
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreview, setAttachedPreview] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  
  // Edit/Delete states
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<RequestMessage | null>(null);
  const [editText, setEditText] = useState("");
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const openExplorer = () => {
    fileInputRef.current?.click();
  };

  // Fetch all requests for internal users
  const { data: requests, isLoading } = useQuery({
    queryKey: ["all-client-requests", statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("client_requests")
        .select("*")
        .order("updated_at", { ascending: false });

      if (statusFilter === "pending") {
        query = query.in("status", ["aberta", "aberto", "em_andamento"]);
      } else if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Fetch company info separately
      const companyIds = [...new Set(data.map(r => r.company_id))];
      const { data: companies } = await supabase
        .from("companies")
        .select("id, razao_social, nome_fantasia, cnpj, diretorio_raiz, diretorio_notas_fiscais")
        .in("id", companyIds);

      const companiesMap = new Map(companies?.map(c => [c.id, c]) || []);
      
      return data.map(request => ({
        ...request,
        companies: companiesMap.get(request.company_id) || null
      })) as ClientRequest[];
    },
  });

  // Always-on pending count for prominent alert (regardless of current filter)
  const { data: pendingRequestsCount = 0 } = useQuery({
    queryKey: ["pending-client-requests-count"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("client_requests")
        .select("*", { count: "exact", head: true })
        .in("status", ["aberta", "aberto", "em_andamento"]);

      if (error) throw error;
      return count || 0;
    },
  });

  // Fetch messages for selected request
  const { data: messages, refetch: refetchMessages } = useQuery({
    queryKey: ["request-messages-internal", selectedRequest?.id],
    queryFn: async () => {
      if (!selectedRequest?.id) return [];
      const { data, error } = await supabase
        .from("client_request_messages")
        .select("*")
        .eq("request_id", selectedRequest.id)
        .order("created_at", { ascending: true });

      if (error) throw error;

      // Fetch profile info separately
      const userIds = [...new Set(data.map(m => m.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", userIds);

      const profilesMap = new Map(profiles?.map(p => [p.id, p]) || []);
      
      return data.map(msg => ({
        ...msg,
        profiles: profilesMap.get(msg.user_id) || null
      })) as RequestMessage[];
    },
    enabled: !!selectedRequest?.id,
  });

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Upload file to storage
  const uploadFile = async (file: File): Promise<{ url: string; type: string } | null> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${user?.id}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    
    const { data, error } = await supabase.storage
      .from('chat-attachments')
      .upload(fileName, file);
    
    if (error) {
      console.error('Upload error:', error);
      throw error;
    }
    
    const { data: signedData } = await supabase.storage
      .from('chat-attachments')
      .createSignedUrl(data.path, 60 * 60 * 24 * 7); // 7 days
    
    const attachmentType = file.type.startsWith('image/') 
      ? 'image' 
      : file.type.startsWith('audio/') 
        ? 'audio' 
        : 'file';
    
    return {
      url: signedData?.signedUrl || '',
      type: attachmentType
    };
  };

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async () => {
      if (!selectedRequest?.id || !user?.id) return;
      if (!newMessage.trim() && !attachedFile) return;

      setIsUploading(true);
      
      let attachmentUrl: string | null = null;
      let attachmentType: string | null = null;
      
      // Upload file if present
      if (attachedFile) {
        try {
          const uploadResult = await uploadFile(attachedFile);
          if (uploadResult) {
            attachmentUrl = uploadResult.url;
            attachmentType = uploadResult.type;
          }
        } catch (error) {
          setIsUploading(false);
          throw error;
        }
      }

      let fullMessage = newMessage.trim() || (attachmentType === 'audio' ? '🎤 Áudio' : attachmentType === 'image' ? '📷 Foto' : '📎 Arquivo');
      
      // Add invoice link if provided
      if (selectedRequest.category === "nota_fiscal_servico" && invoiceLink.trim()) {
        fullMessage += `\n\n📄 Link da Nota Fiscal: ${invoiceLink.trim()}`;
      }

      const { error: msgError } = await supabase
        .from("client_request_messages")
        .insert({
          request_id: selectedRequest.id,
          user_id: user.id,
          message: fullMessage,
          is_internal: false,
          attachment_url: attachmentUrl,
          attachment_type: attachmentType,
        });

      setIsUploading(false);
      if (msgError) throw msgError;

      // Update status to em_andamento if it was aberta
      if (selectedRequest.status === "aberta") {
        await supabase
          .from("client_requests")
          .update({ status: "em_andamento" })
          .eq("id", selectedRequest.id);
      }
    },
    onSuccess: () => {
      setNewMessage("");
      setInvoiceLink("");
      setAttachedFile(null);
      setAttachedPreview(null);
      refetchMessages();
      queryClient.invalidateQueries({ queryKey: ["all-client-requests"] });
      queryClient.invalidateQueries({ queryKey: ["pending-conversations"] });
    },
    onError: (error: any) => {
      setIsUploading(false);
      toast.error(error.message || "Erro ao enviar mensagem");
    },
  });

  // Delete message mutation (soft delete)
  const deleteMessageMutation = useMutation({
    mutationFn: async (messageId: string) => {
      const { error } = await supabase
        .from("client_request_messages")
        .update({ is_deleted: true })
        .eq("id", messageId)
        .eq("user_id", user?.id);

      if (error) throw error;
    },
    onSuccess: () => {
      setMessageToDelete(null);
      refetchMessages();
      toast.success("Mensagem apagada");
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao apagar mensagem");
    },
  });

  // Edit message mutation
  const editMessageMutation = useMutation({
    mutationFn: async ({ messageId, newText }: { messageId: string; newText: string }) => {
      const { error } = await supabase
        .from("client_request_messages")
        .update({ message: newText })
        .eq("id", messageId)
        .eq("user_id", user?.id);

      if (error) throw error;
    },
    onSuccess: () => {
      setEditingMessage(null);
      setEditText("");
      refetchMessages();
      toast.success("Mensagem editada");
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao editar mensagem");
    },
  });

  // Multimedia handlers
  const handleEmojiSelect = (emoji: string) => {
    setNewMessage((prev) => prev + emoji);
    setEmojiOpen(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachedFile(file);
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onloadend = () => setAttachedPreview(reader.result as string);
        reader.readAsDataURL(file);
      } else {
        setAttachedPreview(null);
      }
    }
  };

  const handleCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setAttachedPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const removeAttachment = () => {
    setAttachedFile(null);
    setAttachedPreview(null);
    if (attachmentInputRef.current) attachmentInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const audioFile = new File([audioBlob], `audio_${Date.now()}.webm`, { type: "audio/webm" });
        setAttachedFile(audioFile);
        setAttachedPreview("audio");
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (error) {
      console.error("Error accessing microphone:", error);
      toast.error("Erro ao acessar microfone. Verifique as permissões.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingIntervalRef.current) {
        clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
      }
    }
  };

  const formatRecordingTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSend = () => {
    if ((newMessage.trim() || attachedFile) && !sendMessageMutation.isPending && !isUploading) {
      sendMessageMutation.mutate();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Resolve request mutation
  const resolveRequestMutation = useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase
        .from("client_requests")
        .update({ status: "concluida" })
        .eq("id", requestId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Solicitação concluída!");
      setSelectedRequest(null);
      queryClient.invalidateQueries({ queryKey: ["all-client-requests"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao concluir solicitação");
    },
  });

  // Mark tax as paid mutation (for guia_paga requests)
  const markTaxPaidMutation = useMutation({
    mutationFn: async (requestId: string) => {
      // Extract the document ID from the message
      const message = selectedRequest?.message || "";
      const docIdMatch = message.match(/ID do documento: ([a-f0-9-]+)/i);
      const docId = docIdMatch?.[1];

      if (docId) {
        // Update the tax document as paid
        const { error: updateError } = await supabase
          .from("company_tax_documents")
          .update({
            pago: true,
            data_pagamento: new Date().toISOString().split("T")[0],
          })
          .eq("id", docId);

        if (updateError) {
          console.error("Error updating tax document:", updateError);
        }
      }

      // Mark the request as completed
      const { error } = await supabase
        .from("client_requests")
        .update({ status: "concluida" })
        .eq("id", requestId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Pagamento confirmado e guia marcada como paga!");
      setSelectedRequest(null);
      queryClient.invalidateQueries({ queryKey: ["all-client-requests"] });
    },
    onError: (error: any) => {
      toast.error(error.message || "Erro ao confirmar pagamento");
    },
  });

  const filteredRequests = requests?.filter(request => {
    if (!searchTerm) return true;
    const searchLower = searchTerm.toLowerCase();
    return (
      request.protocol.toLowerCase().includes(searchLower) ||
      request.subject.toLowerCase().includes(searchLower) ||
      request.companies?.razao_social.toLowerCase().includes(searchLower) ||
      request.companies?.nome_fantasia?.toLowerCase().includes(searchLower)
    );
  });

  const requestItems: ConversaItem[] = (filteredRequests?.map(r => ({ type: 'request' as const, data: r })) || [])
    .sort((a, b) => new Date(b.data.created_at).getTime() - new Date(a.data.created_at).getTime());
  const conversaItems = requestItems;

  const formatDate = (date: string) => {
    const d = new Date(date);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return format(d, "HH:mm", { locale: ptBR });
    if (diffDays === 1) return "Ontem";
    if (diffDays < 7) return format(d, "EEEE", { locale: ptBR });
    return format(d, "dd/MM/yy", { locale: ptBR });
  };

  // Detail view - WhatsApp style chat
  if (selectedRequest) {
    const isClosed = selectedRequest.status === "concluida" || selectedRequest.status === "cancelada";
    const isNotaFiscal = selectedRequest.category === "nota_fiscal_servico";
    const isGuiaPaga = selectedRequest.category === "guia_paga";
    const isRecalculo = selectedRequest.category === "recalculo_guia";
    const statusInfo = STATUS_CONFIG[selectedRequest.status] || STATUS_CONFIG.aberta;

    // Parse company ID from recalculo_guia message
    const parseRecalculoData = () => {
      const message = selectedRequest.message || "";
      const empresaMatch = message.match(/Empresa ID: ([a-f0-9-]+)/i);
      return {
        empresaId: empresaMatch?.[1] || selectedRequest.company_id,
      };
    };

    const handleGoToFiscal = () => {
      const { empresaId } = parseRecalculoData();
      // Navigate to fiscal page with company pre-selected via URL params
      navigate(`/app/fiscal?empresa=${empresaId}`);
    };

    return (
      <div className="h-[calc(100vh-140px)] flex flex-col bg-background rounded-lg overflow-hidden border">
        {/* Header - WhatsApp style */}
        <div className="flex items-center gap-3 p-3 bg-primary text-primary-foreground">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSelectedRequest(null)}
            className="h-9 w-9 text-primary-foreground hover:bg-primary-foreground/20"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-foreground/20">
            <Building2 className="h-5 w-5" />
          </div>
          
          <div className="flex-1 min-w-0">
            <p className="font-medium truncate">
              {selectedRequest.companies?.razao_social}
            </p>
            <p className="text-xs text-primary-foreground/80 truncate">
              {selectedRequest.protocol} • {CATEGORY_LABELS[selectedRequest.category] || selectedRequest.category}
            </p>
          </div>
          
          <Badge 
            variant={statusInfo.variant}
            className="shrink-0 bg-primary-foreground/20 text-primary-foreground border-0"
          >
            {statusInfo.label}
          </Badge>

          {/* Special action for recalculo_guia - Go to Fiscal */}
          {isRecalculo && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleGoToFiscal}
              className="text-primary-foreground hover:bg-primary-foreground/20 gap-1"
              title="Ir para a área fiscal desta empresa"
            >
              <Calculator className="h-4 w-4" />
              <span className="hidden sm:inline">Ir para Guia</span>
            </Button>
          )}

          {/* Special action for guia_paga - Mark as Paid */}
          {!isClosed && isGuiaPaga && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => markTaxPaidMutation.mutate(selectedRequest.id)}
              disabled={markTaxPaidMutation.isPending}
              className="text-primary-foreground hover:bg-primary-foreground/20 gap-1"
              title="Confirmar pagamento e marcar guia como paga"
            >
              <CreditCard className="h-4 w-4" />
              <span className="hidden sm:inline">Marcar Pago</span>
            </Button>
          )}

          {!isClosed && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (isNotaFiscal) {
                  setConcludeFile(null);
                  setConcludeLink(invoiceLink || "");
                  setConcludeAttached(false);
                  setConcludeAttachedUrl(null);
                  setConcludeAttachedType(null);
                  setConcludeNfseOpen(true);
                } else {
                  resolveRequestMutation.mutate(selectedRequest.id);
                }
              }}
              disabled={resolveRequestMutation.isPending}
              className="h-9 w-9 text-primary-foreground hover:bg-primary-foreground/20"
              title={isNotaFiscal ? "Enviar nota fiscal e concluir" : "Marcar como concluída"}
            >
              <CheckCircle className="h-5 w-5" />
            </Button>
          )}
        </div>

        {/* Chat area - matching design system */}
        <ScrollArea className="flex-1 bg-background">
          <div className="p-4 space-y-3 min-h-full">
            {/* Initial date */}
            <div className="flex justify-center mb-4">
              <div className="bg-muted text-muted-foreground text-xs px-3 py-1 rounded-full">
                {format(new Date(selectedRequest.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
              </div>
            </div>

            {/* Company info card for nota fiscal requests */}
            {isNotaFiscal && selectedRequest.companies && (
              <div className="flex justify-center mb-2">
                <div className="bg-card border text-foreground text-sm px-4 py-2 rounded-lg flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-accent" />
                  <span className="font-medium">Emitente:</span>
                  <span>{selectedRequest.companies.razao_social}</span>
                  <span className="text-muted-foreground">•</span>
                  <span className="font-mono text-xs text-muted-foreground">{selectedRequest.companies.cnpj}</span>
                </div>
              </div>
            )}

            {/* Initial request bubble - from client (hide auto-generated chat messages) */}
            {selectedRequest.message !== "Conversa iniciada pelo cliente" && (
              <div className="flex items-end gap-2 justify-start">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground text-xs font-semibold">
                  {selectedRequest.companies?.razao_social?.substring(0, 2).toUpperCase() || "CL"}
                </div>
                <div className="max-w-[75%] rounded-2xl rounded-bl-md px-4 py-2 bg-card border">
                  <p className="text-xs font-semibold text-accent mb-1">
                    Solicitação: {selectedRequest.subject}
                  </p>
                  <p className="text-sm whitespace-pre-wrap break-words leading-relaxed text-foreground">
                    {selectedRequest.message}
                  </p>
                  <div className="flex items-center justify-end gap-1 mt-1">
                    <span className="text-[10px] text-muted-foreground">
                      {format(new Date(selectedRequest.created_at), "HH:mm", { locale: ptBR })}
                    </span>
                  </div>
                </div>
              </div>
            )}


            {/* Messages - WhatsApp style */}
            {messages?.map((msg) => {
              const isMine = msg.user_id === user?.id;
              const senderInitials = msg.profiles?.full_name?.substring(0, 2).toUpperCase() || "CL";
              const isDeleted = msg.is_deleted;
              
              return (
                <div 
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMine ? "justify-end" : "justify-start"} group`}
                >
                  {!isMine && (
                    msg.profiles?.avatar_url ? (
                      <img src={msg.profiles.avatar_url} alt={msg.profiles?.full_name || ""} className="h-8 w-8 shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground text-xs font-semibold">
                        {senderInitials}
                      </div>
                    )
                  )}
                  <div 
                    className={cn(
                      "max-w-[75%] rounded-2xl px-4 py-2 relative",
                      isMine 
                        ? "rounded-br-md bg-primary/80"
                        : "rounded-bl-md bg-card border",
                      isDeleted && "opacity-60"
                    )}
                  >
                    {/* Sender name for received messages */}
                    {!isMine && msg.profiles?.full_name && !isDeleted && (
                      <p className="text-xs font-semibold text-accent mb-1">
                        {msg.profiles.full_name}
                      </p>
                    )}

                    {/* Deleted message indicator */}
                    {isDeleted ? (
                      <div className="flex items-center gap-2 text-muted-foreground italic">
                        <Ban className="h-4 w-4" />
                        <span className="text-sm">Mensagem apagada</span>
                      </div>
                    ) : (
                      <>
                        {/* Image attachment */}
                        {msg.attachment_url && msg.attachment_type === 'image' && (
                          <img 
                            src={msg.attachment_url} 
                            alt="Imagem" 
                            className="max-w-full max-h-64 rounded-lg mb-2 cursor-pointer hover:opacity-90 transition-opacity"
                            onClick={() => openMedia(msg.attachment_url!, 'Imagem')}
                          />
                        )}
                        
                        {/* Audio attachment */}
                        {msg.attachment_url && msg.attachment_type === 'audio' && (
                          <audio 
                            controls 
                            preload="metadata"
                            className="w-full mb-2 max-w-[250px]"
                          >
                            <source src={msg.attachment_url} type="audio/webm" />
                            <source src={msg.attachment_url} type="audio/ogg" />
                            <source src={msg.attachment_url} type="audio/mpeg" />
                            Seu navegador não suporta áudio.
                          </audio>
                        )}
                        
                        {/* File attachment */}
                        {msg.attachment_url && msg.attachment_type === 'file' && (
                          <button 
                            type="button"
                            onClick={() => openMedia(msg.attachment_url!, 'Documento')}
                            className={cn(
                              "flex items-center gap-2 px-3 py-2 rounded-lg mb-2 transition-colors w-full text-left",
                              isMine 
                                ? "bg-primary-foreground/10 hover:bg-primary-foreground/20" 
                                : "bg-muted hover:bg-muted/80"
                            )}
                          >
                            <FileText className="h-5 w-5" />
                            <span className="text-sm">Documento anexo</span>
                          </button>
                        )}
                        
                        {/* Message text - hide if it's just a placeholder */}
                        {msg.message && !['🎤 Áudio', '📷 Foto', '📎 Arquivo'].includes(msg.message) && (
                          <p className={cn(
                            "text-sm whitespace-pre-wrap break-words leading-relaxed",
                            isMine ? "text-primary-foreground" : "text-foreground"
                          )}>
                            {msg.message}
                          </p>
                        )}
                      </>
                    )}
                    
                    <div className="flex items-center justify-end gap-1 mt-1">
                      <span className="text-[10px] text-muted-foreground">
                        {format(new Date(msg.created_at), "HH:mm", { locale: ptBR })}
                      </span>
                      {isMine && !isDeleted && (
                        <CheckCircle className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </div>

                    {/* Action menu for own messages */}
                    {isMine && !isDeleted && (
                      <div className="absolute -left-8 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-full bg-background/80 hover:bg-background"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent side="left">
                            <DropdownMenuItem onClick={() => {
                              setEditingMessage(msg);
                              setEditText(msg.message);
                            }}>
                              <Pencil className="h-4 w-4 mr-2" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => setMessageToDelete(msg.id)}
                              className="text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Apagar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Invoice link input for nota fiscal */}
        {!isClosed && isNotaFiscal && (
          <div className="px-3 pt-2 bg-card border-t border-border">
            {/* Hidden file input for explorer trigger */}
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              onChange={() => {}} // Não precisa fazer nada, só queremos abrir o explorador
            />
            <div className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg">
              <LinkIcon className="h-4 w-4 text-muted-foreground shrink-0" />
              <Input
                value={invoiceLink}
                onChange={(e) => setInvoiceLink(e.target.value)}
                placeholder="Cole o link da nota fiscal aqui (opcional)"
                className="border-0 bg-transparent h-8 focus-visible:ring-0 text-sm"
              />
              {/* Botões de diretório */}
              {selectedRequest.companies?.diretorio_notas_fiscais && (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    onClick={async () => {
                      const company = selectedRequest.companies;
                      if (!company?.diretorio_notas_fiscais) return;
                      
                      let fullPath = company.diretorio_notas_fiscais;
                      if (company.diretorio_raiz && !company.diretorio_notas_fiscais.includes(":")) {
                        fullPath = `${company.diretorio_raiz}\\${company.diretorio_notas_fiscais}`;
                      }
                      
                      try {
                        await navigator.clipboard.writeText(fullPath);
                        toast.success("Diretório copiado!", { description: fullPath });
                      } catch {
                        toast.info("Diretório: " + fullPath);
                      }
                    }}
                    title="Copiar diretório de notas fiscais"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 shrink-0"
                    onClick={openExplorer}
                    title="Abrir explorador de arquivos"
                  >
                    <FolderOpen className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Hidden file inputs */}
        <input
          type="file"
          ref={attachmentInputRef}
          className="hidden"
          accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
          onChange={handleFileSelect}
        />
        <input
          type="file"
          ref={cameraInputRef}
          className="hidden"
          accept="image/*"
          capture="environment"
          onChange={handleCameraCapture}
        />

        {/* Input area */}
        {!isClosed ? (
          <div className="bg-sidebar border-t border-sidebar-border">
            {/* Attachment preview */}
            {attachedFile && (
              <div className="px-3 pt-3">
                <div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
                  {attachedPreview === "audio" ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Mic className="h-4 w-4" />
                      <span>Áudio gravado</span>
                    </div>
                  ) : attachedPreview ? (
                    <img src={attachedPreview} alt="Preview" className="h-16 w-16 object-cover rounded" />
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <FileText className="h-4 w-4" />
                      <span className="truncate max-w-[150px]">{attachedFile.name}</span>
                    </div>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 ml-auto"
                    onClick={removeAttachment}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* Recording indicator */}
            {isRecording && (
              <div className="px-3 pt-3">
                <div className="flex items-center gap-2 p-2 bg-destructive/10 rounded-lg">
                  <div className="h-3 w-3 bg-destructive rounded-full animate-pulse" />
                  <span className="text-sm text-destructive font-medium">
                    Gravando... {formatRecordingTime(recordingTime)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 ml-auto text-destructive"
                    onClick={stopRecording}
                  >
                    <Square className="h-4 w-4 fill-current" />
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-end gap-2 p-3">
              {/* Attachment menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <Plus className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start">
                  <DropdownMenuItem onClick={() => attachmentInputRef.current?.click()}>
                    <FileText className="h-4 w-4 mr-2" />
                    Documento
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => cameraInputRef.current?.click()}>
                    <Camera className="h-4 w-4 mr-2" />
                    Foto
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Emoji picker */}
              <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                  >
                    <Smile className="h-5 w-5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent side="top" align="start" className="w-72 p-2">
                  <div className="grid grid-cols-10 gap-1">
                    {EMOJI_LIST.map((emoji, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => handleEmojiSelect(emoji)}
                        className="h-7 w-7 flex items-center justify-center text-lg rounded hover:bg-muted"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Text input */}
              <div className="flex-1">
                <textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={handleKeyPress}
                  placeholder="Digite sua resposta..."
                  disabled={sendMessageMutation.isPending || isUploading}
                  className="w-full min-h-[44px] max-h-[120px] resize-none rounded-2xl border bg-muted/50 px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  rows={1}
                />
              </div>

              {/* Mic / Send button */}
              {newMessage.trim() || attachedFile ? (
                <Button
                  size="icon"
                  onClick={handleSend}
                  disabled={sendMessageMutation.isPending || isUploading}
                  className="h-10 w-10 rounded-full shrink-0"
                >
                  {isUploading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={isRecording ? stopRecording : startRecording}
                  className={cn(
                    "h-10 w-10 rounded-full shrink-0",
                    isRecording && "text-destructive"
                  )}
                >
                  {isRecording ? (
                    <Square className="h-5 w-5 fill-current" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-4 bg-muted border-t border-border text-center">
            <p className="text-sm text-muted-foreground">
              Esta solicitação foi {selectedRequest.status === "concluida" ? "concluída" : "cancelada"}
            </p>
          </div>
        )}

        {/* Delete confirmation dialog */}
        <AlertDialog open={!!messageToDelete} onOpenChange={() => setMessageToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Apagar mensagem?</AlertDialogTitle>
              <AlertDialogDescription>
                A mensagem será marcada como apagada para todos os participantes.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => messageToDelete && deleteMessageMutation.mutate(messageToDelete)}
                className="bg-destructive hover:bg-destructive/90"
              >
                Apagar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Conclude NFS-e dialog: upload invoice file/link before completing */}
        <Dialog open={concludeNfseOpen} onOpenChange={setConcludeNfseOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-primary" />
                Enviar nota fiscal e concluir
              </DialogTitle>
              <DialogDescription>
                Anexe o PDF/XML da nota fiscal <strong>ou</strong> informe o link de consulta
                (qualquer um dos dois é suficiente). Depois, clique em "Anexar" e em seguida "Concluir"
                para enviar ao cliente.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="nfse-file">Arquivo da nota (PDF ou XML)</Label>
                <input
                  id="nfse-file"
                  ref={concludeFileRef}
                  type="file"
                  accept="application/pdf,.pdf,.xml,application/xml,text/xml"
                  className="hidden"
                  onChange={(e) => {
                    setConcludeFile(e.target.files?.[0] || null);
                    setConcludeAttached(false);
                    setConcludeAttachedUrl(null);
                    setConcludeAttachedType(null);
                  }}
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => concludeFileRef.current?.click()}
                    className="gap-2"
                    disabled={concludeAttaching}
                  >
                    <Upload className="h-4 w-4" />
                    {concludeFile ? "Trocar arquivo" : "Selecionar arquivo"}
                  </Button>
                  {concludeFile && (
                    <span className="text-sm text-muted-foreground truncate max-w-[220px]">
                      {concludeFile.name}
                    </span>
                  )}
                </div>
              </div>

              <div className="relative text-center text-xs text-muted-foreground">
                <span className="bg-background px-2 relative z-10">OU</span>
                <div className="absolute inset-0 top-1/2 border-t" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="nfse-link">Link de consulta da nota</Label>
                <Input
                  id="nfse-link"
                  value={concludeLink}
                  onChange={(e) => {
                    setConcludeLink(e.target.value);
                    setConcludeAttached(false);
                  }}
                  placeholder="https://..."
                />
                <p className="text-xs text-muted-foreground">
                  Use o link caso não tenha o arquivo PDF/XML.
                </p>
              </div>

              <Button
                type="button"
                variant={concludeAttached ? "secondary" : "default"}
                onClick={async () => {
                  const trimmedLink = concludeLink.trim();
                  if (!concludeFile && !trimmedLink) {
                    toast.error("Anexe um arquivo ou informe o link.");
                    return;
                  }
                  setConcludeAttaching(true);
                  try {
                    if (concludeFile) {
                      const uploaded = await uploadFile(concludeFile);
                      if (uploaded) {
                        setConcludeAttachedUrl(uploaded.url);
                        setConcludeAttachedType(uploaded.type);
                      }
                    }
                    setConcludeAttached(true);
                    toast.success("Nota anexada. Agora clique em Concluir.");
                  } catch (err: any) {
                    toast.error(err.message || "Erro ao anexar");
                  } finally {
                    setConcludeAttaching(false);
                  }
                }}
                disabled={
                  concludeAttaching ||
                  concludeSubmitting ||
                  (!concludeLink.trim() && !concludeFile)
                }
                className="w-full gap-2"
              >
                {concludeAttaching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : concludeAttached ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {concludeAttached ? "Anexado" : "Anexar nota"}
              </Button>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setConcludeNfseOpen(false)}
                disabled={concludeSubmitting}
              >
                Cancelar
              </Button>
              <Button
                onClick={async () => {
                  if (!selectedRequest?.id || !user?.id) return;
                  const trimmedLink = concludeLink.trim();
                  if (!trimmedLink && !concludeAttachedUrl) {
                    toast.error("Anexe um arquivo ou informe o link.");
                    return;
                  }
                  if (!concludeAttached) {
                    toast.error('Clique em "Anexar nota" antes de concluir.');
                    return;
                  }
                  setConcludeSubmitting(true);
                  try {
                    const messageText = trimmedLink
                      ? `📄 Nota fiscal emitida.\nLink: ${trimmedLink}`
                      : `📄 Nota fiscal emitida.`;

                    const { error: msgErr } = await supabase
                      .from("client_request_messages")
                      .insert({
                        request_id: selectedRequest.id,
                        user_id: user.id,
                        message: messageText,
                        is_internal: false,
                        attachment_url: concludeAttachedUrl,
                        attachment_type: concludeAttachedType,
                      });
                    if (msgErr) throw msgErr;

                    const { error: updErr } = await supabase
                      .from("client_requests")
                      .update({ status: "concluida" })
                      .eq("id", selectedRequest.id);
                    if (updErr) throw updErr;

                    toast.success("Nota enviada e solicitação concluída!");
                    setConcludeNfseOpen(false);
                    setConcludeFile(null);
                    setConcludeLink("");
                    setConcludeAttached(false);
                    setConcludeAttachedUrl(null);
                    setConcludeAttachedType(null);
                    setInvoiceLink("");
                    setSelectedRequest(null);
                    queryClient.invalidateQueries({ queryKey: ["all-client-requests"] });
                    queryClient.invalidateQueries({ queryKey: ["request-messages-internal"] });
                    queryClient.invalidateQueries({ queryKey: ["issued-invoices"] });
                    queryClient.invalidateQueries({ queryKey: ["issued-invoices-financeiro"] });
                    queryClient.invalidateQueries({ queryKey: ["client-nfse-requests"] });
                  } catch (err: any) {
                    toast.error(err.message || "Erro ao enviar nota");
                  } finally {
                    setConcludeSubmitting(false);
                  }
                }}
                disabled={concludeSubmitting || !concludeAttached || !concludeLink.trim()}
                className="gap-2"
              >
                {concludeSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle className="h-4 w-4" />
                )}
                Concluir
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // List view - WhatsApp style conversation list
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Conversas</h1>
        <Badge variant="outline" className="gap-1">
          <MessageSquare className="h-3 w-3" />
          {conversaItems.length} itens
        </Badge>
      </div>

      {/* Prominent pending solicitations alert */}
      {pendingRequestsCount > 0 && (
        <div className="relative overflow-hidden rounded-xl border-2 border-destructive bg-destructive/10 p-4 shadow-lg animate-in fade-in slide-in-from-top-2">
          <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-destructive/20 animate-pulse" />
          <div className="relative flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-destructive text-destructive-foreground animate-bounce">
              <Bell className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <h2 className="text-lg font-bold text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                {pendingRequestsCount} solicitação{pendingRequestsCount > 1 ? "ões" : ""} pendente{pendingRequestsCount > 1 ? "s" : ""} aguardando atenção
              </h2>
              <p className="text-sm text-destructive/80 mt-0.5">
                Existem solicitações de clientes não atendidas. Revise a lista abaixo para responder ou concluir.
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setStatusFilter("pending");
              }}
              className="shrink-0 gap-1"
            >
              Ver pendentes
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por protocolo, assunto ou empresa..."
                className="pl-9"
              />
            </div>
            <div className="flex gap-2">
                {[
                  { value: "pending", label: "Pendentes" },
                  { value: "concluida", label: "Concluídas" },
                  { value: "cancelada", label: "Canceladas" },
                  { value: "all", label: "Todas" },
                ].map((filter) => (
                  <Button
                    key={filter.value}
                    variant={statusFilter === filter.value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setStatusFilter(filter.value)}
                  >
                    {filter.label}
                  </Button>
                ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Conversation list */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <CardContent className="p-8 text-center text-muted-foreground">
            Carregando...
          </CardContent>
        ) : conversaItems.length > 0 ? (
          <div className="divide-y">
            {conversaItems.map((item) => {
              const request = item.data;
                const statusInfo = STATUS_CONFIG[request.status] || STATUS_CONFIG.aberta;
                const isPending = request.status === "aberta" || request.status === "em_andamento";
                const isCanceled = request.status === "cancelada";
                
                return (
                  <div
                    key={`req-${request.id}`}
                    onClick={() => setSelectedRequest(request)}
                    className={cn(
                      "flex items-center gap-3 p-4 cursor-pointer transition-colors hover:bg-muted/50",
                      isPending && "bg-primary/5",
                      isCanceled && "bg-destructive/5 border-l-4 border-l-destructive"
                    )}
                  >
                    <div className={`flex h-12 w-12 items-center justify-center rounded-full shrink-0 ${
                      isPending ? "bg-primary/10" : "bg-muted"
                    }`}>
                      <Building2 className={`h-6 w-6 ${isPending ? "text-primary" : "text-muted-foreground"}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium truncate">
                          {request.companies?.razao_social}
                        </p>
                        <span className="text-xs text-muted-foreground shrink-0">
                          {formatDate(request.updated_at)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs font-mono text-muted-foreground">{request.protocol}</span>
                        <Badge variant={statusInfo.variant} className="text-[10px] h-5">
                          {statusInfo.label}
                        </Badge>
                        {request.category === "nota_fiscal_servico" && (
                          <FileText className="h-3 w-3 text-primary" />
                        )}
                        {request.category === "guia_paga" && (
                          <Receipt className="h-3 w-3 text-accent" />
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground truncate mt-0.5">
                        {request.subject}
                      </p>
                    </div>
                    {request.status === "aberta" && (
                      <div className="h-3 w-3 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                );
            })}
          </div>
        ) : (
          <CardContent className="p-8 text-center text-muted-foreground">
            <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>Nenhuma solicitação encontrada</p>
          </CardContent>
        )}
      </Card>
    </div>
  );
};

export default Conversas;
