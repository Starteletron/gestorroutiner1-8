import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { History } from "lucide-react";
import { formatDateBr, formatCurrency } from "@/lib/certificados";
import type { CertHistoryRow } from "@/hooks/useCertificados";

const ACTION_LABEL: Record<string, string> = {
  inclusao: "Inclusão",
  alteracao: "Alteração",
  renovacao: "Renovação",
  substituicao: "Substituição",
  exclusao: "Exclusão",
  inativacao: "Inativação",
};

const ACTION_CLASS: Record<string, string> = {
  inclusao: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  alteracao: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30",
  renovacao: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/30",
  substituicao: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
  exclusao: "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30",
  inativacao: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30",
};

export function CertHistoryDialog({
  open,
  onOpenChange,
  title,
  rows,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  rows: CertHistoryRow[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" /> Histórico de alterações
          </DialogTitle>
          <DialogDescription className="truncate">{title}</DialogDescription>
        </DialogHeader>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma alteração registrada para este certificado.
          </p>
        ) : (
          <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {rows.map((h) => (
              <li key={h.id} className="rounded-lg border border-border bg-muted/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className={ACTION_CLASS[h.action] || ""}>
                    {ACTION_LABEL[h.action] || h.action}
                  </Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {new Date(h.created_at).toLocaleString("pt-BR")}
                  </span>
                </div>
                <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {h.certificate_type && <p>Tipo: <span className="text-foreground">{h.certificate_type}</span></p>}
                  {h.certificate_valid_until && <p>Validade: <span className="text-foreground">{formatDateBr(h.certificate_valid_until)}</span></p>}
                  {h.certificate_value != null && <p>Valor: <span className="text-foreground">{formatCurrency(h.certificate_value)}</span></p>}
                  {h.notes && <p>Obs.: <span className="text-foreground">{h.notes}</span></p>}
                  <p>Usuário: <span className="text-foreground">{h.changed_by_name || "Sistema"}</span></p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
