import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CheckCheck, FileText, Download, Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMediaViewer } from "@/components/ui/MediaViewer";

interface ChatBubbleProps {
  message: string;
  timestamp: string;
  isOwn: boolean;
  senderName?: string;
  showSender?: boolean;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
}

export const ChatBubble = ({ 
  message, 
  timestamp, 
  isOwn, 
  senderName,
  showSender = false,
  attachmentUrl,
  attachmentType
}: ChatBubbleProps) => {
  const { openMedia } = useMediaViewer();

  const formatMessageTime = (date: string) => {
    return format(new Date(date), "HH:mm", { locale: ptBR });
  };

  const handleImageClick = () => {
    if (attachmentUrl) {
      openMedia(attachmentUrl, "Imagem do Chat");
    }
  };

  const handleFileView = () => {
    if (attachmentUrl) {
      openMedia(attachmentUrl, "Documento do Chat");
    }
  };

  return (
    <div className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
      <div
        className={cn(
          "relative max-w-[85%] sm:max-w-[70%] px-3 py-2 rounded-2xl shadow-sm",
          isOwn
            ? "bg-primary text-primary-foreground rounded-br-sm"
            : "bg-card border border-border rounded-bl-sm"
        )}
      >
        {showSender && senderName && !isOwn && (
          <p className="text-xs font-semibold text-primary mb-1">
            {senderName}
          </p>
        )}
        
        {/* Image Attachment */}
        {attachmentUrl && attachmentType === 'image' && (
          <img 
            src={attachmentUrl} 
            alt="Imagem anexada" 
            className="max-w-full max-h-64 rounded-lg mb-2 cursor-pointer hover:opacity-90 transition-opacity"
            onClick={handleImageClick}
          />
        )}

        {/* Audio Attachment */}
        {attachmentUrl && attachmentType === 'audio' && (
          <audio 
            controls 
            className="w-full mb-2 max-w-[250px]"
            src={attachmentUrl}
          >
            Seu navegador não suporta áudio.
          </audio>
        )}

        {/* File/Document Attachment */}
        {attachmentUrl && attachmentType === 'file' && (
          <button 
            onClick={handleFileView}
            className={cn(
              "flex items-center gap-2 px-3 py-2 rounded-lg mb-2 w-full transition-colors",
              isOwn 
                ? "bg-primary-foreground/20 hover:bg-primary-foreground/30" 
                : "bg-muted hover:bg-muted/80"
            )}
          >
            <FileText className="h-5 w-5 shrink-0" />
            <span className="text-sm truncate flex-1 text-left">Documento anexo</span>
            <Download className="h-4 w-4 shrink-0" />
          </button>
        )}
        
        {/* Only show message text if it's not just an attachment placeholder */}
        {message && !['🎤 Áudio', '📷 Foto', '📎 Arquivo'].includes(message) && (
          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
            {message}
          </p>
        )}
        
        <div className={`flex items-center justify-end gap-1 mt-1 ${
          isOwn ? "text-primary-foreground/70" : "text-muted-foreground"
        }`}>
          <span className="text-[10px]">
            {formatMessageTime(timestamp)}
          </span>
          {isOwn && (
            <CheckCheck className="h-3.5 w-3.5" />
          )}
        </div>

        {/* Message tail */}
        <div
          className={cn(
            "absolute bottom-0 w-2.5 h-2.5",
            isOwn
              ? "right-[-5px] bg-primary"
              : "left-[-5px] bg-card border-l border-b border-border"
          )}
          style={{
            clipPath: isOwn
              ? "polygon(0 0, 0 100%, 100% 100%)"
              : "polygon(100% 0, 0 100%, 100% 100%)",
          }}
        />
      </div>
    </div>
  );
};
