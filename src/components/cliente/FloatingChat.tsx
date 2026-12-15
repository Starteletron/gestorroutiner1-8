import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { 
  X, 
  Send,
  CheckCheck,
  Loader2,
  Smile,
  Camera,
  Mic,
  Square,
  Plus,
  FileText,
  Trash2,
  MoreVertical,
  Pencil,
  Ban
} from "lucide-react";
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
import { format, isToday, isYesterday, parseISO, isSameDay } from "date-fns";
import { ptBR } from "date-fns/locale";

const EMOJI_LIST = [
  "😀", "😃", "😄", "😁", "😅", "😂", "🤣", "😊", "😇", "🙂",
  "😉", "😌", "😍", "🥰", "😘", "😋", "😛", "🤔", "🤨", "😐",
  "😑", "😶", "🙄", "😏", "😣", "😥", "😮", "🤐", "😯", "😪",
  "😫", "🥱", "😴", "😌", "😛", "😜", "😝", "🤤", "😒", "😓",
  "😔", "😕", "🙃", "🤑", "😲", "☹️", "🙁", "😖", "😞", "😟",
  "👍", "👎", "👋", "🤝", "👏", "🙌", "👐", "🤲", "🤞", "✌️",
  "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💯", "✅"
];

interface ChatMessage {
  id: string;
  message: string;
  user_id: string;
  created_at: string;
  is_internal: boolean;
  request_id: string;
  attachment_url?: string | null;
  attachment_type?: string | null;
  is_deleted?: boolean | null;
}

interface FloatingChatProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigateToFull: () => void;
}

export const FloatingChat = ({ open, onOpenChange, onNavigateToFull }: FloatingChatProps) => {
  const { selectedCompany } = useClient();
  const { user } = useAuth();
  const { isDark } = useClientTheme();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [newMessage, setNewMessage] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreview, setAttachedPreview] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Only fetch existing chat request (do NOT create on open)
  const { data: mainRequest, isLoading: isLoadingRequest } = useQuery({
    queryKey: ["main-chat-request", selectedCompany?.id],
    queryFn: async () => {
      if (!selectedCompany?.id || !user?.id) return null;
      
      // Look for an existing general chat request
      const { data: existing, error: fetchError } = await supabase
        .from("client_requests")
        .select("*")
        .eq("company_id", selectedCompany.id)
        .eq("category", "outros")
        .eq("subject", "Chat Geral")
        .in("status", ["aberta", "em_andamento"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchError) throw fetchError;
      return existing || null;
    },
    enabled: !!selectedCompany?.id && !!user?.id && open,
  });

  // Create chat request only when first message is sent
  const getOrCreateRequest = async () => {
    if (mainRequest) return mainRequest;
    if (!selectedCompany?.id || !user?.id) return null;

    const { data: newRequest, error: createError } = await supabase
      .from("client_requests")
      .insert({
        company_id: selectedCompany.id,
        user_id: user.id,
        category: "outros",
        subject: "Chat Geral",
        message: "Conversa iniciada pelo cliente",
        protocol: "",
      })
      .select()
      .single();

    if (createError) throw createError;
    // Refresh the query so mainRequest updates
    queryClient.invalidateQueries({ queryKey: ["main-chat-request", selectedCompany.id] });
    return newRequest;
  };

  // Fetch all messages for the main request
  const { data: messages, isLoading: isLoadingMessages } = useQuery({
    queryKey: ["chat-messages", mainRequest?.id],
    queryFn: async () => {
      if (!mainRequest?.id) return [];
      const { data, error } = await supabase
        .from("client_request_messages")
        .select("*")
        .eq("request_id", mainRequest.id)
        .eq("is_internal", false)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as ChatMessage[];
    },
    enabled: !!mainRequest?.id,
    refetchInterval: 5000, // Poll every 5 seconds for new messages
  });

  // Scroll to bottom when messages change
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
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
    
    // Get signed URL for private bucket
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
      if (!user?.id) return;
      if (!newMessage.trim() && !attachedFile) return;

      // Create request on first message if needed
      const request = await getOrCreateRequest();
      if (!request?.id) return;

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

      const { error } = await supabase.from("client_request_messages").insert([{
        request_id: request.id,
        user_id: user.id,
        message: newMessage.trim() || (attachmentType === 'audio' ? '🎤 Áudio' : attachmentType === 'image' ? '📷 Foto' : '📎 Arquivo'),
        is_internal: false,
        attachment_url: attachmentUrl,
        attachment_type: attachmentType,
      }]);

      setIsUploading(false);
      if (error) throw error;
    },
    onSuccess: () => {
      setNewMessage("");
      setAttachedFile(null);
      setAttachedPreview(null);
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
    },
    onError: (error: Error) => {
      setIsUploading(false);
      toast({
        title: "Erro ao enviar mensagem",
        description: error.message,
        variant: "destructive",
      });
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
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
      toast({
        title: "Mensagem apagada",
        description: "A mensagem foi marcada como apagada",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao apagar mensagem",
        description: error.message,
        variant: "destructive",
      });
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
      queryClient.invalidateQueries({ queryKey: ["chat-messages"] });
      toast({
        title: "Mensagem editada",
        description: "A mensagem foi atualizada com sucesso",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao editar mensagem",
        description: error.message,
        variant: "destructive",
      });
    },
  });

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

  const handleDeleteMessage = (messageId: string) => {
    setMessageToDelete(messageId);
  };

  const handleEditMessage = (msg: ChatMessage) => {
    setEditingMessage(msg);
    setEditText(msg.message);
  };

  const handleSaveEdit = () => {
    if (editingMessage && editText.trim()) {
      editMessageMutation.mutate({ messageId: editingMessage.id, newText: editText.trim() });
    }
  };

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
    if (fileInputRef.current) fileInputRef.current.value = "";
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
      toast({
        title: "Erro ao acessar microfone",
        description: "Verifique as permissões do navegador",
        variant: "destructive",
      });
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

  const formatDateLabel = (dateStr: string) => {
    const date = parseISO(dateStr);
    if (isToday(date)) return "Hoje";
    if (isYesterday(date)) return "Ontem";
    return format(date, "dd/MM/yyyy", { locale: ptBR });
  };

  const formatTime = (dateStr: string) => {
    return format(parseISO(dateStr), "HH:mm");
  };

  // Group messages by date
  const groupedMessages = messages?.reduce((groups, msg) => {
    const date = format(parseISO(msg.created_at), "yyyy-MM-dd");
    if (!groups[date]) {
      groups[date] = [];
    }
    groups[date].push(msg);
    return groups;
  }, {} as Record<string, ChatMessage[]>) || {};

  if (!open) return null;

  const isLoading = isLoadingRequest || isLoadingMessages;

  // Theme colors
  const panelBg = isDark ? "bg-[#0d1117]" : "bg-gray-100";
  const headerBg = isDark ? "bg-gradient-to-r from-[#161b22] to-[#21262d]" : "bg-primary";
  const headerText = isDark ? "text-gray-100" : "text-primary-foreground";
  const borderColor = isDark ? "border-white/10" : "border-border";
  const subtleText = isDark ? "text-gray-400" : "text-muted-foreground";
  const inputBg = isDark ? "bg-[#161b22]" : "bg-white";
  const avatarBg = isDark ? "bg-[#9b8a54]" : "bg-primary";

  // Message bubble colors
  const sentBubble = isDark ? "bg-[#1f6e3c]" : "bg-[#dcf8c6]";
  const sentText = isDark ? "text-white" : "text-gray-900";
  const receivedBubble = isDark ? "bg-[#21262d]" : "bg-white";
  const receivedText = isDark ? "text-gray-100" : "text-gray-900";
  const dateLabelBg = isDark ? "bg-[#21262d]/80" : "bg-gray-200/80";

  return (
    <div className={cn(
      "fixed inset-0 w-full h-full flex flex-col overflow-hidden z-50",
      panelBg
    )}>
      {/* Header */}
      <div className={cn("flex items-center gap-3 p-4", headerBg, headerText)}>
        <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white font-semibold text-sm", avatarBg)}>
          {selectedCompany?.razao_social?.substring(0, 2).toUpperCase() || "MC"}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{selectedCompany?.razao_social || "Minha Empresa"}</p>
          <p className={cn("text-xs", isDark ? "text-gray-400" : "text-primary-foreground/70")}>
            Suporte Gestor Routiner
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => onOpenChange(false)}
          className={cn("h-8 w-8 rounded-full shrink-0", isDark ? "text-white hover:bg-white/10" : "text-primary-foreground hover:bg-white/20")}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages area */}
      <div className={cn("flex-1 overflow-y-auto p-4 space-y-4", panelBg)}>
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className={cn("h-6 w-6 animate-spin", subtleText)} />
          </div>
        ) : (
          <>
            {/* Initial message from company */}
            <div className="flex justify-center mb-4">
              <div className={cn("px-3 py-1 rounded-full text-xs", dateLabelBg, subtleText)}>
                {mainRequest?.created_at ? formatDateLabel(mainRequest.created_at) : "Hoje"}
              </div>
            </div>

            {/* Welcome message */}
            <div className="flex items-end gap-2">
              <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white text-xs font-semibold", avatarBg)}>
                AC
              </div>
              <div className={cn("max-w-[75%] rounded-2xl rounded-bl-md px-4 py-2", receivedBubble)}>
                <p className={cn("text-sm", receivedText)}>
                  Olá! 👋 Como posso ajudar você hoje?
                </p>
                <div className="flex items-center justify-end gap-1 mt-1">
                  <span className={cn("text-[10px]", subtleText)}>
                    {mainRequest?.created_at ? formatTime(mainRequest.created_at) : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Grouped messages */}
            {Object.entries(groupedMessages).map(([date, msgs]) => (
              <div key={date} className="space-y-3">
                {/* Date separator - only show if not same as initial */}
                {mainRequest?.created_at && !isSameDay(parseISO(date), parseISO(mainRequest.created_at)) && (
                  <div className="flex justify-center my-4">
                    <div className={cn("px-3 py-1 rounded-full text-xs", dateLabelBg, subtleText)}>
                      {formatDateLabel(msgs[0].created_at)}
                    </div>
                  </div>
                )}

                {msgs.map((msg) => {
                  const isMine = msg.user_id === user?.id;
                  const isDeleted = msg.is_deleted === true;
                  
                  return (
                    <div 
                      key={msg.id}
                      className={cn(
                        "flex items-end gap-2 relative group",
                        isMine ? "justify-end" : "justify-start"
                      )}
                    >
                      {!isMine && (
                        <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white text-xs font-semibold", avatarBg)}>
                          AC
                        </div>
                      )}
                      
                      <div className={cn(
                        "flex items-center gap-1",
                        isMine ? "flex-row-reverse" : "flex-row"
                      )}>
                        <div 
                          className={cn(
                            "max-w-[75%] rounded-2xl px-4 py-2 select-none relative",
                            isMine 
                              ? cn("rounded-br-md", isDeleted ? (isDark ? "bg-[#21262d]/50" : "bg-gray-200") : sentBubble)
                              : cn("rounded-bl-md", isDeleted ? (isDark ? "bg-[#21262d]/50" : "bg-gray-200") : receivedBubble)
                          )}
                        >
                          {isDeleted ? (
                            // Show deleted message placeholder
                            <div className="flex items-center gap-2">
                              <Ban className={cn("h-4 w-4", isDark ? "text-gray-500" : "text-gray-400")} />
                              <p className={cn("text-sm italic", isDark ? "text-gray-500" : "text-gray-400")}>
                                Mensagem apagada
                              </p>
                            </div>
                          ) : (
                            <>
                              {/* Attachment preview */}
                              {msg.attachment_url && msg.attachment_type === 'image' && (
                                <img 
                                  src={msg.attachment_url} 
                                  alt="Imagem" 
                                  className="max-w-full rounded-lg mb-2 cursor-pointer"
                                  onClick={() => window.open(msg.attachment_url!, '_blank')}
                                />
                              )}
                              {msg.attachment_url && msg.attachment_type === 'audio' && (
                                <audio 
                                  controls 
                                  className="w-full mb-2"
                                  src={msg.attachment_url}
                                />
                              )}
                              {msg.attachment_url && msg.attachment_type === 'file' && (
                                <a 
                                  href={msg.attachment_url} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className={cn("flex items-center gap-2 mb-2 underline", isMine ? sentText : receivedText)}
                                >
                                  <FileText className="h-4 w-4" />
                                  Abrir arquivo
                                </a>
                              )}
                              
                              {/* Only show text if it's not a placeholder for attachment */}
                              {msg.message && !['🎤 Áudio', '📷 Foto', '📎 Arquivo'].includes(msg.message) && (
                                <p className={cn("text-sm whitespace-pre-wrap break-words", isMine ? sentText : receivedText)}>
                                  {msg.message}
                                </p>
                              )}
                            </>
                          )}
                          <div className="flex items-center justify-end gap-1 mt-1">
                            <span className={cn("text-[10px]", isDeleted ? (isDark ? "text-gray-600" : "text-gray-400") : isMine ? (isDark ? "text-white/70" : "text-gray-600") : subtleText)}>
                              {formatTime(msg.created_at)}
                            </span>
                            {isMine && !isDeleted && (
                              <CheckCheck className={cn("h-3.5 w-3.5", isDark ? "text-[#9b8a54]" : "text-blue-500")} />
                            )}
                          </div>
                        </div>

                        {/* Options menu - only for own messages that are not deleted */}
                        {isMine && !isDeleted && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                className={cn(
                                  "opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-1.5 rounded-full",
                                  isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-gray-200 text-gray-500"
                                )}
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent 
                              align={isMine ? "end" : "start"} 
                              className={cn("min-w-[140px]", isDark ? "bg-[#161b22] border-white/10" : "")}
                            >
                              {/* Only allow editing text messages (not attachments) */}
                              {msg.message && !['🎤 Áudio', '📷 Foto', '📎 Arquivo'].includes(msg.message) && !msg.attachment_url && (
                                <DropdownMenuItem 
                                  onClick={() => handleEditMessage(msg)}
                                  className={cn("cursor-pointer", isDark ? "text-gray-200 focus:bg-white/10" : "")}
                                >
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Editar
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem 
                                onClick={() => handleDeleteMessage(msg.id)}
                                className={cn("cursor-pointer text-red-500", isDark ? "focus:bg-white/10" : "focus:text-red-500")}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Apagar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input area - centered with safe areas */}
      <div 
        className={cn("px-2 py-2 border-t", inputBg, borderColor)} 
        style={{ paddingBottom: 'max(0.5rem, calc(env(safe-area-inset-bottom, 0px) + 0.5rem))' }}
      >
        {/* Recording indicator */}
        {isRecording && (
          <div className={cn("mb-2 p-3 rounded-lg flex items-center gap-3", isDark ? "bg-[#21262d]" : "bg-gray-100")}>
            <div className="h-3 w-3 rounded-full bg-red-500 animate-pulse" />
            <span className={cn("text-sm font-medium", isDark ? "text-white" : "text-gray-900")}>
              Gravando... {formatRecordingTime(recordingTime)}
            </span>
            <button 
              onClick={stopRecording}
              className="ml-auto p-2 rounded-full bg-red-500 text-white hover:bg-red-600"
            >
              <Square className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Attachment preview */}
        {attachedFile && !isRecording && (
          <div className={cn("mb-2 p-2 rounded-lg flex items-center gap-2", isDark ? "bg-[#21262d]" : "bg-gray-100")}>
            {attachedPreview === "audio" ? (
              <div className={cn("h-12 w-12 rounded flex items-center justify-center", isDark ? "bg-[#161b22]" : "bg-gray-200")}>
                <Mic className="h-5 w-5 text-accent" />
              </div>
            ) : attachedPreview ? (
              <img src={attachedPreview} alt="Preview" className="h-12 w-12 rounded object-cover" />
            ) : (
              <div className={cn("h-12 w-12 rounded flex items-center justify-center", isDark ? "bg-[#161b22]" : "bg-gray-200")}>
                <FileText className="h-5 w-5 text-muted-foreground" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className={cn("text-sm truncate", isDark ? "text-white" : "text-gray-900")}>{attachedFile.name}</p>
              <p className={cn("text-xs", subtleText)}>{(attachedFile.size / 1024).toFixed(1)} KB</p>
            </div>
            <button onClick={removeAttachment} className={cn("p-1 rounded-full hover:bg-white/10", subtleText)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        
        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"
          onChange={handleFileSelect}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleCameraCapture}
          className="hidden"
        />
        
        <div className="flex items-center gap-1.5 w-full max-w-full">
          {/* Plus button for attachments */}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full transition-colors shrink-0",
                  isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-gray-200 text-gray-500"
                )}
              >
                <Plus className="h-5 w-5" />
              </button>
            </PopoverTrigger>
            <PopoverContent 
              side="top" 
              align="start" 
              className={cn("w-auto p-2", isDark ? "bg-[#161b22] border-white/10" : "bg-white")}
            >
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                  }}
                  className={cn(
                    "flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm",
                    isDark ? "hover:bg-white/10 text-gray-300" : "hover:bg-gray-100 text-gray-700"
                  )}
                >
                  <div className="h-10 w-10 rounded-full bg-purple-500 flex items-center justify-center">
                    <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  Documento
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e) => handleFileSelect(e as unknown as React.ChangeEvent<HTMLInputElement>);
                    input.click();
                  }}
                  className={cn(
                    "flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm",
                    isDark ? "hover:bg-white/10 text-gray-300" : "hover:bg-gray-100 text-gray-700"
                  )}
                >
                  <div className="h-10 w-10 rounded-full bg-pink-500 flex items-center justify-center">
                    <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  Galeria
                </button>
              </div>
            </PopoverContent>
          </Popover>

          {/* Message input with emoji inside - flex-1 to fill available space */}
          <div className={cn(
            "flex-1 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 min-w-0",
            isDark 
              ? "bg-[#21262d]" 
              : "bg-gray-100"
          )}>
            {/* Emoji picker inside input */}
            <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full transition-colors shrink-0",
                    isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-gray-200 text-gray-500"
                  )}
                >
                  <Smile className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent 
                side="top" 
                align="start" 
                className={cn("w-72 p-2", isDark ? "bg-[#161b22] border-white/10" : "bg-white")}
              >
                <div className="grid grid-cols-10 gap-1">
                  {EMOJI_LIST.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleEmojiSelect(emoji)}
                      className="h-7 w-7 flex items-center justify-center rounded hover:bg-accent/20 text-lg"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Mensagem"
              disabled={isLoading || sendMessageMutation.isPending || isUploading}
              className={cn(
                "flex-1 bg-transparent py-1.5 text-sm outline-none min-w-0",
                isDark 
                  ? "text-white placeholder:text-gray-500" 
                  : "text-gray-900 placeholder:text-gray-500"
              )}
            />

            {/* Camera button inside input area */}
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={isUploading}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition-colors shrink-0",
                isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-gray-200 text-gray-500",
                isUploading && "opacity-50 cursor-not-allowed"
              )}
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>

          {/* Mic / Send button - always on the right */}
          {(newMessage.trim() || attachedFile) ? (
            <button
              onClick={handleSend}
              disabled={isLoading || sendMessageMutation.isPending || isUploading}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors shrink-0",
                "bg-accent text-accent-foreground hover:bg-accent/90",
                (sendMessageMutation.isPending || isUploading) && "opacity-80"
              )}
            >
              {(sendMessageMutation.isPending || isUploading) ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          ) : isRecording ? (
            <button
              type="button"
              onClick={stopRecording}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-red-500 text-white hover:bg-red-600 shrink-0"
            >
              <Square className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-colors shrink-0",
                isDark ? "hover:bg-white/10 text-gray-400" : "hover:bg-gray-200 text-gray-500"
              )}
            >
              <Mic className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Delete message confirmation dialog */}
      <AlertDialog open={!!messageToDelete} onOpenChange={(open) => !open && setMessageToDelete(null)}>
        <AlertDialogContent className={isDark ? "bg-[#161b22] border-white/10" : ""}>
          <AlertDialogHeader>
            <AlertDialogTitle className={isDark ? "text-white" : ""}>Apagar mensagem?</AlertDialogTitle>
            <AlertDialogDescription className={isDark ? "text-gray-400" : ""}>
              A mensagem ficará visível como "Mensagem apagada" para todos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel 
              className={isDark ? "bg-[#21262d] border-white/10 text-white hover:bg-[#30363d]" : ""}
              onClick={() => setMessageToDelete(null)}
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction 
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => messageToDelete && deleteMessageMutation.mutate(messageToDelete)}
              disabled={deleteMessageMutation.isPending}
            >
              {deleteMessageMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit message dialog */}
      <AlertDialog open={!!editingMessage} onOpenChange={(open) => !open && setEditingMessage(null)}>
        <AlertDialogContent className={isDark ? "bg-[#161b22] border-white/10" : ""}>
          <AlertDialogHeader>
            <AlertDialogTitle className={isDark ? "text-white" : ""}>Editar mensagem</AlertDialogTitle>
            <AlertDialogDescription className={isDark ? "text-gray-400" : ""}>
              Edite o texto da sua mensagem abaixo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className={cn(
                "w-full min-h-[100px] p-3 rounded-lg text-sm resize-none outline-none",
                isDark 
                  ? "bg-[#21262d] text-white border border-white/10 focus:border-accent" 
                  : "bg-gray-100 text-gray-900 border border-gray-200 focus:border-primary"
              )}
              placeholder="Digite sua mensagem..."
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel 
              className={isDark ? "bg-[#21262d] border-white/10 text-white hover:bg-[#30363d]" : ""}
              onClick={() => setEditingMessage(null)}
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction 
              className="bg-accent hover:bg-accent/90 text-accent-foreground"
              onClick={handleSaveEdit}
              disabled={editMessageMutation.isPending || !editText.trim()}
            >
              {editMessageMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Salvar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
