import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { MessageCircle } from "lucide-react";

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
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  label?: string;
  description?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        disabled={disabled}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="flex cursor-pointer items-center gap-1.5 text-sm font-medium">
          <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          {label}
        </Label>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}
