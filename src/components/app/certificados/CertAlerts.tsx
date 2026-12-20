import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ChevronRight, ShieldAlert, ShieldOff, FileWarning, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertKind = "vencido" | "vence_breve" | "sem_certificado" | "sem_arquivo" | "incompleto";

export interface CertAlertItem {
  id: string;
  companyId: string;
  companyName: string;
  kind: AlertKind;
  message: string;
  days?: number | null;
}

const KIND_STYLE: Record<AlertKind, { label: string; icon: typeof AlertTriangle; cls: string }> = {
  vencido: { label: "Vencido", icon: ShieldAlert, cls: "text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/30" },
  vence_breve: { label: "Vence em breve", icon: Clock, cls: "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30" },
  sem_certificado: { label: "Sem certificado", icon: ShieldOff, cls: "text-slate-600 dark:text-slate-300 bg-slate-500/10 border-slate-500/30" },
  sem_arquivo: { label: "Sem arquivo", icon: FileWarning, cls: "text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/30" },
  incompleto: { label: "Cadastro incompleto", icon: AlertTriangle, cls: "text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/30" },
};

export function CertAlerts({
  alerts,
  onOpenCompany,
}: {
  alerts: CertAlertItem[];
  onOpenCompany: (companyId: string) => void;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <AlertTriangle className="h-4 w-4 text-amber-500" /> Alertas e providências
          <Badge variant="outline" className="ml-1">{alerts.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {alerts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma pendência encontrada. Todos os certificados estão em dia.
          </p>
        ) : (
          <ul className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
            {alerts.map((a) => {
              const st = KIND_STYLE[a.kind];
              const Icon = st.icon;
              return (
                <li
                  key={a.id}
                  className={cn("flex items-center gap-3 rounded-lg border px-3 py-2", st.cls)}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{a.companyName}</p>
                    <p className="truncate text-xs text-muted-foreground">{a.message}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 shrink-0 gap-1 px-2 text-xs"
                    onClick={() => onOpenCompany(a.companyId)}
                  >
                    Abrir <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
