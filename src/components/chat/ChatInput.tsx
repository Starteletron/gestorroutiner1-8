import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Send, Smile } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  placeholder?: string;
  isDark?: boolean;
}

const EMOJI_LIST = [
  "😀", "😃", "😄", "😁", "😅", "😂", "🤣", "😊", "😇", "🙂",
  "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋",
  "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔", "🤐",
  "🤨", "😐", "😑", "😶", "😏", "😒", "🙄", "😬", "🤥", "😌",
  "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢", "🤮", "🤧",
  "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳", "🥸", "😎", "🤓",
  "👍", "👎", "👏", "🙌", "🤝", "🙏", "✌️", "🤞", "🤟", "🤘",
  "👌", "🤌", "👈", "👉", "👆", "👇", "☝️", "✋", "🤚", "🖐️",
  "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔",
  "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "💟", "♥️",
  "✅", "❌", "⭐", "🌟", "💯", "🔥", "💪", "👀", "📄", "📋",
  "📝", "✏️", "📌", "📎", "🔗", "💼", "📁", "📂", "🗂️", "📊",
];

export const ChatInput = ({ 
  value, 
  onChange, 
  onSend, 
  disabled = false,
  placeholder = "Digite sua mensagem...",
  isDark = true
}: ChatInputProps) => {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Professional dark theme classes
  const containerBg = isDark ? "bg-[#161b22] border-t border-white/5" : "bg-card";
  const emojiButtonClass = isDark 
    ? "text-gray-400 hover:text-gray-200 hover:bg-white/5" 
    : "text-muted-foreground hover:text-foreground hover:bg-muted";
  const emojiPopoverClass = isDark 
    ? "bg-[#161b22] border-white/10" 
    : "bg-popover border-border";
  const emojiItemHover = isDark ? "hover:bg-[#21262d]" : "hover:bg-muted";
  const textareaBg = isDark 
    ? "bg-[#0d1117] border-white/10 text-gray-100 placeholder:text-gray-500" 
    : "bg-muted/50 border-border text-foreground placeholder:text-muted-foreground";

  const handleEmojiSelect = (emoji: string) => {
    onChange(value + emoji);
    setEmojiOpen(false);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !disabled) {
        onSend();
      }
    }
  };

  return (
    <div className={cn("flex items-end gap-2 p-3", containerBg)}>
      {/* Emoji Button */}
      <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("h-10 w-10 shrink-0 rounded-full", emojiButtonClass)}
          >
            <Smile className="h-6 w-6" />
          </Button>
        </PopoverTrigger>
        <PopoverContent 
          side="top" 
          align="start" 
          className={cn("w-80 p-2", emojiPopoverClass)}
        >
          <div className="grid grid-cols-10 gap-1">
            {EMOJI_LIST.map((emoji, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handleEmojiSelect(emoji)}
                className={cn("h-8 w-8 flex items-center justify-center text-lg rounded transition-colors", emojiItemHover)}
              >
                {emoji}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Text Input */}
      <div className="flex-1 relative">
        <Textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={cn(
            "min-h-[44px] max-h-[120px] resize-none pr-2 rounded-2xl focus-visible:ring-1 focus-visible:ring-accent",
            textareaBg
          )}
          rows={1}
        />
      </div>

      {/* Send Button */}
      <Button
        type="button"
        size="icon"
        onClick={onSend}
        disabled={!value.trim() || disabled}
        className="h-10 w-10 rounded-full shrink-0 bg-accent hover:bg-accent/90 text-accent-foreground"
      >
        <Send className="h-5 w-5" />
      </Button>
    </div>
  );
};
