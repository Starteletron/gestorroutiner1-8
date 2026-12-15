import { useState, useEffect, ReactNode } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CollapsibleSectionProps {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
  storageKey: string;
  defaultOpen?: boolean;
  iconColor?: string;
}

export default function CollapsibleSection({
  id,
  title,
  icon,
  children,
  storageKey,
  defaultOpen = true,
  iconColor = "text-primary"
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(() => {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const sections = JSON.parse(stored);
      return sections[id] !== false; // default true se não existir
    }
    return defaultOpen;
  });

  useEffect(() => {
    const stored = localStorage.getItem(storageKey);
    const sections = stored ? JSON.parse(stored) : {};
    sections[id] = isOpen;
    localStorage.setItem(storageKey, JSON.stringify(sections));
  }, [isOpen, id, storageKey]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className={cn("text-lg font-semibold text-foreground dark:text-white flex items-center gap-2", iconColor)}>
          {icon}
          <span className="text-foreground dark:text-white">{title}</span>
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          className="h-8 px-2 text-muted-foreground hover:text-foreground dark:text-white"
        >
          {isOpen ? (
            <>
              <EyeOff className="h-4 w-4 mr-1" />
              <span className="text-xs">Ocultar</span>
            </>
          ) : (
            <>
              <Eye className="h-4 w-4 mr-1" />
              <span className="text-xs">Mostrar</span>
            </>
          )}
        </Button>
      </div>
      
      {isOpen && children}
    </div>
  );
}
