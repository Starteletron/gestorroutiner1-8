import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Checkbox padrão (já marcado) para decidir se a mensagem automática de WhatsApp
 * será enviada ao cliente ao abrir/iniciar a lavagem.
 */
export default function LavaJatoWhatsAppCheckbox({
  checked,
  onCheckedChange,
  disabled = false,
  id = "lavajato-enviar-whatsapp",
  label = "Enviar mensagem no WhatsApp",
  description = "Avisa o cliente automaticamente sobre a lavagem. Desmarque para não enviar.",
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  label?: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 transition-colors dark:border-emerald-500/40 dark:bg-emerald-500/10",
        disabled && "opacity-60",
        className,
      )}
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        disabled={disabled}
        className="mt-0.5 border-emerald-600 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600 data-[state=checked]:text-white dark:border-emerald-400 dark:data-[state=checked]:bg-emerald-500"
      />
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-foreground">
          <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          {label}
        </Label>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}
