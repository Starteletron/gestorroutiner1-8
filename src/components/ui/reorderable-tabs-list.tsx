import * as React from "react";
import { TabsList } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { RotateCcw, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTabOrder, applyTabOrder } from "@/hooks/useTabOrder";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface ReorderableTabsListProps {
  /** Identificador único do grupo de abas (a ordem é salva por usuário + grupo). */
  groupKey: string;
  className?: string;
  children: React.ReactNode;
  /** Exibe o botão de restaurar a ordem padrão. */
  showReset?: boolean;
}

/**
 * TabsList com abas que podem ser arrastadas para reordenar.
 * A ordem é salva por usuário no banco (tabela user_tab_orders).
 */
export function ReorderableTabsList({
  groupKey,
  className,
  children,
  showReset = true,
}: ReorderableTabsListProps) {
  const { order, setOrder, resetOrder, hasCustomOrder } = useTabOrder(groupKey);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [overId, setOverId] = React.useState<string | null>(null);

  const { items, extras } = React.useMemo(() => {
    const list: { id: string; node: React.ReactElement }[] = [];
    const rest: React.ReactNode[] = [];
    React.Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) {
        if (child !== null && child !== undefined && child !== false) rest.push(child);
        return;
      }
      const value = (child.props as any)?.value;
      if (typeof value !== "string") {
        rest.push(child);
        return;
      }
      list.push({ id: value, node: child });
    });
    return { items: list, extras: rest };
  }, [children]);

  const ordered = React.useMemo(
    () => applyTabOrder(items, (i) => i.id, order),
    [items, order]
  );

  const handleDrop = (targetId: string) => {
    const sourceId = draggingId;
    setDraggingId(null);
    setOverId(null);
    if (!sourceId || sourceId === targetId) return;

    const ids = ordered.map((i) => i.id);
    const from = ids.indexOf(sourceId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    setOrder(ids);
  };

  return (
    <div className="flex w-full items-center gap-1">
      <TabsList className={className}>
        {ordered.map(({ id, node }) => (
          <div
            key={id}
            draggable
            onDragStart={(e) => {
              setDraggingId(id);
              e.dataTransfer.effectAllowed = "move";
              try {
                e.dataTransfer.setData("text/plain", id);
              } catch {
                /* ignore */
              }
            }}
            onDragEnd={() => {
              setDraggingId(null);
              setOverId(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (overId !== id) setOverId(id);
            }}
            onDragLeave={() => setOverId((cur) => (cur === id ? null : cur))}
            onDrop={(e) => {
              e.preventDefault();
              handleDrop(id);
            }}
            className={cn(
              "group relative inline-flex cursor-grab items-center rounded-md transition-all active:cursor-grabbing",
              draggingId === id && "opacity-40",
              overId === id && draggingId && draggingId !== id && "ring-2 ring-primary/60"
            )}
          >
            <GripVertical className="pointer-events-none absolute left-0 top-1/2 h-3 w-3 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-40" />
            {node}
          </div>
        ))}
        {extras}
      </TabsList>

      {showReset && hasCustomOrder && (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                onClick={resetOrder}
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Restaurar ordem padrão das abas</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  );
}

export default ReorderableTabsList;
