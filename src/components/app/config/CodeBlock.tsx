import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Check, ChevronDown, ChevronUp, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface CodeBlockProps {
  code: string;
  language?: string;
  title?: string;
  defaultCollapsed?: boolean;
}

export const CodeBlock = ({ code, language = "python", title, defaultCollapsed = true }: CodeBlockProps) => {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [isCopied, setIsCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setIsCopied(true);
      toast.success("Código copiado!");
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      toast.error("Erro ao copiar código");
    }
  };

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 bg-muted/50">
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex items-center gap-2 text-sm font-medium text-foreground hover:text-primary transition-colors"
        >
          {isCollapsed ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
          {title || `Código ${language}`}
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground uppercase">{language}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="h-7 px-2 gap-1"
          >
            {isCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-green-600" />
                <span className="text-xs text-green-600">Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="text-xs">Copiar</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Code Content */}
      <div
        className={cn(
          "overflow-hidden transition-all duration-300",
          isCollapsed ? "max-h-0" : "max-h-[2000px]"
        )}
      >
        <div className="bg-gray-900 text-gray-100 p-4 overflow-x-auto">
          <pre className="text-xs font-mono whitespace-pre-wrap">{code}</pre>
        </div>
      </div>
    </div>
  );
};
