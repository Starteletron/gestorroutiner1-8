import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useQuotePermissions } from "@/hooks/useQuotePermissions";
import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  FileText,
  Search,
  MoreVertical,
  Send,
  Download,
  FileSpreadsheet,
  Copy,
  Pencil,
  Ban,
  ShoppingCart,
  Clock,
  RefreshCw,
  Filter,
  RotateCcw,
  Trash2,
  Plus,
  Receipt,
  Package,
} from "lucide-react";
import {
  QUOTE_STATUS_CLASSES,
  QUOTE_STATUS_LABELS,
  QUOTE_STATUS_OPTIONS,
  formatMoney,
  formatUnitLabel,
  stashQuoteDraft,
  type QuoteStatus,
} from "@/lib/quotes";
import { downloadQuotePdf, type QuotePdfData } from "@/lib/quote-pdf";
import { downloadQuoteXlsx } from "@/lib/quote-xlsx";
import QuoteDetailsDialog from "./QuoteDetailsDialog";
import QuoteHistoryDialog from "./QuoteHistoryDialog";
import QuoteSendDialog from "./QuoteSendDialog";
import { DanfeViewerDialog, type DanfePreview } from "@/components/fiscal/DanfeViewerDialog";
import EmitServiceInvoiceDialog from "@/components/fiscal/EmitServiceInvoiceDialog";
import { isIssuedInvoiceStatus } from "@/lib/invoice-status";

const companyIntegrationScope = (companyId?: string | null) =>
  String(companyId || "").replace(/-/g, "").slice(0, 12);

const getPdvInvoiceIntegrationIds = (saleNumber?: string | number | null, companyId?: string | null) => {
  if (!saleNumber) return [] as string[];
  const number = String(saleNumber);
  const scope = companyIntegrationScope(companyId);
  return [
    scope ? `PDV-${scope}-${number}` : null,
    `PDV-${number}`,
    scope ? `PDV-NFCE-${scope}-${number}` : null,
    `PDV-NFCE-${number}`,
  ].filter(Boolean) as string[];
};


const QuotesTab = () => {
  const { selectedCompany } = useClient();
  const { profile } = useAuth();
  const perms = useQuotePermissions();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [filters, setFilters] = usePersistentFilter("pdv-quotes", {
    search: "",
    status: "todos",
    from: "",
    to: "",
  });

  // Filtros aplicados automaticamente (com debounce) — sem precisar clicar em "Aplicar".
  const applied = useDebouncedValue(filters, 350);

  const [historyId, setHistoryId] = useState<string | null>(null);
  const [nfseQuote, setNfseQuote] = useState<any | null>(null);
  const [sendData, setSendData] = useState<QuotePdfData | null>(null);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [detailsQuote, setDetailsQuote] = useState<any>(null);
  const [groupByUnitPdf, setGroupByUnitPdf] = useState(false);
  const [pdfOptionsQuote, setPdfOptionsQuote] = useState<any>(null);
  const [pdfSelectedUnit, setPdfSelectedUnit] = useState<string>("todas");

  const companyId = selectedCompany?.id;

  const { data: pdfSettings } = useQuery({
    queryKey: ["quote-pdf-settings", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("quote_pdf_settings")
        .select("*")
        .eq("company_id", companyId)
        .maybeSingle();
      return data || {};
    },
  });

  const { data: quotesResult, isLoading, refetch } = useQuery({
    queryKey: ["quotes", companyId, applied],
    enabled: !!companyId,
    queryFn: async () => {
      const term = applied.search.trim();
      let matchedIds: string[] | null = null;
      let matches: Record<string, string[]> = {};

      // Busca inteligente no banco: cotações cujo número/cliente/documento/vendedor
      // OU algum item (código/descrição do produto) corresponda ao termo.
      if (term) {
        const { data: hits, error: hitError } = await (supabase as any).rpc("search_quote_ids", {
          p_company_id: companyId,
          p_term: term,
        });
        if (hitError) {
          console.warn("Busca de cotações por produto indisponível, usando busca local:", hitError.message);
        } else {
          const rows = (hits || []) as { quote_id: string; matched_products: string[] | null }[];
          matchedIds = rows.map((r) => r.quote_id);
          matches = Object.fromEntries(rows.map((r) => [r.quote_id, r.matched_products || []]));
          if (matchedIds.length === 0) return { rows: [] as any[], matches };
        }
      }

      let query = (supabase as any)
        .from("quotes")
        .select("*")
        .eq("company_id", companyId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(500);

      if (applied.status !== "todos") query = query.eq("status", applied.status);
      if (applied.from) query = query.gte("created_at", `${applied.from}T00:00:00`);
      if (applied.to) query = query.lte("created_at", `${applied.to}T23:59:59`);
      if (!perms.canViewAllQuotes && profile?.id) query = query.eq("created_by", profile.id);
      if (matchedIds) query = query.in("id", matchedIds);

      const { data, error } = await query;
      if (error) throw error;

      let rows: any[] = data || [];
      if (term && !matchedIds) {
        // Fallback (função SQL ainda não aplicada): mantém a busca local pelos campos da cotação.
        const t = term.toLowerCase();
        rows = rows.filter((q: any) =>
          [q.quote_number, q.customer_name, q.customer_document, q.salesperson_name]
            .filter(Boolean)
            .some((v: string) => String(v).toLowerCase().includes(t)),
        );
      }
      return { rows, matches };
    },
  });

  const quotes = useMemo(() => quotesResult?.rows ?? [], [quotesResult]);
  const searchMatches = quotesResult?.matches ?? {};

  // Notas fiscais emitidas para as cotações listadas (via vendas vinculadas).
  const quoteIds = useMemo(() => (quotes as any[]).map((q: any) => q.id), [quotes]);

  const { data: invoiceByQuote = {} } = useQuery({
    queryKey: ["quotes-invoices", quoteIds],
    enabled: quoteIds.length > 0,
    queryFn: async () => {
      const { data: sales } = await (supabase as any)
        .from("sales")
        .select("id, company_id, sale_number, quote_id, spedy_invoice_status, spedy_invoice_number, spedy_invoice_pdf_url")
        .in("quote_id", quoteIds);

      const map: Record<string, { number?: string | null; url?: string | null; source?: "sistema" | "expedicao" }> = {};
      const pending: { quoteId: string; ids: string[] }[] = [];

      (sales || []).forEach((s: any) => {
        if (!s.quote_id) return;
        if (s.spedy_invoice_number && isIssuedInvoiceStatus(s.spedy_invoice_status)) {
          map[s.quote_id] = { number: s.spedy_invoice_number, url: s.spedy_invoice_pdf_url || null };
        } else {
          pending.push({ quoteId: s.quote_id, ids: getPdvInvoiceIntegrationIds(s.sale_number, s.company_id) });
        }
      });

      const allIds = pending.flatMap((p) => p.ids);
      if (allIds.length > 0) {
        const orFilter = allIds.map((id) => `integration_id.eq.${id},integration_id.like.${id}-R%`).join(",");
        const { data: invoices } = await (supabase as any)
          .from("fiscal_invoices")
          .select("integration_id, status, invoice_number, pdf_url, updated_at")
          .or(orFilter)
          .order("updated_at", { ascending: false });

        (invoices || []).forEach((inv: any) => {
          if (!isIssuedInvoiceStatus(inv.status)) return;
          const raw = String(inv.integration_id || "");
          const match = pending.find((p) => p.ids.some((id) => raw === id || raw.startsWith(`${id}-R`)));
          if (match && !map[match.quoteId]) {
            map[match.quoteId] = { number: inv.invoice_number, url: inv.pdf_url };
          }
        });
      }

      // Complemento: notas lançadas/anexadas na Expedição (armazém) vinculadas à cotação
      const missingQuoteIds = quoteIds.filter((id: string) => !map[id]);
      if (missingQuoteIds.length > 0) {
        const { data: whOrders } = await (supabase as any)
          .from("warehouse_orders")
          .select("id, quote_id")
          .in("quote_id", missingQuoteIds);

        const orderIds = (whOrders || []).map((o: any) => o.id);
        if (orderIds.length > 0) {
          const quoteByOrder: Record<string, string> = Object.fromEntries(
            (whOrders || []).map((o: any) => [o.id, o.quote_id]),
          );

          const { data: expeditions } = await (supabase as any)
            .from("warehouse_expeditions")
            .select("id, warehouse_order_id, numero_nota, nota_fiscal_url, created_at")
            .in("warehouse_order_id", orderIds)
            .order("created_at", { ascending: false });

          (expeditions || []).forEach((exp: any) => {
            const quoteId = quoteByOrder[exp.warehouse_order_id];
            if (!quoteId || map[quoteId]) return;
            if (!exp.numero_nota && !exp.nota_fiscal_url) return;
            map[quoteId] = {
              number: exp.numero_nota || null,
              url: exp.nota_fiscal_url || null,
              source: "expedicao",
            };
          });
        }
      }

      return map;
    },
  });

  const [danfePreview, setDanfePreview] = useState<DanfePreview | null>(null);

  const totals = useMemo(() => {
    const open = quotes.filter((q: any) =>
      ["rascunho", "enviada", "em_negociacao", "aguardando_resposta", "aprovada"].includes(q.status),
    );
    const converted = quotes.filter((q: any) => q.status === "convertida");
    return {
      count: quotes.length,
      openValue: open.reduce((s: number, q: any) => s + Number(q.total || 0), 0),
      convertedValue: converted.reduce((s: number, q: any) => s + Number(q.total || 0), 0),
      conversion: quotes.length ? (converted.length / quotes.length) * 100 : 0,
    };
  }, [quotes]);

  const loadQuoteFull = async (quoteId: string) => {
    const { data: quote, error } = await (supabase as any).from("quotes").select("*").eq("id", quoteId).single();
    if (error) throw error;
    const { data: items } = await (supabase as any)
      .from("quote_items")
      .select("*")
      .eq("quote_id", quoteId)
      .order("position");
    return { quote, items: items || [] };
  };

  const buildPdfData = async (quoteId: string): Promise<QuotePdfData> => {
    const { quote, items } = await loadQuoteFull(quoteId);
    const missing = Array.from(
      new Set(
        (items || [])
          .filter((it: any) => !it.sku && !it.product_code && it.product_id)
          .map((it: any) => it.product_id),
      ),
    );

    let productCodes: Record<string, string> | undefined;
    if (missing.length) {
      try {
        const { data: prods, error: prodError } = await (supabase as any)
          .from("products")
          .select("id, sku, codigo_fiscal, barcode")
          .in("id", missing);
        if (prodError) throw prodError;

        productCodes = Object.fromEntries(
          (prods || []).map((p: any) => [
            p.id,
            p.sku || p.codigo_fiscal || p.barcode || "",
          ]),
        );

        const stillMissing = missing.filter((id: string) => !productCodes?.[id]);
        if (stillMissing.length) {
          const { data: kits, error: kitError } = await (supabase as any)
            .from("product_kits")
            .select("id, sku")
            .in("id", stillMissing);
          if (kitError) throw kitError;
          if (kits?.length) {
            for (const kit of kits) {
              if (!kit?.id) continue;
              productCodes[kit.id] = kit.sku || "";
            }
          }
        }
      } catch (error) {
        console.warn("Falha ao buscar códigos de produtos/cits para PDF de cotação", error);
        productCodes = undefined;
      }
    }

    const c: any = selectedCompany || {};
    return {
      quote,
      items,
      company: {
        razao_social: c.razao_social,
        nome_fantasia: c.nome_fantasia,
        cnpj: c.cnpj,
        inscricao_estadual: c.inscricao_estadual,
        endereco: [c.endereco_rua, c.endereco_numero, c.endereco_bairro, c.endereco_cidade, c.endereco_uf]
          .filter(Boolean)
          .join(", "),
        telefone: c.telefone,
        email: c.email,
      },
      settings: pdfSettings || {},
      productCodes,
    };
  };

  const handlePdf = async (quoteId: string) => {
    try {
      const data = await buildPdfData(quoteId);
      setPdfOptionsQuote(data);
    } catch (e: any) {
      toast({ title: "Erro ao preparar PDF", description: e.message, variant: "destructive" });
    }
  };

  const confirmPdfDownload = async () => {
    if (!pdfOptionsQuote) return;
    try {
      const itemsToPrint = pdfOptionsQuote.items;
      let itemsToGenerate = itemsToPrint;
      if (pdfSelectedUnit !== "todas") {
        itemsToGenerate = itemsToPrint.filter((it: any) => {
          const unitLabel = formatUnitLabel(it, "Matriz");
          return unitLabel === pdfSelectedUnit;
        });
      }

      await downloadQuotePdf({
        ...pdfOptionsQuote,
        items: itemsToGenerate,
        groupByUnit: groupByUnitPdf,
        selectedUnit: pdfSelectedUnit === "todas" ? null : pdfSelectedUnit,
      });

      await (supabase as any).from("quote_history").insert({
        quote_id: pdfOptionsQuote.quote.id,
        action: "pdf",
      });
      setPdfOptionsQuote(null);
    } catch (e: any) {
      toast({ title: "Erro ao gerar PDF", description: e.message, variant: "destructive" });
    }
  };

  const handleXlsx = async (quoteId: string) => {
    try {
      const data = await buildPdfData(quoteId);
      downloadQuoteXlsx(data);
    } catch (e: any) {
      toast({ title: "Erro ao gerar planilha", description: e.message, variant: "destructive" });
    }
  };

  const handleSend = async (quoteId: string) => {
    try {
      const data = await buildPdfData(quoteId);
      setSendData({ ...data, groupByUnit: groupByUnitPdf });
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    }
  };

  /** Gera um pedido de separação no Armazém a partir de uma cotação aprovada. */
  const createWarehouseOrder = async (quote: any) => {
    // evita duplicar caso já exista pedido para esta cotação
    const { data: existing } = await (supabase as any)
      .from("warehouse_orders")
      .select("id, order_number")
      .eq("quote_id", quote.id)
      .maybeSingle();
    if (existing) {
      toast({ title: `Pedido ${existing.order_number} já existe no armazém` });
      return;
    }

    const { data: items, error: itErr } = await (supabase as any)
      .from("quote_items")
      .select("product_id, service_catalog_id, product_name, quantity, source_company_id, source_company_name")
      .eq("quote_id", quote.id)
      .order("position");
    if (itErr) throw itErr;
    // Serviços do catálogo não entram no pedido de armazém (não têm estoque físico).
    const stockItems = (items || []).filter((i: any) => !i.service_catalog_id && i.product_id);
    if (!stockItems.length) throw new Error("Cotação sem itens de estoque para separar no armazém");

    const { data: numData, error: numErr } = await (supabase as any).rpc("next_warehouse_order_number", {
      p_company_id: companyId,
      p_tipo: "venda",
    });
    if (numErr) throw numErr;

    const { data: order, error: ordErr } = await (supabase as any)
      .from("warehouse_orders")
      .insert({
        company_id: companyId,
        tipo: "venda",
        status: "em_selecao",
        order_number: numData,
        quote_id: quote.id,
        quote_number: quote.quote_number,
        customer_id: quote.customer_id || null,
        customer_name: quote.customer_name || null,
        comentario: `Gerado da cotação ${quote.quote_number}`,
        created_by: profile?.id || null,
      })
      .select("id, order_number")
      .single();
    if (ordErr) throw ordErr;

    const { error: insErr } = await (supabase as any).from("warehouse_order_items").insert(
      stockItems.map((i: any) => ({
        order_id: order.id,
        product_id: i.product_id,
        product_name: i.product_name,
        quantity: Number(i.quantity) || 1,
        source_company_id: i.source_company_id || null,
        source_company_name: i.source_company_name || null,
      })),
    );
    if (insErr) throw insErr;

    qc.invalidateQueries({ queryKey: ["wh-orders"] });
    qc.invalidateQueries({ queryKey: ["wh-order-items"] });
    toast({ title: `Pedido ${order.order_number} criado na Gestão de Armazém para separação` });
  };

  /** Remove o pedido de separação gerado por uma cotação (ao desaprovar/cancelar). */
  const removeWarehouseOrder = async (quoteId: string) => {
    const { data: order } = await (supabase as any)
      .from("warehouse_orders")
      .select("id, order_number, status")
      .eq("quote_id", quoteId)
      .maybeSingle();
    if (!order) return;
    if (!["em_selecao", "aberto", "pendente"].includes(order.status)) {
      toast({
        title: `Pedido ${order.order_number} já está em andamento no armazém`,
        description: "Cancele o pedido manualmente na Gestão de Armazém.",
      });
      return;
    }
    await (supabase as any).from("warehouse_order_items").delete().eq("order_id", order.id);
    await (supabase as any).from("warehouse_orders").delete().eq("id", order.id);
    qc.invalidateQueries({ queryKey: ["wh-orders"] });
    qc.invalidateQueries({ queryKey: ["wh-order-items"] });
    toast({ title: `Pedido ${order.order_number} removido do armazém` });
  };

  const handleStatus = async (quote: any, status: QuoteStatus) => {
    const { error } = await (supabase as any).from("quotes").update({ status }).eq("id", quote.id);
    if (error) {
      toast({ title: "Erro ao alterar status", description: error.message, variant: "destructive" });
      return;
    }
    await (supabase as any).from("quote_history").insert({
      quote_id: quote.id,
      action: "status",
      field: "status",
      old_value: QUOTE_STATUS_LABELS[quote.status as QuoteStatus] || quote.status,
      new_value: QUOTE_STATUS_LABELS[status],
    });
    qc.invalidateQueries({ queryKey: ["quotes", companyId] });
    toast({
      title:
        status === "aprovada"
          ? "Cotação aprovada — pendente de venda"
          : `Cotação ${QUOTE_STATUS_LABELS[status].toLowerCase()}`,
    });

    if (status === "aprovada") {
      try {
        await createWarehouseOrder(quote);
      } catch (e: any) {
        toast({
          title: "Erro ao gerar pedido no armazém",
          description: e.message,
          variant: "destructive",
        });
      }
    }

    // Ao sair do status aprovada (ou ao cancelar/recusar), desfaz o pedido de separação gerado.
    if (
      (quote.status === "aprovada" && status !== "aprovada") ||
      ["cancelada", "recusada", "expirada"].includes(status)
    ) {
      try {
        await removeWarehouseOrder(quote.id);
      } catch (e: any) {
        toast({ title: "Erro ao remover pedido do armazém", description: e.message, variant: "destructive" });
      }
    }

  };

  /** Exclui definitivamente uma cotação cancelada (soft delete). */
  const handleDelete = async (quote: any) => {
    const { error } = await (supabase as any)
      .from("quotes")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", quote.id);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
      return;
    }
    qc.invalidateQueries({ queryKey: ["quotes", companyId] });
    // Some também dos pedidos do financeiro e da expedição.
    qc.invalidateQueries({ queryKey: ["financeiro-pedidos-deleted-quotes"] });
    qc.invalidateQueries({ queryKey: ["wh-orders-quotes"] });
    qc.invalidateQueries({ queryKey: ["wh-quote-sales"] });
    toast({ title: `Cotação ${quote.quote_number} excluída` });
  };



  const handleDuplicate = async (quoteId: string) => {
    try {
      const { quote, items } = await loadQuoteFull(quoteId);
      const { data: numberData } = await (supabase as any).rpc("next_quote_number", { _company_id: companyId });
      const { id, created_at, updated_at, converted_sale_id, converted_at, ...rest } = quote;
      const { data: created, error } = await (supabase as any)
        .from("quotes")
        .insert({ ...rest, quote_number: numberData, status: "rascunho", created_by: profile?.id })
        .select()
        .single();
      if (error) throw error;
      if (items.length) {
        await (supabase as any).from("quote_items").insert(
          items.map(({ id: _i, quote_id: _q, created_at: _c, ...item }: any) => ({ ...item, quote_id: created.id })),
        );
      }
      await (supabase as any).from("quote_history").insert({
        quote_id: created.id,
        action: "criada",
        new_value: `Duplicada de ${quote.quote_number}`,
      });
      qc.invalidateQueries({ queryKey: ["quotes", companyId] });
      toast({ title: "Cotação duplicada", description: created.quote_number });
    } catch (e: any) {
      toast({ title: "Erro ao duplicar", description: e.message, variant: "destructive" });
    }
  };

  /** Carrega a cotação no PDV — modo "edicao" (alterar) ou "conversao" (virar venda). */
  const openInPdv = async (quoteId: string, mode: "edicao" | "conversao") => {
    try {
      const { quote, items } = await loadQuoteFull(quoteId);
      stashQuoteDraft({
        mode,
        quote_id: quote.id,
        quote_number: quote.quote_number,
        customer_id: quote.customer_id,
        customer_name: quote.customer_name,
        customer_document: quote.customer_document,
        customer_phone: quote.customer_phone,
        customer_email: quote.customer_email,
        customer_address: quote.customer_address,
        customer_contact: quote.customer_contact,
        payment_method: quote.payment_method,
        payment_terms: quote.payment_terms,
        delivery_time: quote.delivery_time,
        delivery_place: quote.delivery_place,
        delivery_method: quote.delivery_method,
        incoterm: quote.incoterm,
        warranty: quote.warranty,
        validity_date: quote.validity_date,
        extra_info: quote.extra_info,
        notes: quote.notes,
        discount: Number(quote.discount || 0),
        freight: Number(quote.freight || 0),
        other_expenses: Number(quote.other_expenses || 0),
        items: items.map((it: any) => ({
          key: it.id,
          product_id: it.product_id,
          service_catalog_id: it.service_catalog_id || null,
          is_service: !!it.service_catalog_id || (!it.product_id && String(it.description || "").toLowerCase() === "serviço"),
          product_name: it.product_name,
          product_code: it.product_code,
          sku: it.sku,
          ncm: it.ncm,
          unit: it.unit,
          description: it.description,
          quantity: Number(it.quantity),
          unit_price: Number(it.unit_price),
          original_price: it.original_price != null ? Number(it.original_price) : null,
          cost: it.cost != null ? Number(it.cost) : null,
          discount: Number(it.discount || 0),
          total: Number(it.total),
          notes: it.notes,
          serial_numbers: it.serial_numbers || [],
          origin: it.source_company_id
            ? {
                company_id: it.source_company_id,
                company_name: it.source_company_name,
                branch_name: it.source_branch_name,
                warehouse_id: it.source_warehouse_id,
                warehouse_name: it.source_warehouse_name,
                location: it.source_location,
                available_qty: Number(it.source_available_qty || 0),
              }
            : null,
        })),
      });
      navigate("/cliente/pdv?tab=vendas");
      toast({
        title: mode === "edicao" ? "Cotação aberta no PDV" : "Cotação carregada no PDV",
        description:
          mode === "edicao"
            ? "Altere itens, cliente e condições e salve novamente."
            : "Confira estoque e preços antes de finalizar.",
      });
    } catch (e: any) {
      toast({ title: "Erro ao abrir no PDV", description: e.message, variant: "destructive" });
    }
  };

  const handleConvert = (quoteId: string) => openInPdv(quoteId, "conversao");
  const handleEdit = (quoteId: string) => openInPdv(quoteId, "edicao");


  return (
    <div className="space-y-3">
      {/* KPIs — compactos */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[#0a0a0a] border border-white/10 rounded-lg p-3">
        <div className="flex items-center gap-2">
          <Checkbox 
            id="group-by-unit" 
            checked={groupByUnitPdf} 
            onCheckedChange={(checked) => setGroupByUnitPdf(!!checked)}
            className="data-[state=checked]:bg-[#e85d3a] data-[state=checked]:border-[#e85d3a]"
          />
          <label 
            htmlFor="group-by-unit" 
            className="text-xs font-medium text-slate-300 cursor-pointer select-none"
          >
            Separar PDF por Unidade (sem total combinado)
          </label>
        </div>
        <Button onClick={() => navigate("/cliente/pdv")} className="h-9 bg-[#e85d3a] hover:bg-[#d24f2e] text-white">
          <Plus className="mr-2 h-4 w-4" /> Nova Cotação
        </Button>
      </div>

      <div className="grid gap-2 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Cotações", value: String(totals.count), icon: FileText },
          { label: "Em aberto", value: formatMoney(totals.openValue), icon: Clock },
          { label: "Convertido", value: formatMoney(totals.convertedValue), icon: ShoppingCart },
          { label: "Taxa de conversão", value: `${totals.conversion.toFixed(1)}%`, icon: RefreshCw },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0a0a0a] px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-[10px] uppercase tracking-wide text-white/45">{kpi.label}</p>
              <p className="mt-0.5 truncate text-base font-semibold tabular-nums text-white">{kpi.value}</p>
            </div>
            <kpi.icon className="h-4 w-4 shrink-0 text-[#5b9bd5]" />
          </div>
        ))}
      </div>

      {/* Filtros — linha única, densa */}
      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-white/10 bg-[#0a0a0a] p-2.5">
        <div className="min-w-[200px] flex-1">
          <label className="mb-1 block text-[10px] uppercase tracking-wide text-white/45">Buscar</label>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-white/35" />
            <Input
              className="h-9 pl-8 bg-white/5 border-white/10 text-white placeholder:text-white/30"
              placeholder="Nº, cliente, CNPJ, vendedor ou produto (código/descrição)"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
        </div>
        <div className="w-44">
          <label className="mb-1 block text-[10px] uppercase tracking-wide text-white/45">Status</label>
          <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })}>
            <SelectTrigger className="h-9 bg-white/5 border-white/10 text-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#111111] border-white/10 text-white">
              <SelectItem value="todos">Todos</SelectItem>
              {QUOTE_STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-wide text-white/45">De</label>
          <Input
            type="date"
            className="h-9 bg-white/5 border-white/10 text-white"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-wide text-white/45">Até</label>
          <Input
            type="date"
            className="h-9 bg-white/5 border-white/10 text-white"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          />
        </div>
        <Button
          variant="outline"
          className="h-9 border-white/15 bg-white/5 text-white hover:bg-white/10"
          onClick={() => refetch()}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {/* Lista */}
      <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0a0a0a]">
        <div className="max-h-[calc(100vh-360px)] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-[#111111]">
              <TableRow className="border-white/10 hover:bg-transparent">
                <TableHead className="h-9 text-[11px] uppercase tracking-wide text-white/50">Número</TableHead>
                <TableHead className="h-9 text-[11px] uppercase tracking-wide text-white/50">Data</TableHead>
                <TableHead className="h-9 text-[11px] uppercase tracking-wide text-white/50">Cliente</TableHead>
                <TableHead className="h-9 text-[11px] uppercase tracking-wide text-white/50">Vendedor</TableHead>
                <TableHead className="h-9 text-right text-[11px] uppercase tracking-wide text-white/50">Valor</TableHead>
                <TableHead className="h-9 text-[11px] uppercase tracking-wide text-white/50">Validade</TableHead>
                <TableHead className="h-9 text-[11px] uppercase tracking-wide text-white/50">Status</TableHead>
                <TableHead className="h-9 w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow className="border-white/5 hover:bg-transparent">
                  <TableCell colSpan={8} className="py-8 text-center text-sm text-white/40">
                    Carregando cotações…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && quotes.length === 0 && (
                <TableRow className="border-white/5 hover:bg-transparent">
                  <TableCell colSpan={8} className="py-8 text-center text-sm text-white/40">
                    Nenhuma cotação encontrada.
                  </TableCell>
                </TableRow>
              )}
              {quotes.map((q: any) => {
                const expired =
                  q.validity_date &&
                  new Date(`${q.validity_date}T23:59:59`) < new Date() &&
                  !["convertida", "cancelada", "recusada"].includes(q.status);
                return (
                  <TableRow
                    key={q.id}
                    onClick={() => setDetailsQuote(q)}
                    className={cn(
                      "cursor-pointer border-white/5 text-white/80 hover:bg-white/[0.04]",
                      expired && "bg-orange-500/10",
                    )}
                  >
                    <TableCell className="py-2">
                      <div className="font-mono text-xs font-medium text-white">{q.quote_number}</div>
                      {searchMatches[q.id]?.length > 0 && (
                        <div className="mt-1 flex max-w-[220px] flex-wrap gap-1">
                          {searchMatches[q.id].slice(0, 3).map((name, idx) => (
                            <span
                              key={`${q.id}-${idx}`}
                              title={name}
                              className="inline-flex max-w-full items-center gap-1 rounded border border-[#e85d3a]/40 bg-[#e85d3a]/10 px-1.5 py-0.5 text-[10px] font-normal text-[#f0a58f]"
                            >
                              <Package className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{name}</span>
                            </span>
                          ))}
                          {searchMatches[q.id].length > 3 && (
                            <span className="text-[10px] text-white/40">+{searchMatches[q.id].length - 3}</span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="py-2 text-xs">
                      {new Date(q.created_at).toLocaleDateString("pt-BR")}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate py-2 text-xs text-white">{q.customer_name || "—"}</TableCell>
                    <TableCell className="py-2 text-xs">{q.salesperson_name || "—"}</TableCell>
                    <TableCell className="py-2 text-right text-xs font-semibold tabular-nums text-[#5b9bd5]">
                      {formatMoney(q.total)}
                    </TableCell>
                    <TableCell className="py-2 text-xs">
                      {q.validity_date ? new Date(`${q.validity_date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}
                    </TableCell>
                    <TableCell className="py-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className={cn("text-[10px]", QUOTE_STATUS_CLASSES[q.status as QuoteStatus])}>
                          {QUOTE_STATUS_LABELS[q.status as QuoteStatus] || q.status}
                        </Badge>
                        {invoiceByQuote[q.id] && (
                          <Button
                            size="sm"
                            variant="outline"
                            className={cn(
                              "h-6 gap-1 rounded-none px-2 text-[10px]",
                              invoiceByQuote[q.id].source === "expedicao"
                                ? "border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 hover:text-sky-200"
                                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200",
                            )}
                            onClick={(e) => {
                              e.stopPropagation();
                              const inv = invoiceByQuote[q.id];
                              if (!inv?.url) {
                                toast({
                                  title: "PDF da nota indisponível",
                                  description: `NF ${inv?.number || ""}${inv?.source === "expedicao" ? " (expedição)" : ""}`.trim(),
                                });
                                return;
                              }
                              setDanfePreview({
                                url: inv.url,
                                title: `NF-e ${inv.number || ""}`.trim(),
                                subtitle: `${q.quote_number} — ${q.customer_name || ""}${inv.source === "expedicao" ? " • Expedição" : ""}`,
                              });
                            }}
                            title={invoiceByQuote[q.id].source === "expedicao" ? "Nota vinculada na expedição" : "Ver nota fiscal"}
                          >
                            <Receipt className="h-3 w-3" />
                            NF {invoiceByQuote[q.id].number || ""}
                            {invoiceByQuote[q.id].source === "expedicao" && <span className="opacity-70">• Exp</span>}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-2" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-white/60 hover:bg-white/10 hover:text-white">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 border-white/10 bg-[#111111] text-white">
                          <DropdownMenuItem
                            disabled={q.status === "convertida" || q.status === "cancelada"}
                            onClick={() => handleEdit(q.id)}
                          >
                            <Pencil className="mr-2 h-4 w-4" /> Voltar ao PDV / Editar
                          </DropdownMenuItem>
                          {perms.canGeneratePdf && (
                            <DropdownMenuItem onClick={() => handlePdf(q.id)}>
                              <Download className="mr-2 h-4 w-4" /> Gerar PDF
                            </DropdownMenuItem>
                          )}
                          {perms.canGeneratePdf && (
                            <DropdownMenuItem onClick={() => handleXlsx(q.id)}>
                              <FileSpreadsheet className="mr-2 h-4 w-4" /> Gerar planilha
                            </DropdownMenuItem>
                          )}
                          {perms.canSendQuote && (
                            <DropdownMenuItem onClick={() => handleSend(q.id)}>
                              <Send className="mr-2 h-4 w-4" /> Enviar
                            </DropdownMenuItem>
                          )}
                          {perms.canViewHistory && (
                            <DropdownMenuItem onClick={() => setHistoryId(q.id)}>
                              <Clock className="mr-2 h-4 w-4" /> Histórico
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => handleDuplicate(q.id)}>
                            <Copy className="mr-2 h-4 w-4" /> Duplicar
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setNfseQuote(q)}>
                            <Receipt className="mr-2 h-4 w-4" /> Emitir NFS-e
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-red-400 focus:text-red-300" onClick={() => setDeleteTarget(q)}>
                            <Trash2 className="mr-2 h-4 w-4" /> Excluir cotação
                          </DropdownMenuItem>

                          <DropdownMenuSeparator className="bg-white/10" />
                          {q.status !== "convertida" && q.status !== "aprovada" && q.status !== "cancelada" && (
                            <>
                              <DropdownMenuItem onClick={() => handleStatus(q, "aprovada")}>
                                Marcar como aprovada
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleStatus(q, "recusada")}>
                                Marcar como recusada
                              </DropdownMenuItem>
                            </>
                          )}
                          {q.status === "aprovada" && (
                            <>
                              <DropdownMenuItem onClick={() => handleStatus(q, "rascunho")}>
                                <RotateCcw className="mr-2 h-4 w-4" /> Desaprovar (voltar para análise)
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleStatus(q, "recusada")}>
                                Marcar como recusada
                              </DropdownMenuItem>
                            </>
                          )}
                          {perms.canConvertQuote && q.status !== "convertida" && q.status !== "cancelada" && (
                            <DropdownMenuItem onClick={() => handleConvert(q.id)}>
                              <ShoppingCart className="mr-2 h-4 w-4" /> Converter em venda
                            </DropdownMenuItem>
                          )}
                          {perms.canCancelQuote && q.status !== "convertida" && q.status !== "cancelada" && (
                            <DropdownMenuItem className="text-red-400 focus:text-red-300" onClick={() => setCancelTarget(q)}>
                              <Ban className="mr-2 h-4 w-4" /> Cancelar cotação
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>


      <QuoteDetailsDialog
        quote={detailsQuote}
        open={!!detailsQuote}
        onOpenChange={(o) => !o && setDetailsQuote(null)}
        onEdit={handleEdit}
        onConvert={handleConvert}
        onPdf={handlePdf}
        onXlsx={handleXlsx}
        onSend={handleSend}
        onDuplicate={handleDuplicate}
        canConvert={perms.canConvertQuote}
        canSend={perms.canSendQuote}
        canPdf={perms.canGeneratePdf}
      />
      <QuoteHistoryDialog quoteId={historyId} open={!!historyId} onOpenChange={(o) => !o && setHistoryId(null)} />
      <DanfeViewerDialog preview={danfePreview} onClose={() => setDanfePreview(null)} />
      {companyId && (
        <EmitServiceInvoiceDialog
          companyId={companyId}
          open={!!nfseQuote}
          onOpenChange={(o) => !o && setNfseQuote(null)}
          prefill={{
            description: `Serviços referentes à cotação ${nfseQuote?.quote_number ?? ""}`.trim(),
            amount: Number(nfseQuote?.total || 0),
            origin_type: "cotacao",
            origin_id: nfseQuote?.id ?? null,
            customer_id: nfseQuote?.customer_id ?? null,
            receiver: {
              name: nfseQuote?.customer_name || "",
              document: nfseQuote?.customer_document || "",
              email: nfseQuote?.customer_email || "",
            } as any,
          }}
        />
      )}
      <QuoteSendDialog
        open={!!sendData}
        onOpenChange={(o) => !o && setSendData(null)}
        pdfData={sendData}
        onSent={() => qc.invalidateQueries({ queryKey: ["quotes", companyId] })}
      />

      <AlertDialog open={!!cancelTarget} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar cotação {cancelTarget?.quote_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              A cotação permanecerá registrada no histórico, mas não poderá ser convertida em venda.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await handleStatus(cancelTarget, "cancelada");
                setCancelTarget(null);
              }}
            >
              Cancelar cotação
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cotação {deleteTarget?.quote_number}?</AlertDialogTitle>
            <AlertDialogDescription>
              A cotação será removida da listagem. Essa ação não pode ser desfeita pela tela.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await handleDelete(deleteTarget);
                setDeleteTarget(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!pdfOptionsQuote} onOpenChange={(o) => !o && setPdfOptionsQuote(null)}>
        <AlertDialogContent className="border-white/10 bg-[#111111] text-white sm:max-w-[450px]">
          <AlertDialogHeader>
            <AlertDialogTitle>Gerar PDF da Cotação</AlertDialogTitle>
            <AlertDialogDescription className="text-white/60">
              Escolha como deseja organizar os itens no documento PDF.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="grid gap-4 py-4">
            <div className="flex items-center space-x-2 rounded-lg border border-white/5 bg-white/5 p-4">
              <Checkbox
                id="group-by-unit-dialog"
                checked={groupByUnitPdf}
                onCheckedChange={(c) => setGroupByUnitPdf(!!c)}
              />
              <label
                htmlFor="group-by-unit-dialog"
                className="cursor-pointer text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
              >
                Separar itens por unidade (Matriz/Filiais)
              </label>
            </div>
            {groupByUnitPdf && (
              <p className="-mt-2 text-xs leading-relaxed text-white/50">
                Cada unidade terá seu próprio total. O total somado da matriz com as filiais não será exibido.
              </p>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-white/40">
                Filtrar por Unidade
              </label>
              <Select value={pdfSelectedUnit} onValueChange={setPdfSelectedUnit}>
                <SelectTrigger className="border-white/10 bg-white/5 text-white">
                  <SelectValue placeholder="Selecione a unidade" />
                </SelectTrigger>
                <SelectContent className="border-white/10 bg-[#111111] text-white">
                  <SelectItem value="todas">Todas as unidades</SelectItem>
                  {Array.from(
                    new Set(
                      (pdfOptionsQuote?.items || []).map(
                        (it: any) => formatUnitLabel(it, "Matriz")
                      )
                    )
                  ).map((unit: any) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <AlertDialogFooter>
            <Button
              variant="outline"
              onClick={() => setPdfOptionsQuote(null)}
              className="mt-2 border-white/10 bg-transparent text-white hover:bg-white/5 sm:mt-0"
            >
              Cancelar
            </Button>
            <Button
              onClick={confirmPdfDownload}
              className="bg-[#3b82f6] text-white hover:bg-[#3b82f6]/90"
            >
              Gerar PDF
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default QuotesTab;
