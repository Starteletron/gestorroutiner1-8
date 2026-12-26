import type { CSSProperties } from "react";
import { useDraggable } from "@dnd-kit/core";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowRight, Car, Check, Droplets, FileText, Package, Phone, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import KanbanInvoiceActions from "./KanbanInvoiceActions";
import LavaJatoContractBadge from "@/components/lavajato/LavaJatoContractBadge";
import {
  deliveryLabel,
  formatBRL,
  getNextStatus,
  groupItemCount,
  groupPrimaryProduct,
  isEligibleForBatch,
  paymentLabel,
  type KanbanOrderGroup,
} from "./pedidos-kanban-utils";

interface PedidosKanbanCardProps {
  group: KanbanOrderGroup;
  productsMap: Record<string, any>;
  onOpen: (group: KanbanOrderGroup) => void;
  onAdvance: (group: KanbanOrderGroup) => void;
  canWrite: boolean;
  isDark: boolean;
  theme: any;
  accentColor: string;
  /** A empresa possui o módulo Lava-Jato ativo? */
  hasLavajato?: boolean;
  /** Modo de seleção em lote ativo */
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (group: KanbanOrderGroup) => void;
}

const originBadge = (group: KanbanOrderGroup, hasLavajato: boolean) => {
  if (group.origem === "fiscal_invoice") {
    return { label: "Nota fiscal", icon: FileText, color: "#ef4444" };
  }
  if (hasLavajato && (group.origem === "lavajato" || group.tipo_venda === "lava-jato")) {
    return { label: "Lava-Jato", icon: Droplets, color: "#0ea5e9" };
  }
  if (group.origem === "sale") {
    return { label: "PDV", icon: Store, color: "#8b5cf6" };
  }
  return { label: "Site", icon: Package, color: "#10b981" };
};

const PedidosKanbanCard = ({
  group,
  productsMap,
  onOpen,
  onAdvance,
  canWrite,
  isDark,
  theme,
  accentColor,
  hasLavajato = true,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}: PedidosKanbanCardProps) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `card:${group.key}`,
    data: { group },
    disabled: !canWrite || selectionMode || selected,
  });

  const firstItem = group.items[0];
  const product = firstItem?.product_id ? productsMap[firstItem.product_id] : null;
  const thumb = product?.image_url || product?.thumbnail || null;
  const isLavajato = group.origem === "lavajato" || group.tipo_venda === "lava-jato";
  // Fluxo fiscal: etapas legadas sem nota são tratadas como "pendente".
  const effectiveStatus =
    group.status === "nf_emitida" || group.status === "cancelado" ? group.status : "pendente";
  const next = getNextStatus(effectiveStatus, hasLavajato, isLavajato);
  const isEmitAction = next?.status === "nf_emitida";
  const itemCount = groupItemCount(group);
  const badge = originBadge(group, hasLavajato);
  const BadgeIcon = badge.icon;
  const isPdv = group.origem === "sale";
  const displayNumber = group.order_number || (group.lavajato_numero ? `LAV-${group.lavajato_numero}` : "—");
  const eligible = isEligibleForBatch(group);

  const style: CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    borderLeftColor: accentColor,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => (selectionMode && eligible ? onToggleSelect?.(group) : onOpen(group))}
      className={cn(
        "group relative rounded-lg border border-l-4 p-2.5 transition-all select-none",
        canWrite && !selectionMode ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        isDark
          ? "bg-white/[0.03] border-white/10 hover:bg-white/[0.06]"
          : "bg-white border-slate-200 hover:shadow-md",
        isDragging && "opacity-40",
        selected && (isDark ? "ring-2 ring-emerald-400/70" : "ring-2 ring-emerald-500/70"),
      )}
    >
      {/* Checkbox de seleção para emissão em lote — sempre visível em pedidos elegíveis */}
      {canWrite && eligible && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(group);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          title={selected ? "Desmarcar pedido" : "Selecionar pedido para emissão em lote"}
          aria-pressed={selected}
          className={cn(
            "absolute -top-2 -left-2 z-10 h-5 w-5 rounded-md border flex items-center justify-center transition-all",
            selected
              ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
              : selectionMode
                ? isDark
                  ? "bg-slate-900 border-white/30 text-transparent hover:border-emerald-400"
                  : "bg-white border-slate-300 text-transparent hover:border-emerald-500"
                : isDark
                  ? "bg-slate-900/90 border-white/20 text-transparent opacity-70 hover:opacity-100 hover:border-emerald-400"
                  : "bg-white/90 border-slate-300 text-transparent opacity-70 hover:opacity-100 hover:border-emerald-500",
          )}
        >
          <Check className="h-3 w-3" />
        </button>
      )}

      {/* Topo: origem + número + data/hora */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded shrink-0"
            style={{ backgroundColor: `${badge.color}22`, color: badge.color }}
          >
            <BadgeIcon className="h-2.5 w-2.5" />
            {badge.label}
          </span>
          <span className={cn("font-mono text-[11px] font-semibold truncate", theme.textPrimary)}>
            #{displayNumber}
          </span>
        </div>
        <span className={cn("text-[10px] shrink-0", theme.textSecondary)}>
          {format(new Date(group.date), "dd/MM/yy HH:mm", { locale: ptBR })}
        </span>
      </div>

      {/* Badge de situação da nota fiscal — clicável quando emitida */}
      <div className="mb-1.5">
        <KanbanInvoiceActions group={group} isDark={isDark} theme={theme} onOpen={onOpen} />
      </div>

      {/* Placa (Lava-Jato) — oculta em empresas sem o módulo */}
      {hasLavajato && isLavajato && (group.placa || group.contract_id) && (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          {group.placa && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider",
                isDark
                  ? "border-sky-400/30 bg-sky-400/10 text-sky-300"
                  : "border-sky-300 bg-sky-50 text-sky-700",
              )}
            >
              <Car className="h-3 w-3" />
              {group.placa}
            </span>
          )}
          {group.contract_id && (
            <LavaJatoContractBadge
              contractId={group.contract_id}
              contractName={[group.contract_number, group.contract_title].filter(Boolean).join(" · ") || null}
              showName={false}
            />
          )}
        </div>
      )}

      {/* Contrato comercial: o nome do contrato é a informação principal do cartão */}
      {group.contract_id && (
        <div className="mb-1.5 flex flex-col gap-1">
          <span
            className={cn(
              "inline-flex items-start gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold max-w-full text-left leading-tight",
              isDark
                ? "border-violet-400/30 bg-violet-400/10 text-violet-200"
                : "border-violet-300 bg-violet-50 text-violet-700",
            )}
            title={`Contrato ${group.contract_number || ""}${group.contract_title ? ` · ${group.contract_title}` : ""}${group.issuer_company_name ? ` — NF emitida por ${group.issuer_company_name}` : ""}`}
          >
            <FileText className="mt-0.5 h-2.5 w-2.5 shrink-0" />
            <span className="break-words">
              {group.contract_number ? `Contrato ${group.contract_number}` : "Contrato"}
              {group.contract_title ? ` · ${group.contract_title}` : ""}
            </span>
          </span>
          {group.issuer_company_name && (
            <span
              className={cn("text-[10px] truncate", theme.textSecondary)}
              title={`NF emitida por ${group.issuer_company_name}`}
            >
              NF por {group.issuer_company_name}
            </span>
          )}
        </div>
      )}

      {/* Corpo: miniatura + produto + cliente */}
      <div className="flex items-start gap-2">
        <div
          className={cn(
            "h-10 w-10 shrink-0 rounded-md overflow-hidden flex items-center justify-center border",
            isDark ? "bg-white/5 border-white/10" : "bg-slate-100 border-slate-200",
          )}
        >
          {thumb ? (
            <img src={thumb} alt={groupPrimaryProduct(group)} className="h-full w-full object-cover" />
          ) : hasLavajato && isLavajato ? (
            <Droplets className={cn("h-4 w-4", theme.textMuted)} />
          ) : (
            <Package className={cn("h-4 w-4", theme.textMuted)} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("text-xs font-medium truncate", theme.textPrimary)} title={groupPrimaryProduct(group)}>
            {groupPrimaryProduct(group)}
          </p>
          {group.contract_id ? (
            <>
              <p
                className={cn("text-xs font-bold truncate mt-0.5", theme.textPrimary)}
                title={group.contract_title || group.contract_number || "Contrato"}
              >
                {group.contract_title || (group.contract_number ? `Contrato ${group.contract_number}` : "Contrato")}
              </p>
              <p
                className={cn("text-[10px] truncate", theme.textSecondary)}
                title={group.customer?.nome || ""}
              >
                Cliente: {group.customer?.nome || "não informado"}
              </p>
            </>
          ) : (
            <p className={cn("text-xs font-bold truncate mt-0.5", theme.textPrimary)} title={group.customer?.nome || ""}>
              {group.customer?.nome || "Cliente não informado"}
            </p>
          )}
          {group.customer?.telefone && (
            <p className={cn("text-[10px] flex items-center gap-1 truncate", theme.textSecondary)}>
              <Phone className="h-2.5 w-2.5 shrink-0" />
              {group.customer.telefone}
            </p>
          )}
        </div>
      </div>

      {/* Rodapé: valor + pagamento + entrega */}
      <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
        <span className={cn("text-sm font-bold", theme.textPrimary)}>{formatBRL(group.totalPrice)}</span>
        <div className="flex items-center gap-1 flex-wrap">
          <span
            className={cn(
              "text-[10px] px-1.5 py-0.5 rounded border",
              isDark ? "bg-white/5 border-white/10 text-white/70" : "bg-slate-100 border-slate-200 text-slate-600",
            )}
          >
            {paymentLabel(group.forma_pagamento)}
          </span>
          {!isPdv && !isLavajato && (
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.5 rounded border",
                isDark ? "bg-white/5 border-white/10 text-white/70" : "bg-slate-100 border-slate-200 text-slate-600",
              )}
            >
              {deliveryLabel(group.forma_entrega)}
            </span>
          )}
          {hasLavajato && isLavajato && (
            <span
              className={cn(
                "text-[10px] px-1.5 py-0.5 rounded border",
                isDark ? "bg-white/5 border-white/10 text-white/70" : "bg-slate-100 border-slate-200 text-slate-600",
              )}
            >
              📦 Retirada
            </span>
          )}
        </div>
      </div>

      {/* Ação rápida: emitir nota fiscal (fluxo fiscal) */}
      {canWrite && next && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAdvance(group);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            "mt-2 w-full flex items-center justify-center gap-1 rounded-md border px-2 py-2 sm:py-1.5 text-[11px] font-semibold transition-colors",
            isEmitAction
              ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
              : isDark
                ? "border-white/10 bg-white/5 text-white/80 hover:bg-white/10"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100",
          )}
        >
          {isEmitAction && <FileText className="h-3 w-3" />}
          {next.label}
          {!isEmitAction && <ArrowRight className="h-3 w-3" />}
        </button>
      )}

      {itemCount > 1 && group.items.length === 1 && (
        <p className={cn("mt-1 text-[10px]", theme.textMuted)}>{itemCount} unidades</p>
      )}
    </div>
  );
};

export default PedidosKanbanCard;
