import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle, Loader2 } from "lucide-react";

export type ManifestType = "acknowledgment" | "confirmed" | "unknownOperation" | "operationNotPerformed";

const OPTIONS: { value: ManifestType; label: string; hint: string }[] = [
  { value: "acknowledgment", label: "Ciência da operação", hint: "Libera o XML completo. Pode ser substituída depois por outra manifestação." },
  { value: "confirmed", label: "Confirmação da operação", hint: "Confirma que a mercadoria foi recebida. Definitiva." },
  { value: "unknownOperation", label: "Desconhecimento da operação", hint: "Você não reconhece esta nota. Definitiva e exige justificativa." },
  { value: "operationNotPerformed", label: "Operação não realizada", hint: "A operação não aconteceu. Definitiva e exige justificativa." },
];

const NEEDS_JUSTIFICATION: ManifestType[] = ["unknownOperation", "operationNotPerformed"];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceLabel?: string;
  loading?: boolean;
  onConfirm: (type: ManifestType, justification: string) => void;
}

export default function ManifestDialog({ open, onOpenChange, invoiceLabel, loading, onConfirm }: Props) {
  const [type, setType] = useState<ManifestType>("acknowledgment");
  const [justification, setJustification] = useState("");

  const requiresJustification = NEEDS_JUSTIFICATION.includes(type);
  const justificationInvalid = requiresJustification && (justification.trim().length < 15 || justification.trim().length > 255);
  const selected = OPTIONS.find((o) => o.value === type);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Manifestar nota fiscal</DialogTitle>
          <DialogDescription>{invoiceLabel ?? "Informe a manifestação do destinatário para esta NF-e."}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Tipo de manifestação</Label>
            <Select value={type} onValueChange={(v) => setType(v as ManifestType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected && <p className="text-xs text-muted-foreground">{selected.hint}</p>}
          </div>

          {requiresJustification && (
            <div className="space-y-2">
              <Label>Justificativa (15 a 255 caracteres)</Label>
              <Textarea
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                maxLength={255}
                rows={3}
                placeholder="Descreva o motivo da manifestação"
              />
              <p className="text-xs text-muted-foreground">{justification.trim().length}/255</p>
            </div>
          )}

          {type !== "acknowledgment" && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Esta manifestação é definitiva e não poderá ser alterada na SEFAZ.
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>Cancelar</Button>
          <Button onClick={() => onConfirm(type, justification.trim())} disabled={loading || justificationInvalid}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Manifestar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
