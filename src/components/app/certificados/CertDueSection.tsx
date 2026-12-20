import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { DUE_BUCKETS, type DueBucket } from "@/lib/certificados";

const BUCKET_STYLE: Record<DueBucket, { box: string; dot: string; value: string }> = {
  vencido: { box: "border-red-500/30 bg-red-500/5", dot: "bg-red-500", value: "text-red-600 dark:text-red-400" },
  d7: { box: "border-orange-500/30 bg-orange-500/5", dot: "bg-orange-500", value: "text-orange-600 dark:text-orange-400" },
  d15: { box: "border-amber-500/30 bg-amber-500/5", dot: "bg-amber-500", value: "text-amber-600 dark:text-amber-400" },
  d30: { box: "border-yellow-500/30 bg-yellow-500/5", dot: "bg-yellow-500", value: "text-yellow-700 dark:text-yellow-400" },
  d30mais: { box: "border-emerald-500/25 bg-emerald-500/5", dot: "bg-emerald-500", value: "text-emerald-600 dark:text-emerald-400" },
  sem: { box: "border-border bg-muted/30", dot: "bg-slate-400", value: "text-muted-foreground" },
};

export function CertDueSection({
  counts,
  active,
  onSelect,
}: {
  counts: Record<DueBucket, number>;
  active?: DueBucket | null;
  onSelect?: (bucket: DueBucket) => void;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <CalendarClock className="h-4 w-4 text-primary" /> Acompanhamento de vencimentos
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {DUE_BUCKETS.map((b) => {
            const st = BUCKET_STYLE[b.key];
            const isActive = active === b.key;
            return (
              <button
                key={b.key}
                type="button"
                onClick={() => onSelect?.(b.key)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-all hover:shadow-sm",
                  st.box,
                  isActive && "ring-2 ring-primary/50",
                )}
              >
                <div className="flex items-center gap-2">
                  <span className={cn("h-2 w-2 rounded-full", st.dot)} />
                  <span className="text-xs font-medium text-muted-foreground">{b.label}</span>
                </div>
                <p className={cn("mt-1.5 text-2xl font-bold tabular-nums", st.value)}>{counts[b.key] ?? 0}</p>
                <p className="text-[11px] text-muted-foreground">{b.hint}</p>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
