import { useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import PedidosKanbanCard from "./PedidosKanbanCard";
import {
  formatBRL,
  getKanbanColumns,
  getNextStatus,
  type KanbanOrderGroup,
  type KanbanStatus,
} from "./pedidos-kanban-utils";

interface PedidosKanbanBoardProps {
  groups: KanbanOrderGroup[];
  productsMap: Record<string, any>;
  onOpen: (group: KanbanOrderGroup) => void;
  onMove: (group: KanbanOrderGroup, status: KanbanStatus) => void;
  canWrite: boolean;
  isDark: boolean;
  theme: any;
  /** A empresa possui o módulo Lava-Jato ativo? */
  hasLavajato?: boolean;
  selectionMode?: boolean;
  selectedKeys?: string[];
  onToggleSelect?: (group: KanbanOrderGroup) => void;
}

interface KanbanColumnProps {
  status: KanbanStatus;
  label: string;
  hint: string;
  color: string;
  icon: any;
  groups: KanbanOrderGroup[];
  productsMap: Record<string, any>;
  onOpen: (group: KanbanOrderGroup) => void;
  onAdvance: (group: KanbanOrderGroup) => void;
  canWrite: boolean;
  isDark: boolean;
  theme: any;
  hasLavajato: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  selectionMode?: boolean;
  selectedKeys?: string[];
  onToggleSelect?: (group: KanbanOrderGroup) => void;
}

const KanbanColumn = ({
  status,
  label,
  hint,
  color,
  icon: Icon,
  groups,
  productsMap,
  onOpen,
  onAdvance,
  canWrite,
  isDark,
  theme,
  hasLavajato,
  collapsed,
  onToggleCollapse,
  selectionMode = false,
  selectedKeys = [],
  onToggleSelect,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: status, disabled: !canWrite || selectionMode });
  const total = useMemo(() => groups.reduce((sum, g) => sum + g.totalPrice, 0), [groups]);
  const isInvoiceColumn = status === "nf_emitida";

  return (
    <div
      ref={setNodeRef}
      data-kanban-column={status}
      className={cn(
        "w-[280px] sm:w-[290px] shrink-0 snap-start rounded-xl border flex flex-col transition-colors",
        isDark ? "bg-white/[0.02] border-white/10" : "bg-slate-50 border-slate-200",
        isInvoiceColumn &&
          (isDark
            ? "border-emerald-400/40 bg-emerald-400/[0.04]"
            : "border-emerald-300 bg-emerald-50/60"),
        isOver &&
          (isInvoiceColumn
            ? isDark
              ? "ring-2 ring-emerald-400/70 bg-emerald-400/10"
              : "ring-2 ring-emerald-500/70 bg-emerald-100/70"
            : isDark
              ? "ring-2 ring-white/30 bg-white/[0.05]"
              : "ring-2 ring-slate-400 bg-slate-100"),
      )}
    >
      {/* Cabeçalho da coluna */}
      <div
        className={cn(
          "px-3 py-2.5 border-b flex items-start justify-between gap-2",
          isDark ? "border-white/10" : "border-slate-200",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <Icon className="h-3.5 w-3.5 shrink-0" style={{ color }} />
            <span className={cn("text-xs font-semibold truncate", theme.textPrimary)}>{label}</span>
            <span
              className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
              style={{ backgroundColor: `${color}22`, color }}
            >
              {groups.length}
            </span>
          </div>
          <p className={cn("text-[10px] mt-1 truncate", theme.textSecondary)} title={hint}>
            {hint}
          </p>
          {isInvoiceColumn && (
            <p className={cn("text-[10px] mt-1 font-medium", isDark ? "text-emerald-300" : "text-emerald-700")}>
              Solte um pedido aqui para emitir a nota fiscal
            </p>
          )}
          {status === "pendente" && (
            <p className={cn("text-[10px] mt-1 font-medium", isDark ? "text-amber-300" : "text-amber-700")}>
              Sem nota fiscal autorizada
            </p>
          )}
          <p className={cn("text-[11px] font-semibold mt-1", theme.textPrimary)}>{formatBRL(total)}</p>
        </div>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className={cn("p-1 rounded hover:bg-white/10 shrink-0", theme.textSecondary)}
            title={collapsed ? "Expandir coluna" : "Recolher coluna"}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        )}
      </div>

      {/* Corpo com rolagem vertical independente */}
      {!collapsed && (
        <div className="p-2 space-y-2 max-h-[calc(100vh-280px)] overflow-y-auto">
          {groups.length === 0 ? (
            <p className={cn("text-[11px] text-center py-6", theme.textMuted)}>Nenhum pedido nesta etapa</p>
          ) : (
            groups.map((group) => (
              <PedidosKanbanCard
                key={group.key}
                group={group}
                productsMap={productsMap}
                onOpen={onOpen}
                onAdvance={onAdvance}
                canWrite={canWrite}
                isDark={isDark}
                theme={theme}
                accentColor={color}
                hasLavajato={hasLavajato}
                selectionMode={selectionMode}
                selected={selectedKeys.includes(group.key)}
                onToggleSelect={onToggleSelect}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};

const PedidosKanbanBoard = ({
  groups,
  productsMap,
  onOpen,
  onMove,
  canWrite,
  isDark,
  theme,
  hasLavajato = true,
  selectionMode = false,
  selectedKeys = [],
  onToggleSelect,
}: PedidosKanbanBoardProps) => {
  const [activeGroup, setActiveGroup] = useState<KanbanOrderGroup | null>(null);
  const [cancelCollapsed, setCancelCollapsed] = useState(false);
  const [activeColumn, setActiveColumn] = useState<KanbanStatus>("pendente");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const columns = useMemo(() => getKanbanColumns(hasLavajato), [hasLavajato]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const byStatus = useMemo(() => {
    const map: Record<KanbanStatus, KanbanOrderGroup[]> = {
      pendente: [],
      confirmado: [],
      nf_emitida: [],
      em_preparacao: [],
      enviado: [],
      entregue: [],
      cancelado: [],
    };
    groups.forEach((group) => {
      // Fluxo fiscal: qualquer etapa legada sem nota cai em "Pendentes".
      const bucket: KanbanStatus =
        group.status === "nf_emitida" || group.status === "cancelado" ? group.status : "pendente";
      map[bucket].push(group);
    });
    return map;
  }, [groups]);

  const handleDragStart = (event: DragStartEvent) => {
    const group = event.active.data.current?.group as KanbanOrderGroup | undefined;
    setActiveGroup(group || null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveGroup(null);
    const group = event.active.data.current?.group as KanbanOrderGroup | undefined;
    const overId = event.over?.id;
    if (!group || !overId) return;
    const target = String(overId) as KanbanStatus;
    if (target === group.status) return;
    onMove(group, target);
  };

  const handleAdvance = (group: KanbanOrderGroup) => {
    const isLavajatoOrder = group.origem === "lavajato" || group.tipo_venda === "lava-jato";
    const next = getNextStatus(group.status, hasLavajato, isLavajatoOrder);
    if (!next) return;
    // "Emitir NF": o pai intercepta e abre o diálogo fiscal (NF-e ou NFS-e).
    onMove(group, next.status);
  };

  /** Rola o quadro até a coluna escolhida no navegador mobile. */
  const focusColumn = (status: KanbanStatus) => {
    setActiveColumn(status);
    const container = scrollRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`[data-kanban-column="${status}"]`);
    if (target) {
      container.scrollTo({ left: target.offsetLeft - 8, behavior: "smooth" });
    }
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      {/* Navegador de colunas no mobile */}
      <div className="sm:hidden -mx-1 mb-2 overflow-x-auto pb-1">
        <div className="flex items-center gap-1.5 px-1 w-max">
          {columns.map((column) => {
            const count = byStatus[column.key].length;
            const active = activeColumn === column.key;
            return (
              <button
                key={column.key}
                type="button"
                onClick={() => focusColumn(column.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-[11px] font-semibold whitespace-nowrap transition-colors",
                  active
                    ? isDark
                      ? "bg-white/15 border-white/25 text-white"
                      : "bg-slate-900 border-slate-900 text-white"
                    : isDark
                      ? "bg-white/[0.03] border-white/10 text-white/70"
                      : "bg-white border-slate-200 text-slate-600",
                )}
              >
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: column.color }} />
                {column.label}
                <span
                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                  style={{ backgroundColor: `${column.color}22`, color: column.color }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-3 overflow-x-auto pb-4 snap-x snap-mandatory sm:snap-none scroll-smooth scrollbar-visible"
      >
        {columns.map((column) => (
          <KanbanColumn
            key={column.key}
            status={column.key}
            label={column.label}
            hint={column.hint}
            color={column.color}
            icon={column.icon}
            groups={byStatus[column.key]}
            productsMap={productsMap}
            onOpen={onOpen}
            onAdvance={handleAdvance}
            canWrite={canWrite}
            isDark={isDark}
            theme={theme}
            hasLavajato={hasLavajato}
            collapsed={column.key === "cancelado" ? cancelCollapsed : undefined}
            onToggleCollapse={column.key === "cancelado" ? () => setCancelCollapsed((v) => !v) : undefined}
            selectionMode={selectionMode}
            selectedKeys={selectedKeys}
            onToggleSelect={onToggleSelect}
          />
        ))}
      </div>

      <DragOverlay>
        {activeGroup ? (
          <div className="w-[270px] rotate-2 opacity-90">
            <PedidosKanbanCard
              group={activeGroup}
              productsMap={productsMap}
              onOpen={() => {}}
              onAdvance={() => {}}
              canWrite={false}
              isDark={isDark}
              theme={theme}
              accentColor="#94a3b8"
              hasLavajato={hasLavajato}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};

export default PedidosKanbanBoard;
