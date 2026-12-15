import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ClipboardList, FileCheck, Package, FileText, Truck, PackageCheck, Receipt, ExternalLink, Download, Printer, Search, X, BarChart3, DollarSign, FileSpreadsheet, ChevronDown, ChevronRight } from "lucide-react";
import { OrderDetailView } from "@/pages/cliente/pdv/PDVPedidosSite";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import PickupOrderDialog, {
  type PickupDialogStep,
  type PickupOrderDialogGroup,
} from "./PickupOrderDialog";

const STATUS_PRIORITY: Record<string, number> = {
  pendente: 0,
  confirmado: 1,
  nf_emitida: 2,
  em_preparacao: 3,
  enviado: 4,
  entregue: 5,
};

const getOrderStatusLabel = (status: string) => {
  const labels: Record<string, string> = {
    pendente: "Pendente",
    confirmado: "Confirmado",
    nf_emitida: "NF Emitida",
    em_preparacao: "Em Preparação",
    enviado: "Enviado",
    entregue: "Entregue",
  };
  return labels[status] || status;
};

const extractOrderNumbers = (notes: string | null | undefined) => {
  return Array.from(new Set((notes?.match(/#\d+/g) || []).map((match) => match.replace("#", ""))));
};

const groupPickupOrders = (orders: any[]): PickupOrderDialogGroup[] => {
  const grouped = new Map<string, PickupOrderDialogGroup & { status: string }>();

  orders.forEach((order) => {
    const key = order.order_number || order.id;
    const existing = grouped.get(key);

    if (!existing) {
      grouped.set(key, {
        order_number: order.order_number || null,
        customer: order.pdv_customers || null,
        items: [order],
        total: Number(order.preco_total || 0),
        forma_pagamento: order.forma_pagamento,
        forma_entrega: order.forma_entrega,
        created_at: order.created_at,
        status: order.status,
        comprovante_url: order.comprovante_url,
        observacao: order.observacao,
      });
      return;
    }

    existing.items.push(order);
    existing.total += Number(order.preco_total || 0);

    const currentPriority = STATUS_PRIORITY[existing.status] ?? 0;
    const nextPriority = STATUS_PRIORITY[order.status] ?? 0;
    if (nextPriority > currentPriority) {
      existing.status = order.status;
    }
  });

  return Array.from(grouped.values())
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map(({ status: _status, ...group }) => group);
};

const PickupAuthorizationTab = () => {
  const { selectedCompany } = useClient();
  const { theme, isDark } = useClientThemeClasses();
  const companyId = selectedCompany?.id;

  const [selectedGroup, setSelectedGroup] = useState<PickupOrderDialogGroup | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogStep, setDialogStep] = useState<PickupDialogStep>("form");
  const [selectedOrderGroup, setSelectedOrderGroup] = useState<any | null>(null);

  const { data: pickupOrders = [], isLoading: isLoadingOrders } = useQuery({
    queryKey: ["pickup-authorizations-pending", companyId],
    queryFn: async () => {
      if (!companyId) return [];

      const { data, error } = await supabase
        .from("store_orders")
        .select(
          "id, order_number, produto_nome, preco_total, preco_unitario, quantidade, product_id, created_at, customer_id, forma_entrega, forma_pagamento, status, retirada_ordem_criada, retirada_recebedor_nome, retirada_recebedor_cpf, retirada_recebedor_rg, retirada_veiculo_placa, retirada_veiculo_modelo, retirada_veiculo_cor, retirada_dados_preenchidos_em, company_id, comprovante_url, nota_fiscal_url, observacao, pdv_customers(nome, telefone, email, cpf_cnpj)"
        )
        .eq("company_id", companyId)
        .eq("forma_entrega", "retirada")
        .in("status", ["nf_emitida", "enviado", "entregue", "em_preparacao"])
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  const { data: allProductsMap = {} } = useQuery({
    queryKey: ["all-pickup-products", pickupOrders],
    queryFn: async () => {
      if (!pickupOrders || pickupOrders.length === 0) return {};
      const productIds = [...new Set(pickupOrders.map((o: any) => o.product_id).filter(Boolean))];
      if (productIds.length === 0) return {};
      const { data: products } = await supabase
        .from("products")
        .select("id, name, sku, image_url, price")
        .in("id", productIds);
      const { data: images } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .in("product_id", productIds);

      const map: Record<string, any> = {};
      (products || []).forEach((p: any) => {
        const productImages = (images || []).filter((i: any) => i.product_id === p.id);
        map[p.id] = {
          ...p,
          thumbnail: productImages[0]?.image_url || p.image_url || null,
          all_images: productImages.map((i: any) => i.image_url),
        };
      });
      return map;
    },
    enabled: !!pickupOrders && pickupOrders.length > 0,
  });

  const groups = useMemo(() => groupPickupOrders(pickupOrders), [pickupOrders]);

  const orderNumbers = useMemo(
    () =>
      Array.from(
        new Set(groups.map((group) => group.order_number).filter((orderNumber): orderNumber is string => Boolean(orderNumber)))
      ),
    [groups]
  );

  const { data: deliveryStatusByOrder = {}, isLoading: isLoadingDeliveryStatus } = useQuery<
    Record<string, { hasSignedTerm: boolean; signedTermUrl: string | null }>
  >({
    queryKey: ["warehouse-pickup-delivery-status", companyId, orderNumbers],
    queryFn: async () => {
      if (!companyId || orderNumbers.length === 0) return {};

      const salesFilter = orderNumbers.map((orderNumber) => `notes.ilike.*#${orderNumber}*`).join(",");
      const { data: sales, error: salesError } = await supabase
        .from("sales")
        .select("id, notes")
        .eq("company_id", companyId)
        .eq("tipo_venda", "site")
        .or(salesFilter);

      if (salesError) throw salesError;

      const orderNumberSet = new Set(orderNumbers);
      const salesByOrder: Record<string, string[]> = {};

      (sales || []).forEach((sale: any) => {
        extractOrderNumbers(sale.notes).forEach((orderNumber) => {
          if (!orderNumberSet.has(orderNumber)) return;
          if (!salesByOrder[orderNumber]) salesByOrder[orderNumber] = [];
          salesByOrder[orderNumber].push(sale.id);
        });
      });

      const saleIds = Array.from(new Set(Object.values(salesByOrder).flat()));
      if (saleIds.length === 0) return {};

      const { data: deliveries, error: deliveryError } = await supabase
        .from("pdv_deliveries")
        .select("sale_id, retirada_termo_assinado_url, retirada_recebedor_nome")
        .in("sale_id", saleIds);

      if (deliveryError) throw deliveryError;

      const result: Record<string, { hasSignedTerm: boolean; signedTermUrl: string | null }> = {};

      orderNumbers.forEach((orderNumber) => {
        const linkedSaleIds = new Set(salesByOrder[orderNumber] || []);
        const linkedDeliveries = (deliveries || []).filter((delivery: any) => linkedSaleIds.has(delivery.sale_id));
        const signed = linkedDeliveries.find(
          (delivery: any) => Boolean(delivery.retirada_recebedor_nome) && Boolean(delivery.retirada_termo_assinado_url)
        );

        result[orderNumber] = {
          hasSignedTerm: Boolean(signed),
          signedTermUrl: signed?.retirada_termo_assinado_url || linkedDeliveries.find((d: any) => d.retirada_termo_assinado_url)?.retirada_termo_assinado_url || null,
        };
      });

      return result;
    },
    enabled: !!companyId && orderNumbers.length > 0,
  });

  const baseActionableGroups = useMemo(() => {
    return groups.filter((group) => {
      // Don't show cancelled orders
      const isCancelled = group.items.some(item => item.status === "cancelado");
      if (isCancelled) return false;
      
      return true;
    });
  }, [groups]);


  // NF Expeditions: products dispatched via Expedição de NF
  const { data: nfExpeditions = [] } = useQuery({
    queryKey: ["pickup-tab-nf-expeditions", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("warehouse_expeditions")
        .select("id, numero_nota, valor_nota, status, observacao, created_at, termo_gerado_url, nota_fiscal_url, termo_autorizacao_url, termos_autorizacao_urls, fotos, created_by")
        .eq("company_id", companyId)
        .in("status", ["expedido", "concluido"])
        // Somente expedições que possuem termo de autorização de retirada
        .not("termo_autorizacao_url", "is", null)
        .neq("termo_autorizacao_url", "")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];

    },
    enabled: !!companyId,
  });

  const nfExpeditionIds = useMemo(() => nfExpeditions.map((e: any) => e.id), [nfExpeditions]);
  const creatorIds = useMemo(() => Array.from(new Set(nfExpeditions.map((e: any) => e.created_by).filter(Boolean))), [nfExpeditions]);

  const { data: creatorsMap = {} } = useQuery<Record<string, string>>({
    queryKey: ["pickup-tab-creators", creatorIds],
    queryFn: async () => {
      if (creatorIds.length === 0) return {};
      const { data, error } = await supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", creatorIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data || []).forEach((p: any) => { map[p.id] = p.display_name; });
      return map;
    },
    enabled: creatorIds.length > 0,
  });
  const { data: nfExpeditionItems = [] } = useQuery({
    queryKey: ["pickup-tab-nf-expedition-items", nfExpeditionIds],
    queryFn: async () => {
      if (nfExpeditionIds.length === 0) return [];
      const { data, error } = await supabase
        .from("warehouse_expedition_items")
        .select("id, expedition_id, product_name, quantity, serial_number_ids")
        .in("expedition_id", nfExpeditionIds);
      if (error) throw error;
      return data || [];
    },
    enabled: nfExpeditionIds.length > 0,
  });

  const allSnIds = useMemo(() => {
    const ids = new Set<string>();
    nfExpeditionItems.forEach((item: any) => {
      (item.serial_number_ids || []).forEach((id: string) => ids.add(id));
    });
    return Array.from(ids);
  }, [nfExpeditionItems]);

  const { data: snMap = {} } = useQuery<Record<string, string>>({
    queryKey: ["pickup-tab-nf-sns", allSnIds],
    queryFn: async () => {
      if (allSnIds.length === 0) return {};
      const { data, error } = await supabase
        .from("product_serial_numbers")
        .select("id, serial_number")
        .in("id", allSnIds);
      if (error) throw error;
      const map: Record<string, string> = {};
      (data || []).forEach((s: any) => { map[s.id] = s.serial_number; });
      return map;
    },
    enabled: allSnIds.length > 0,
  });

  const nfItemsByExpedition = useMemo(() => {
    const map: Record<string, any[]> = {};
    nfExpeditionItems.forEach((item: any) => {
      if (!map[item.expedition_id]) map[item.expedition_id] = [];
      map[item.expedition_id].push(item);
    });
    return map;
  }, [nfExpeditionItems]);

  const [nfSearch, setNfSearch] = usePersistentFilter("PickupAuthorizationTab:nfSearch", "");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");
  const [expandedNfId, setExpandedNfId] = useState<string | null>(null);

  const filteredNfExpeditions = useMemo(() => {
    const term = nfSearch.toLowerCase().trim();
    return nfExpeditions.filter((exp: any) => {
      const dt = new Date(exp.created_at);

      // Date range filter
      if (dateFrom) {
        const from = new Date(`${dateFrom}T00:00:00`);
        if (dt < from) return false;
      }
      if (dateTo) {
        const to = new Date(`${dateTo}T23:59:59`);
        if (dt > to) return false;
      }

      // Time-of-day filter (applied to each entry's time component)
      if (timeFrom || timeTo) {
        const minutes = dt.getHours() * 60 + dt.getMinutes();
        if (timeFrom) {
          const [fh, fm] = timeFrom.split(":").map(Number);
          if (minutes < fh * 60 + fm) return false;
        }
        if (timeTo) {
          const [th, tm] = timeTo.split(":").map(Number);
          if (minutes > th * 60 + tm) return false;
        }
      }

      // Text search
      if (term) {
        const items = nfItemsByExpedition[exp.id] || [];
        const dateStr = format(dt, "dd/MM/yyyy HH:mm");
        const haystack = [
          exp.numero_nota || "",
          exp.observacao || "",
          exp.status || "",
          String(exp.valor_nota || ""),
          dateStr,
          ...items.map((i: any) => i.product_name || ""),
          ...items.flatMap((i: any) => (i.serial_number_ids || []).map((id: string) => snMap[id] || "")),
        ].join(" ").toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      return true;
    });
  }, [nfExpeditions, nfSearch, nfItemsByExpedition, snMap, dateFrom, dateTo, timeFrom, timeTo]);

  const actionableGroups = useMemo(() => {
    const term = nfSearch.toLowerCase().trim();
    return baseActionableGroups.filter((group: any) => {
      const dt = new Date(group.created_at);

      if (dateFrom) {
        const from = new Date(`${dateFrom}T00:00:00`);
        if (dt < from) return false;
      }
      if (dateTo) {
        const to = new Date(`${dateTo}T23:59:59`);
        if (dt > to) return false;
      }

      if (timeFrom || timeTo) {
        const minutes = dt.getHours() * 60 + dt.getMinutes();
        if (timeFrom) {
          const [fh, fm] = timeFrom.split(":").map(Number);
          if (minutes < fh * 60 + fm) return false;
        }
        if (timeTo) {
          const [th, tm] = timeTo.split(":").map(Number);
          if (minutes > th * 60 + tm) return false;
        }
      }

      if (term) {
        const dateStr = format(dt, "dd/MM/yyyy HH:mm");
        const haystack = [
          group.order_number || "",
          group.customer?.nome || "",
          String(group.total || ""),
          dateStr,
          ...group.items.map((i: any) => i.produto_nome || ""),
          ...group.items.flatMap((i: any) => (i.serial_numbers || []).map((sn: any) => sn?.serial_number || sn || "")),
        ].join(" ").toLowerCase();
        if (!haystack.includes(term)) return false;
      }

      return true;
    });
  }, [baseActionableGroups, nfSearch, dateFrom, dateTo, timeFrom, timeTo]);

  const hasFilter = nfSearch || dateFrom || dateTo || timeFrom || timeTo;
  const clearFilters = () => {
    setNfSearch(""); setDateFrom(""); setDateTo(""); setTimeFrom(""); setTimeTo("");
  };

  // === Report stats ===
  const reportStats = useMemo(() => {
    const totalRetiradas = filteredNfExpeditions.length;
    const totalValor = filteredNfExpeditions.reduce((s: number, e: any) => s + Number(e.valor_nota || 0), 0);
    const totalItens = filteredNfExpeditions.reduce((s: number, e: any) => {
      const items = nfItemsByExpedition[e.id] || [];
      return s + items.reduce((q: number, i: any) => q + Number(i.quantity || 0), 0);
    }, 0);
    const concluidas = filteredNfExpeditions.filter((e: any) => e.status === "concluido").length;
    const pendingAuth = actionableGroups.length;
    return { totalRetiradas, totalValor, totalItens, concluidas, pendingAuth };
  }, [filteredNfExpeditions, nfItemsByExpedition, actionableGroups]);

  const exportCSV = () => {
    const rows: string[][] = [
      ["NF", "Status", "Valor", "Data", "Hora", "Separado por", "Produto", "Qtd", "Seriais", "Observação"],
    ];
    filteredNfExpeditions.forEach((exp: any) => {
      const items = nfItemsByExpedition[exp.id] || [];
      const dt = new Date(exp.created_at);
      const date = format(dt, "dd/MM/yyyy");
      const time = format(dt, "HH:mm:ss");
      const creator = creatorsMap[exp.created_by] || "";
      if (items.length === 0) {
        rows.push([exp.numero_nota || "", exp.status, String(exp.valor_nota || 0), date, time, creator, "", "", "", exp.observacao || ""]);
      } else {
        items.forEach((it: any) => {
          const sns = (it.serial_number_ids || []).map((id: string) => snMap[id]).filter(Boolean).join("; ");
          rows.push([exp.numero_nota || "", exp.status, String(exp.valor_nota || 0), date, time, creator, it.product_name || "", String(it.quantity || 0), sns, exp.observacao || ""]);
        });
      }
    });
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `retiradas_${format(new Date(), "yyyy-MM-dd_HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return;
    const companyName = selectedCompany?.razao_social || selectedCompany?.nome_fantasia || "";
    const rangeText = (dateFrom || dateTo) ? `${dateFrom || "..."} a ${dateTo || "..."}` : "Todos os períodos";
    const rows = filteredNfExpeditions.map((exp: any) => {
      const items = nfItemsByExpedition[exp.id] || [];
      const dt = new Date(exp.created_at);
      const itemsHtml = items.map((it: any) => {
        const sns = (it.serial_number_ids || []).map((id: string) => snMap[id]).filter(Boolean).join(", ");
        return `<tr><td>${it.product_name || ""}</td><td style="text-align:right">${it.quantity || 0}</td><td style="font-family:monospace;font-size:11px">${sns}</td></tr>`;
      }).join("") || `<tr><td colspan="3" style="font-style:italic;color:#888">Sem produtos</td></tr>`;
      return `
        <div style="margin-bottom:18px;border:1px solid #ddd;border-radius:8px;padding:12px;page-break-inside:avoid">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px">
            <strong>NF #${exp.numero_nota || "—"}</strong>
            <span>${exp.status === "concluido" ? "✓ Concluído" : "Expedido"} · R$ ${Number(exp.valor_nota || 0).toFixed(2)}</span>
            <span>${format(dt, "dd/MM/yyyy HH:mm")}</span>
          </div>
          ${creatorsMap[exp.created_by] ? `<div style="font-size:11px;color:#666;margin-bottom:6px">Separado por: ${creatorsMap[exp.created_by]}</div>` : ""}
          <table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="background:#f5f5f5"><th style="text-align:left;padding:4px">Produto</th><th style="text-align:right;padding:4px">Qtd</th><th style="text-align:left;padding:4px">Seriais</th></tr></thead>
            <tbody>${itemsHtml}</tbody>
          </table>
          ${exp.observacao ? `<div style="font-size:11px;color:#666;margin-top:6px;font-style:italic">Obs: ${exp.observacao}</div>` : ""}
        </div>`;
    }).join("");
    w.document.write(`<!doctype html><html><head><title>Relatório de Retiradas</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}
      h1{font-size:18px;margin:0 0 4px}.muted{color:#666;font-size:12px}
      .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:16px 0}
      .kpi{border:1px solid #e5e5e5;border-radius:8px;padding:10px}
      .kpi b{display:block;font-size:18px}.kpi span{font-size:11px;color:#666;text-transform:uppercase}
      </style></head><body>
      <h1>Relatório de Retiradas</h1>
      <div class="muted">${companyName} · ${rangeText} · Gerado em ${format(new Date(), "dd/MM/yyyy HH:mm")}</div>
      <div class="kpis">
        <div class="kpi"><span>Retiradas</span><b>${reportStats.totalRetiradas}</b></div>
        <div class="kpi"><span>Itens</span><b>${reportStats.totalItens}</b></div>
        <div class="kpi"><span>Valor total</span><b>R$ ${reportStats.totalValor.toFixed(2)}</b></div>
        <div class="kpi"><span>Concluídas</span><b>${reportStats.concluidas}</b></div>
      </div>
      ${rows || '<p class="muted">Nenhum registro</p>'}
      <script>window.onload=()=>window.print()</script>
      </body></html>`);
    w.document.close();
  };

  const handleOpenDialog = (group: PickupOrderDialogGroup) => {
    const pickupOrderCreated = group.items.some((item: any) => item.retirada_ordem_criada);
    const needsSignedTerm = pickupOrderCreated && (!group.order_number || !deliveryStatusByOrder[group.order_number]?.hasSignedTerm);

    setSelectedGroup(group);
    setDialogStep(needsSignedTerm ? "upload" : "form");
    setDialogOpen(true);
  };

  const handleDialogOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setSelectedGroup(null);
      setDialogStep("form");
    }
  };

  if (selectedOrderGroup) {
    return (
      <OrderDetailView
        group={selectedOrderGroup}
        effectiveStatus={selectedOrderGroup.status}
        onBack={() => setSelectedOrderGroup(null)}
        productsMap={allProductsMap}
        company={selectedCompany}
      />
    );
  }

  return (
    <>
      <div className="space-y-4">
        {/* Header: KPIs + Report actions */}
        <div className={cn("rounded-xl border p-3", isDark ? "bg-white/[0.02] border-white/10" : "bg-white border-slate-200")}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className={cn("h-4 w-4", theme.textPrimary)} />
              <h3 className={cn("text-sm font-semibold", theme.textPrimary)}>Painel de Retiradas</h3>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={exportCSV} disabled={filteredNfExpeditions.length === 0}
                className={cn("h-8 gap-2 text-xs", isDark ? "bg-emerald-500/10 border-white/15 text-emerald-300 hover:bg-emerald-500/20" : "bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100")}>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Exportar CSV
              </Button>
              <Button size="sm" variant="outline" onClick={printReport} disabled={filteredNfExpeditions.length === 0}
                className={cn("h-8 gap-2 text-xs", isDark ? "bg-blue-500/10 border-white/15 text-blue-300 hover:bg-blue-500/20" : "bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100")}>
                <Printer className="h-3.5 w-3.5" /> Imprimir / PDF
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {[
              { label: "Aguardando autorização", value: reportStats.pendingAuth, icon: ClipboardList, color: "text-amber-400" },
              { label: "Retiradas no período", value: reportStats.totalRetiradas, icon: PackageCheck, color: "text-blue-400" },
              { label: "Concluídas", value: reportStats.concluidas, icon: FileCheck, color: "text-emerald-400" },
              { label: "Itens entregues", value: reportStats.totalItens, icon: Package, color: "text-violet-400" },
              { label: "Valor total", value: `R$ ${reportStats.totalValor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, icon: DollarSign, color: "text-emerald-400" },
            ].map((kpi) => (
              <div key={kpi.label} className={cn("rounded-lg p-2.5 border", isDark ? "bg-white/[0.02] border-white/10" : "bg-slate-50 border-slate-200")}>
                <div className="flex items-center gap-1.5 mb-1">
                  <kpi.icon className={cn("h-3 w-3", kpi.color)} />
                  <span className={cn("text-[10px] uppercase tracking-wide", theme.textSecondary)}>{kpi.label}</span>
                </div>
                <div className={cn("text-base font-bold", theme.textPrimary)}>{kpi.value}</div>
              </div>
            ))}
          </div>

          {/* Filters */}
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className={cn("absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5", theme.textSecondary)} />
              <Input value={nfSearch} onChange={(e) => setNfSearch(e.target.value)} placeholder="Buscar por NF, produto, SN, valor..." className="pl-8 h-9 text-xs" />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className={cn("text-[10px] uppercase tracking-wide", theme.textSecondary)}>De</label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 text-xs w-[140px]" />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className={cn("text-[10px] uppercase tracking-wide", theme.textSecondary)}>Até</label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 text-xs w-[140px]" />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className={cn("text-[10px] uppercase tracking-wide", theme.textSecondary)}>Hora ini.</label>
              <Input type="time" value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)} className="h-9 text-xs w-[110px]" />
            </div>
            <div className="flex flex-col gap-0.5">
              <label className={cn("text-[10px] uppercase tracking-wide", theme.textSecondary)}>Hora fim</label>
              <Input type="time" value={timeTo} onChange={(e) => setTimeTo(e.target.value)} className="h-9 text-xs w-[110px]" />
            </div>
            {hasFilter && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 text-xs gap-1 text-destructive">
                <X className="h-3 w-3" /> Limpar
              </Button>
            )}
          </div>
        </div>

        {(isLoadingOrders || (orderNumbers.length > 0 && isLoadingDeliveryStatus)) ? (
          <p className={cn("text-sm py-4", theme.textSecondary)}>Carregando...</p>
        ) : actionableGroups.length > 0 && (
            <div className="divide-y" style={{ borderColor: "hsl(var(--border))" }}>
              {actionableGroups.map((group) => {
                const isSiteOrder = group.order_number?.startsWith("0") || group.items.some(i => i.order_number?.startsWith("0"));
                
                // Pedidos do site (000...) agora aparecem aqui para fazer o termo de autorização


                const pickupOrderCreated = group.items.some((item: any) => item.retirada_ordem_criada);
                const needsSignedTerm = pickupOrderCreated && (!group.order_number || !deliveryStatusByOrder[group.order_number]?.hasSignedTerm);
                const actionLabel = needsSignedTerm ? "Anexar Termo Assinado" : pickupOrderCreated ? "Ver Ordem" : "Autorizar Retirada";
                const ActionIcon = needsSignedTerm ? FileCheck : pickupOrderCreated ? FileText : ClipboardList;
                const primaryStatus = group.items.reduce((status: string, item: any) => {
                  const currentPriority = STATUS_PRIORITY[status] ?? 0;
                  const nextPriority = STATUS_PRIORITY[item.status] ?? 0;
                  return nextPriority > currentPriority ? item.status : status;
                }, group.items[0]?.status || "confirmado");

                return (
                  <div
                    key={group.order_number || group.items[0]?.id}
                    className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-muted/50 px-2 rounded-lg transition-colors"
                    onClick={() => {
                      // Construct a group object similar to what PDVPedidosSite expects
                      const orderGroup = {
                        key: group.order_number || group.items[0]?.id,
                        order_number: group.order_number,
                        date: group.created_at,
                        customer: group.customer,
                        vendedor: null,
                        items: group.items.map((item: any) => ({
                          ...item,
                          produto_nome: item.produto_nome || "Produto",
                        })),
                        totalPrice: group.total,
                        status: primaryStatus,
                        forma_pagamento: group.forma_pagamento || "pix",
                        forma_entrega: "retirada",
                        comprovante_url: group.items[0]?.comprovante_url || null,
                        nota_fiscal_url: group.items[0]?.nota_fiscal_url || null,
                        observacao: group.items[0]?.observacao || null
                      };
                      setSelectedOrderGroup(orderGroup);
                    }}
                    style={{ borderColor: "hsl(var(--border))" }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2 flex-wrap text-xs">
                        <span className={cn("font-mono", theme.textPrimary)}>#{group.order_number || "—"}</span>
                        <span className={cn("text-[11px]", primaryStatus === "nf_emitida" ? theme.successText : theme.warningText)}>
                          • {getOrderStatusLabel(primaryStatus)}
                        </span>
                        <span className={cn("text-[11px]", theme.textSecondary)}>• 📦 Retirada</span>
                        {needsSignedTerm && (
                          <span className={cn("text-[11px]", theme.warningText)}>• Termo pendente</span>
                        )}
                      </div>
                      <p className={cn("truncate text-sm font-medium", theme.textPrimary)}>
                        {group.customer?.nome || "Cliente não informado"}
                      </p>
                      <p className={cn("text-xs", theme.textSecondary)}>
                        {group.items.length} {group.items.length === 1 ? "item" : "itens"} · R$ {group.total.toFixed(2)} · {format(new Date(group.created_at), "dd/MM/yyyy HH:mm")}
                      </p>
                    </div>

                    <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                      {group.items[0]?.comprovante_url && (
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className={cn(
                            "shrink-0 gap-2 h-8 text-xs",
                            isDark
                              ? "bg-emerald-500/10 border-white/15 text-emerald-300 hover:bg-emerald-500/20"
                              : "bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800"
                          )}
                        >
                          <a href={group.items[0].comprovante_url} target="_blank" rel="noopener noreferrer">
                            <Receipt className="h-4 w-4" />
                            Comprovante
                          </a>
                        </Button>
                      )}
                      {group.items[0]?.nota_fiscal_url && (
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className={cn(
                            "shrink-0 gap-2 h-8 text-xs",
                            isDark
                              ? "bg-sky-500/10 border-white/15 text-sky-300 hover:bg-sky-500/20"
                              : "bg-sky-50 border-sky-300 text-sky-700 hover:bg-sky-100 hover:text-sky-800"
                          )}
                        >
                          <a href={group.items[0].nota_fiscal_url} target="_blank" rel="noopener noreferrer">
                            <FileText className="h-4 w-4" />
                            Nota Fiscal
                          </a>
                        </Button>
                      )}
                      {group.order_number && deliveryStatusByOrder[group.order_number]?.signedTermUrl && (
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className={cn(
                            "shrink-0 gap-2 h-8 text-xs",
                            isDark
                              ? "bg-purple-500/10 border-white/15 text-purple-300 hover:bg-purple-500/20"
                              : "bg-purple-50 border-purple-300 text-purple-700 hover:bg-purple-100 hover:text-purple-800"
                          )}
                        >
                          <a href={deliveryStatusByOrder[group.order_number]!.signedTermUrl!} target="_blank" rel="noopener noreferrer">
                            <FileCheck className="h-4 w-4" />
                            Ordem Retirada
                          </a>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenDialog(group)}
                        className={cn(
                          "shrink-0 gap-2 h-8 text-xs",
                          isDark
                            ? "bg-blue-500/10 border-white/15 text-blue-300 hover:bg-blue-500/20"
                            : "bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
                        )}
                      >
                        <ActionIcon className="h-4 w-4" />
                        {actionLabel}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
        )}

        {/* Section: Retiradas via Expedição de NF (flat) */}
        <section>

          {filteredNfExpeditions.length === 0 ? (
            <p className={cn("text-sm py-4 flex items-center gap-2", theme.textSecondary)}>
              <FileText className="h-4 w-4 opacity-50" />
              {hasFilter ? "Nenhum resultado para os filtros" : "Nenhuma expedição de NF registrada"}
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: "hsl(var(--border))" }}>
              {filteredNfExpeditions.map((exp: any) => {
                const items = nfItemsByExpedition[exp.id] || [];
                const dt = new Date(exp.created_at);
                const isExpanded = expandedNfId === exp.id;
                const totalQty = items.reduce((s: number, it: any) => s + (Number(it.quantity) || 0), 0);
                const customerLine = exp.observacao || `NF #${exp.numero_nota || "—"}`;
                return (
                  <div key={exp.id} style={{ borderColor: "hsl(var(--border))" }}>
                    <div
                      className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-muted/50 px-2 rounded-lg transition-colors"
                      onClick={() => setExpandedNfId(isExpanded ? null : exp.id)}
                    >
                      <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="mb-1 flex items-center gap-2 flex-wrap text-xs">
                          <span className={cn("font-mono", theme.textPrimary)}>NF #{exp.numero_nota || "—"}</span>
                          <span className={cn("text-[11px]", exp.status === "concluido" ? theme.successText : theme.warningText)}>
                            • {exp.status === "concluido" ? "Concluído" : "Expedido"}
                          </span>
                          <span className={cn("text-[11px]", theme.textSecondary)}>• 📦 Retirada</span>
                          {creatorsMap[exp.created_by] && (
                            <span className={cn("text-[11px]", theme.textSecondary)}>• 👤 {creatorsMap[exp.created_by]}</span>
                          )}
                        </div>
                        <p className={cn("text-sm font-medium line-clamp-1 break-all", theme.textPrimary)} title={customerLine}>
                          {customerLine}
                        </p>
                        <p className={cn("text-xs", theme.textSecondary)}>
                          {items.length} {items.length === 1 ? "item" : "itens"}
                          {totalQty > 0 && ` (${totalQty} un.)`}
                          {exp.valor_nota > 0 && ` · R$ ${Number(exp.valor_nota).toFixed(2)}`}
                          {` · ${format(dt, "dd/MM/yyyy HH:mm")}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {exp.nota_fiscal_url && (
                          <Button asChild size="sm" variant="outline" className={cn(
                            "shrink-0 gap-2 h-8 text-xs",
                            isDark ? "bg-sky-500/10 border-white/15 text-sky-300 hover:bg-sky-500/20" : "bg-sky-50 border-sky-300 text-sky-700 hover:bg-sky-100"
                          )}>
                            <a href={exp.nota_fiscal_url} target="_blank" rel="noopener noreferrer">
                              <FileText className="h-4 w-4" />
                              Nota Fiscal
                            </a>
                          </Button>
                        )}
                        {(exp.termos_autorizacao_urls?.length
                          ? exp.termos_autorizacao_urls
                          : exp.termo_autorizacao_url
                            ? [exp.termo_autorizacao_url]
                            : []
                        ).map((termUrl: string, index: number) => (
                          <Button key={`${termUrl}-${index}`} asChild size="sm" variant="outline" className={cn(
                            "shrink-0 gap-2 h-8 text-xs",
                            isDark ? "bg-purple-500/10 border-white/15 text-purple-300 hover:bg-purple-500/20" : "bg-purple-50 border-purple-300 text-purple-700 hover:bg-purple-100"
                          )}>
                            <a href={termUrl} target="_blank" rel="noopener noreferrer">
                              <PackageCheck className="h-4 w-4" />
                              Termo {index + 1}
                            </a>
                          </Button>
                        ))}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setExpandedNfId(isExpanded ? null : exp.id)}
                          className="h-8 w-8 p-0 shrink-0"
                          title={isExpanded ? "Recolher" : "Ver itens"}
                        >
                          {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-3 pb-3 pt-1">
                        {items.length > 0 ? (
                          <div className="space-y-0.5 text-xs">
                            {items.map((item: any) => {
                              const sns = (item.serial_number_ids || []).map((id: string) => snMap[id]).filter(Boolean);
                              return (
                                <div key={item.id} className="flex items-start justify-between gap-3 py-1">
                                  <div className="min-w-0 flex-1">
                                    <span className={cn("font-medium", theme.textPrimary)}>{item.product_name}</span>
                                    {sns.length > 0 && (
                                      <div className={cn("font-mono text-[11px] mt-0.5", theme.textSecondary)}>
                                        SN: {sns.join(", ")}
                                      </div>
                                    )}
                                  </div>
                                  <span className={cn("font-mono shrink-0", theme.textSecondary)}>Qtd: {item.quantity}</span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className={cn("text-xs italic", theme.textSecondary)}>Sem produtos vinculados</p>
                        )}

                        {exp.fotos?.length > 0 && (
                          <div className="flex -space-x-2 mt-3">
                            {exp.fotos.slice(0, 6).map((url: string, i: number) => (
                              <div key={i} className="w-8 h-8 rounded-lg border-2 border-[#161b22] overflow-hidden">
                                <img src={url} className="w-full h-full object-cover" />
                              </div>
                            ))}
                            {exp.fotos.length > 6 && (
                              <div className="w-8 h-8 rounded-lg border-2 border-[#161b22] bg-white/5 flex items-center justify-center text-[10px] text-white font-bold">
                                +{exp.fotos.length - 6}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <PickupOrderDialog
        open={dialogOpen}
        onOpenChange={handleDialogOpenChange}
        orderGroup={selectedGroup}
        company={selectedCompany}
        initialStep={dialogStep}
      />
    </>
  );
};

export default PickupAuthorizationTab;
