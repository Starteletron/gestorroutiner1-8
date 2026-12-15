import { Cloud, CloudOff, RefreshCw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { useNavigate } from "react-router-dom";

interface Props {
  companyId?: string | null;
  compact?: boolean;
}

export function OfflineStatusBadge({ companyId, compact }: Props) {
  const navigate = useNavigate();
  const { state, pending, conflicts, lastSync, sync, syncing } = useOfflineSync({ companyId });

  const label =
    state === "syncing" ? "Sincronizando" : state === "offline" ? "Offline" : "Online";

  const tone =
    state === "offline"
      ? "bg-amber-500/15 text-amber-600 border-amber-500/30"
      : state === "syncing"
        ? "bg-blue-500/15 text-blue-600 border-blue-500/30"
        : "bg-emerald-500/15 text-emerald-600 border-emerald-500/30";

  return (
    <div className="flex items-center gap-2">
      <div className={cn("flex items-center gap-2 border px-2.5 py-1 text-xs font-medium", tone)}>
        {state === "offline" ? (
          <CloudOff className="h-3.5 w-3.5" />
        ) : state === "syncing" ? (
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Cloud className="h-3.5 w-3.5" />
        )}
        <span>{label}</span>
        {pending > 0 && (
          <span className="bg-foreground/10 px-1.5 py-0.5 font-mono text-[10px]">
            {pending} pend.
          </span>
        )}
      </div>

      {conflicts > 0 && (
        <button
          onClick={() => navigate("/cliente/pdv/sincronizacao")}
          className="flex items-center gap-1 border border-red-500/30 bg-red-500/15 px-2.5 py-1 text-xs font-medium text-red-600"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          {conflicts} conflito{conflicts > 1 ? "s" : ""}
        </button>
      )}

      {!compact && (
        <Button
          size="sm"
          variant="outline"
          className="h-7 rounded-none text-xs"
          disabled={syncing || state === "offline"}
          onClick={() => sync("full")}
        >
          <RefreshCw className={cn("mr-1 h-3 w-3", syncing && "animate-spin")} />
          Sincronizar
        </Button>
      )}

      {!compact && lastSync && (
        <span className="hidden text-[11px] text-muted-foreground lg:inline">
          Catálogo: {new Date(lastSync).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
        </span>
      )}
    </div>
  );
}
