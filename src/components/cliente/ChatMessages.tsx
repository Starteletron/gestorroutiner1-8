import { useRef, useEffect } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Check, CheckCheck, ExternalLink } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

// Helper function to detect and linkify URLs in text
const linkifyText = (text: string) => {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  
  return parts.map((part, index) => {
    if (urlRegex.test(part)) {
      // Reset regex lastIndex since we're reusing it
      urlRegex.lastIndex = 0;
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-inherit underline underline-offset-2 hover:opacity-80 break-all"
          onClick={(e) => e.stopPropagation()}
        >
          {part.length > 50 ? `${part.substring(0, 50)}...` : part}
          <ExternalLink className="h-3 w-3 shrink-0 inline" />
        </a>
      );
    }
    return part;
  });
};

interface Message {
  id: string;
  message: string;
  user_id: string;
  created_at: string;
  is_internal: boolean;
  sender_name?: string;
}

export interface ChatMessagesProps {
  messages: Message[];
  currentUserId: string | undefined;
  initialMessage?: string;
  initialDate?: string;
  initialSenderName?: string;
  isDark?: boolean;
}

export const ChatMessages = ({ 
  messages, 
  currentUserId, 
  initialMessage,
  initialDate,
  initialSenderName,
  isDark = true
}: ChatMessagesProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Scroll to bottom when messages change
    if (scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const formatMessageTime = (date: string) => {
    return format(new Date(date), "HH:mm", { locale: ptBR });
  };

  const formatMessageDate = (date: string) => {
    const messageDate = new Date(date);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (messageDate.toDateString() === today.toDateString()) {
      return "Hoje";
    } else if (messageDate.toDateString() === yesterday.toDateString()) {
      return "Ontem";
    } else {
      return format(messageDate, "dd/MM/yyyy", { locale: ptBR });
    }
  };

  // Group messages by date
  const groupedMessages = () => {
    const groups: { date: string; messages: (Message | { isInitial: true; message: string; created_at: string; senderName?: string })[] }[] = [];
    
    // Add initial message if exists
    if (initialMessage && initialDate) {
      const dateKey = new Date(initialDate).toDateString();
      groups.push({
        date: dateKey,
        messages: [{ isInitial: true, message: initialMessage, created_at: initialDate, senderName: initialSenderName }]
      });
    }

    messages.forEach((msg) => {
      const dateKey = new Date(msg.created_at).toDateString();
      const existingGroup = groups.find(g => g.date === dateKey);
      
      if (existingGroup) {
        existingGroup.messages.push(msg);
      } else {
        groups.push({ date: dateKey, messages: [msg] });
      }
    });

    // Sort groups by date
    groups.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return groups;
  };

  const grouped = groupedMessages();

  // Professional dark theme classes
  // NOTE: prefer semantic tokens; the theme (.dark) defines the palette.
  const containerBg = "bg-transparent";
  const dateBadgeBg = "bg-muted text-muted-foreground";
  const emptyStateBg = "bg-muted text-muted-foreground";
  const ownMsgBg = "bg-primary text-primary-foreground";
  const otherMsgBg = "bg-card text-card-foreground border border-border";
  const initialMsgBg = "bg-muted/60 border border-border";
  const timeTextOwn = "text-primary-foreground/70";
  const timeTextOther = "text-muted-foreground";
  const avatarBg = "bg-muted";

  return (
    <ScrollArea className="h-full w-full px-3">
      <div 
        className={cn("py-4 space-y-4 min-h-[300px]", containerBg)}
      >
        {grouped.length === 0 && !initialMessage ? (
          <div className="flex items-center justify-center h-[300px]">
            <p className={cn("text-sm px-4 py-2 rounded-full", emptyStateBg)}>
              Nenhuma mensagem
            </p>
          </div>
        ) : (
          grouped.map((group, groupIndex) => (
            <div key={groupIndex} className="space-y-3">
              {/* Date separator */}
              <div className="flex justify-center sticky top-0 z-10 py-2">
                <span className={cn("text-xs px-4 py-1.5 rounded-full shadow-sm backdrop-blur-sm", dateBadgeBg)}>
                  {formatMessageDate(group.date)}
                </span>
              </div>

              {/* Messages */}
              {group.messages.map((msg, msgIndex) => {
                const isInitial = 'isInitial' in msg;
                const isOwn = !isInitial && msg.user_id === currentUserId;

                return (
                  <div
                    key={isInitial ? 'initial' : msg.id}
                    className={`flex items-end gap-2 ${isOwn ? "justify-end" : "justify-start"}`}
                  >
                    {/* Avatar for received messages */}
                    {!isOwn && !isInitial && (
                      <Avatar className="h-8 w-8 shrink-0">
                        <AvatarFallback className="bg-accent text-accent-foreground text-xs font-semibold">
                          AC
                        </AvatarFallback>
                      </Avatar>
                    )}

                    <div
                      className={cn(
                        "relative max-w-[75%] sm:max-w-[65%] px-3 py-2 rounded-2xl",
                        isInitial
                          ? initialMsgBg
                          : isOwn
                          ? cn(ownMsgBg, "rounded-br-sm")
                          : cn(otherMsgBg, "rounded-bl-sm")
                      )}
                    >
                      {isInitial && (
                        <div className="mb-2">
                          {'senderName' in msg && msg.senderName && (
                            <p className={cn("text-xs font-semibold mb-0.5", isDark ? "text-accent" : "text-primary")}>
                              {msg.senderName}
                            </p>
                          )}
                          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                            Solicitação aberta
                          </p>
                        </div>
                      )}
                      
                      <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                        {linkifyText(msg.message)}
                      </p>
                      
                      <div className={cn(
                        "flex items-center justify-end gap-1 mt-1",
                        isOwn ? timeTextOwn : timeTextOther
                      )}>
                        <span className="text-[10px]">
                          {formatMessageTime(msg.created_at)}
                        </span>
                        {isOwn && !isInitial && (
                          <CheckCheck className="h-3.5 w-3.5 text-accent" />
                        )}
                      </div>
                    </div>

                    {/* Avatar/indicator for sent messages */}
                    {isOwn && !isInitial && (
                      <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", avatarBg)}>
                        <CheckCheck className="h-4 w-4 text-accent" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={scrollRef} />
      </div>
    </ScrollArea>
  );
};
