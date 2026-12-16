import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { fetchAllPages } from "@/hooks/useOfficeCompanies";
import { customerSearchText, matchesCustomerSearch, mergeCustomers } from "@/lib/customer-search";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { 
  Trash2, Plus, Minus, ShoppingCart, Search, Barcode, 
  CreditCard, Banknote, QrCode, X, Check, AlertCircle,
  Package, Sparkles, ScanLine, Receipt, Unlink, Users, Landmark, Percent, Gift, AlertTriangle, Paperclip, FileCheck, FileText, Building2,
  GripVertical, ChevronsUpDown, CalendarClock,
} from "lucide-react";
import BarcodeScanner from "@/components/cliente/BarcodeScanner";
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
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";
import { getTrustLevelDisplay, extractTrustConfig } from "@/lib/trust-levels";
import { useMultiStockProducts } from "@/hooks/useMultiStockProducts";
import SaveQuoteDialog from "@/components/cliente/pdv/SaveQuoteDialog";
import { consumeQuoteDraft, formatUnitLabel } from "@/lib/quotes";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { localDB, enqueueOperation, nextLocalNumber, getDeviceId, applyLocalStockDelta } from "@/lib/offline/db";
import { cacheProductsLocally, cacheCustomersLocally } from "@/lib/offline/sync";
import { createReceitaFromSale } from "@/lib/sales-to-financeiro";

/** Linha arrastável do carrinho (reordenação por drag & drop). */
function SortableCartRow({
  id,
  children,
}: {
  id: string;
  children: (handleProps: Record<string, any>) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid grid-cols-1 items-center gap-2 px-3 py-2 transition-colors hover:bg-white/[0.04] md:grid-cols-[62px_1fr_120px_150px_120px_110px_36px]",
        isDragging && "relative z-10 bg-white/10 opacity-90 shadow-lg"
      )}
    >
      {children({ ...attributes, ...listeners })}
    </div>
  );
}



interface CartItem {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  original_price: number;
  total: number;
  is_service: boolean;
  stock_quantity: number;
  kit_instance_id?: string | null;
  _realProductId?: string | null;
  sku?: string | null;
  code?: string | null;
  discount_per_unit: number;
  discount_name: string | null;
  serial_number?: string | null;
  image_url?: string | null;
  /** Preço editado manualmente pelo usuário — não deve ser recalculado automaticamente. */
  price_manual?: boolean;
  /** Desconto manual (R$) aplicado à linha inteira do item (sempre em reais). */
  line_discount?: number;
  /** Como o usuário informa o desconto: percentual (padrão) ou reais. */
  discount_mode?: "percent" | "valor";
  /** Percentual informado quando discount_mode = "percent". */
  discount_percent?: number;
  /** Empresa dona do estoque escolhida na cotação. */
  source_company_id?: string | null;
}

/** Opções ao adicionar um item ao carrinho (vindas do painel de detalhe). */
interface AddToCartOptions {
  quantity?: number;
  discountMode?: "percent" | "valor";
  discountPercent?: number;
  /** Desconto em reais por unidade. */
  discountValue?: number;
}

/** Total da linha considerando o desconto manual do item. */
function calcLineTotal(quantity: number, unitPrice: number, lineDiscount?: number) {
  return Math.max(0, quantity * unitPrice - (lineDiscount || 0));
}

/** Recalcula desconto (R$) e total da linha respeitando o modo de desconto. */
function recalcLine(item: CartItem, quantity: number, unitPrice: number): CartItem {
  const bruto = quantity * unitPrice;
  const desconto =
    item.discount_mode === "valor"
      ? Math.min(item.line_discount || 0, bruto)
      : Math.min((bruto * (item.discount_percent || 0)) / 100, bruto);
  return {
    ...item,
    quantity,
    unit_price: unitPrice,
    line_discount: desconto,
    total: calcLineTotal(quantity, unitPrice, desconto),
  };
}



interface PDVVendasProps {
  scannerDetected?: boolean;
  pendingScanCode?: string | null;
  consumePendingScan?: () => string | null;
}

interface SelectedCustomer {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  cpf_cnpj: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_cep: string | null;
  nivel_confianca: string | null;
  status_financeiro: string | null;
  /** Cadastro de nota de serviço ainda sem cliente no PDV; vira cliente do PDV ao ser escolhido. */
  _tomador?: Record<string, any>;
}

const PDVVendas = ({ scannerDetected = false, pendingScanCode, consumePendingScan }: PDVVendasProps) => {
  const { selectedCompany } = useClient();
  const { user, roles, profile } = useAuth();
  const isAdmin = roles.some((r) =>
    ["cliente_admin", "cliente_gestor", "socio_admin", "super_admin"].includes(r),
  );
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const findAndAddProductRef = useRef<(code: string) => void>(() => {});
  const { isDark, theme } = useClientThemeClasses();

  // ---- Modo offline (frente de caixa sem internet) ----
  const [isOffline, setIsOffline] = useState(() => !navigator.onLine);
  useEffect(() => {
    const on = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  const { t } = useLanguage();

  const companyConfig = selectedCompany?.configuracoes as Record<string, any> | null;
  const isCustomerRequired = companyConfig?.pdv_cliente_obrigatorio === true;
  const taxaBoletoPercent = companyConfig?.pdv_taxa_boleto ?? 1;
  const trustConfig = extractTrustConfig(selectedCompany?.configuracoes);

  // Get current user's member ID
  const { data: currentMemberId } = useQuery({
    queryKey: ["current-member-id-vendas", selectedCompany?.id, user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("company_members")
        .select("id")
        .eq("company_id", selectedCompany!.id)
        .eq("user_id", user!.id)
        .eq("status", "ativo")
        .maybeSingle();
      return data?.id || null;
    },
    enabled: !!selectedCompany?.id && !!user?.id,
  });

  // Fetch seller's customers with nivel_confianca and status_financeiro
  const { data: sellerCustomers } = useQuery({
    queryKey: ["pdv-seller-customers", selectedCompany?.id, isAdmin, currentMemberId, isOffline],
    queryFn: async () => {
      // Sem internet: usa a base de clientes salva no computador
      if (!navigator.onLine) {
        const cached = await localDB.customers.where("company_id").equals(selectedCompany!.id).toArray();
        return cached
          .map((c) => c.raw)
          .filter((c: any) => c?.ativo !== false)
          .sort((a: any, b: any) => String(a.nome).localeCompare(String(b.nome))) as SelectedCustomer[];
      }

      // Monta a consulta a cada página, porque o construtor acumula ordenação e intervalo.
      const buildQuery = () => {
        let query = supabase
          .from("pdv_customers")
          .select(
            "id, nome, telefone, email, cpf_cnpj, endereco_rua, endereco_numero, endereco_bairro, endereco_cidade, endereco_uf, endereco_cep, nivel_confianca, status_financeiro",
          )
          .eq("company_id", selectedCompany!.id)
          .eq("ativo", true);
        if (!isAdmin && currentMemberId) {
          // vendedor vê seus clientes + clientes sem vendedor definido
          query = query.or(`vendedor_id.eq.${currentMemberId},vendedor_id.is.null`);
        }
        return query;
      };

      try {
        // Lê todas as páginas: o limite de linhas da API não pode esconder clientes do fim da lista.
        const data = await fetchAllPages<SelectedCustomer>((from, to) => buildQuery().order("nome").order("id").range(from, to));
        cacheCustomersLocally(selectedCompany!.id, data).catch(() => {});
        // Clientes cadastrados só para nota de serviço também aparecem na busca.
        const { data: tomadores } = await supabase.from("tomadores").select("*")
          .eq("company_id", selectedCompany!.id).eq("ativo", true).order("nome");
        const extras: SelectedCustomer[] = ((tomadores as any[]) || []).map((t) => ({
          id: `tomador_${t.id}`, nome: t.nome, telefone: t.telefone ?? null, email: t.email ?? null, cpf_cnpj: t.cpf_cnpj ?? null,
          endereco_rua: t.endereco_rua ?? t.endereco ?? null, endereco_numero: t.endereco_numero ?? null,
          endereco_bairro: t.endereco_bairro ?? null, endereco_cidade: t.endereco_cidade ?? null, endereco_uf: t.endereco_uf ?? null,
          endereco_cep: t.endereco_cep ?? null, nivel_confianca: null, status_financeiro: null, _tomador: t,
        }));
        return mergeCustomers(data, extras);
      } catch (err) {
        const cached = await localDB.customers.where("company_id").equals(selectedCompany!.id).toArray();
        if (cached.length === 0) throw err;
        return cached
          .map((c) => c.raw)
          .filter((c: any) => c?.ativo !== false)
          .sort((a: any, b: any) => String(a.nome).localeCompare(String(b.nome))) as SelectedCustomer[];
      }
    },
    enabled: !!selectedCompany?.id,
    retry: false,
  });

  const PAYMENT_METHODS = [
    { value: "dinheiro", label: t.cash, icon: Banknote, color: "from-emerald-500 to-emerald-600" },
    { value: "pix", label: t.pix, icon: QrCode, color: "from-cyan-500 to-cyan-600" },
    { value: "cartao_debito", label: t.debit, icon: CreditCard, color: "from-amber-500 to-amber-600" },
    { value: "cartao_credito", label: t.credit, icon: CreditCard, color: "from-violet-500 to-violet-600" },
    { value: "boleto", label: "Boleto", icon: Receipt, color: "from-sky-500 to-sky-600" },
    { value: "financiamento", label: t.financing, icon: Landmark, color: "from-rose-500 to-rose-600" },
    { value: "fiado", label: "Fiado", icon: CalendarClock, color: "from-orange-500 to-orange-600" },
    { value: "emprestimo_mercadoria", label: "Empréstimo", icon: Package, color: "from-orange-500 to-orange-600" },
  ];

  const {
    search: multiStockSearch,
    productById: multiStockProductById,
    originByProductId: multiStockOriginById,
    grouped: multiStockGrouped,
  } = useMultiStockProducts();

  // Rascunho persistido do PDV (mantém o carrinho ao trocar de aba/página)
  const draftKey = `pdv_draft_${selectedCompany?.id ?? "none"}`;
  const readDraft = (): Record<string, any> => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const initialDraftRef = useRef<Record<string, any> | null>(null);
  if (initialDraftRef.current === null) initialDraftRef.current = readDraft();
  const initialDraft = initialDraftRef.current;

  const [cart, setCart] = useState<CartItem[]>(() =>
    Array.isArray(initialDraft.cart) ? (initialDraft.cart as CartItem[]) : [],
  );
  const [searchTerm, setSearchTerm] = usePersistentFilter("PDVVendas:searchTerm", "");

  const [barcodeInput, setBarcodeInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>(initialDraft.paymentMethod ?? "dinheiro");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialDraft.selectedCustomerId ?? "");
  const [fiadoDueDate, setFiadoDueDate] = useState<string>("");
  const [selectedContractId, setSelectedContractId] = useState<string>("sem_contrato");
  const [customerOpen, setCustomerOpen] = useState(false);
  const [manualDiscount, setManualDiscount] = useState<number>(initialDraft.manualDiscount ?? 0);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [parcelas, setParcelas] = useState<number>(initialDraft.parcelas ?? 1);
  const [showSuccess, setShowSuccess] = useState(false);
  const [lastSaleTotal, setLastSaleTotal] = useState(0);
  const [showQuoteDialog, setShowQuoteDialog] = useState(false);
  const [loadedQuoteNumber, setLoadedQuoteNumber] = useState<string | null>(initialDraft.loadedQuoteNumber ?? null);
  const [loadedQuoteId, setLoadedQuoteId] = useState<string | null>(initialDraft.loadedQuoteId ?? null);
  const [quoteEditMode, setQuoteEditMode] = useState<boolean>(initialDraft.quoteEditMode ?? false);
  const [loadedQuoteData, setLoadedQuoteData] = useState<Record<string, any> | null>(
    initialDraft.loadedQuoteData ?? null,
  );
  const [itemOrigins, setItemOrigins] = useState<Record<string, any>>(initialDraft.itemOrigins ?? {});

  // Salva o rascunho sempre que algo relevante muda
  useEffect(() => {
    if (!selectedCompany?.id) return;
    try {
      if (cart.length === 0 && !loadedQuoteId && !selectedCustomerId) {
        sessionStorage.removeItem(draftKey);
        return;
      }
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          cart,
          paymentMethod,
          selectedCustomerId,
          manualDiscount,
          parcelas,
          loadedQuoteId,
          loadedQuoteNumber,
          quoteEditMode,
          loadedQuoteData,
          itemOrigins,
        }),
      );
    } catch {}
  }, [
    draftKey,
    selectedCompany?.id,
    cart,
    paymentMethod,
    selectedCustomerId,
    manualDiscount,
    parcelas,
    loadedQuoteId,
    loadedQuoteNumber,
    quoteEditMode,
    loadedQuoteData,
    itemOrigins,
  ]);


  // Carrega uma cotação (edição ou conversão em venda) a partir da aba Cotações
  useEffect(() => {
    const draft = consumeQuoteDraft();
    if (!draft) return;
    setLoadedQuoteId(draft.quote_id || null);
    setLoadedQuoteNumber(draft.quote_number || null);
    setQuoteEditMode(draft.mode === "edicao");
    setLoadedQuoteData({
      quote_number: draft.quote_number,
      customer_name: draft.customer_name,
      customer_document: draft.customer_document,
      customer_phone: draft.customer_phone,
      customer_email: draft.customer_email,
      customer_address: draft.customer_address,
      customer_contact: draft.customer_contact,
      payment_method: draft.payment_method,
      payment_terms: draft.payment_terms,
      delivery_time: draft.delivery_time,
      delivery_place: draft.delivery_place,
      delivery_method: draft.delivery_method,
      incoterm: draft.incoterm,
      warranty: draft.warranty,
      validity_date: draft.validity_date,
      extra_info: draft.extra_info,
      notes: draft.notes,
      freight: draft.freight,
      other_expenses: draft.other_expenses,
    });
    setManualDiscount(Number(draft.discount || 0));
    if (draft.customer_id) setSelectedCustomerId(draft.customer_id);

    setItemOrigins(
      Object.fromEntries(draft.items.filter((i) => i.product_id).map((i) => [i.product_id as string, i.origin])),
    );
    setCart(
      draft.items.map((i) => ({
        product_id: i.product_id || i.key,
        name: i.product_name,
        quantity: i.quantity,
        unit_price: i.unit_price,
        original_price: i.original_price ?? i.unit_price,
        total: i.total,
        is_service: false,
        stock_quantity: i.origin?.available_qty ?? i.quantity,
        kit_instance_id: null,
        _realProductId: i.product_id,
        sku: i.sku ?? null,
        code: i.product_code ?? i.sku ?? null,
        discount_per_unit: 0,
        discount_name: null,
        // preserva o preço e o desconto salvos na cotação
        price_manual: true,
        line_discount: Number(i.discount || 0),
        discount_mode: "valor" as const,
        discount_percent:
          i.quantity * i.unit_price > 0
            ? Math.round((Number(i.discount || 0) / (i.quantity * i.unit_price)) * 10000) / 100
            : 0,
        serial_number: i.serial_numbers?.[0] || null,
        source_company_id: i.origin?.company_id || null,
        image_url: null,
      })),
    );

  }, []);

  /** Itens do carrinho no formato de cotação. */
  const quoteItems = useMemo(
    () =>
      cart.map((item) => ({
        key: item.product_id,
        product_id: item._realProductId || null,
        product_name: item.name,
        product_code: item.code ?? item.sku ?? null,
        sku: item.sku ?? null,
        ncm: null,
        unit: null,
        description: null,
        quantity: item.quantity,
        unit_price: item.unit_price,
        original_price: item.original_price,
        cost: null,
        discount: (item.discount_per_unit || 0) * item.quantity + (item.line_discount || 0),
        total: item.total,
        notes: null,
        serial_numbers: item.serial_number ? [item.serial_number] : [],
        origin: item._realProductId
          ? itemOrigins[item._realProductId] || multiStockOriginById?.get?.(item._realProductId) || null
          : null,
      })),
    [cart, itemOrigins, multiStockOriginById],

  );

  const setSearchTermRef = useRef(setSearchTerm);
  setSearchTermRef.current = setSearchTerm;
  const setBarcodeInputRef = useRef(setBarcodeInput);
  setBarcodeInputRef.current = setBarcodeInput;
  const [kitDisassembleConfirm, setKitDisassembleConfirm] = useState<{
    product: any;
    serialNumber: string;
    kitInstance: any;
    kitName: string;
  } | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const [retroactiveDate, setRetroactiveDate] = useState<string>("");

  // Escolher um cadastro de nota de serviço cria o cliente no PDV, porque a venda só aceita cliente do PDV.
  const pickCustomer = async (c: SelectedCustomer) => {
    setCustomerOpen(false);
    if (!c._tomador) { setSelectedCustomerId(c.id); return; }
    const t = c._tomador;
    const { data, error } = await supabase.from("pdv_customers").insert({
      company_id: selectedCompany!.id, nome: c.nome, cpf_cnpj: c.cpf_cnpj, telefone: c.telefone, email: c.email,
      inscricao_estadual: t.inscricao_estadual ?? null, indicador_ie: t.indicador_ie ?? null,
      endereco_rua: c.endereco_rua, endereco_numero: c.endereco_numero, endereco_complemento: t.endereco_complemento ?? null,
      endereco_bairro: c.endereco_bairro, endereco_cidade: c.endereco_cidade, endereco_uf: c.endereco_uf, endereco_cep: c.endereco_cep,
    } as any).select("id").single();
    if (error || !data) { toast({ title: "Não foi possível usar este cliente no PDV.", variant: "destructive" }); return; }
    queryClient.setQueryData<SelectedCustomer[]>(
      ["pdv-seller-customers", selectedCompany?.id, isAdmin, currentMemberId, isOffline],
      (old) => (old ?? []).map((x) => (x.id === c.id ? { ...c, id: data.id, _tomador: undefined } : x)),
    );
    setSelectedCustomerId(data.id);
    queryClient.invalidateQueries({ queryKey: ["pdv-customers-unified"] });
  };

  const selectedCustomer = useMemo(() => {
    if (!selectedCustomerId || selectedCustomerId === "__none__") return null;
    return sellerCustomers?.find(c => c.id === selectedCustomerId) || null;
  }, [selectedCustomerId, sellerCustomers]);

  const customerLevel = selectedCustomer?.nivel_confianca || "";
  const isCustomerPendente = selectedCustomer?.status_financeiro === "pendente";

  const { data: eligibleContracts = [] } = useQuery({
    queryKey: ["pdv-eligible-contracts", selectedCompany?.id, selectedCustomer?.id],
    enabled: paymentMethod === "fiado" && !!selectedCompany?.id && !!selectedCustomer?.id,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("company_commercial_contract_customers")
        .select("contract:company_commercial_contracts!inner(id,contract_number,title,payment_term_days,payment_condition,status,contract_type,start_date,end_date)")
        .eq("company_id", selectedCompany!.id)
        .eq("customer_id", selectedCustomer!.id);
      if (error) throw error;
      const currentDate = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      return (data || []).map((row: any) => row.contract).filter((contract: any) => contract?.status === "ativo" && contract.contract_type !== "compra" && contract.start_date <= currentDate && (!contract.end_date || contract.end_date >= currentDate));
    },
  });

  useEffect(() => {
    if (selectedContractId === "sem_contrato") return;
    const contract = eligibleContracts.find((item: any) => item.id === selectedContractId);
    if (!contract) return;
    const due = new Date();
    due.setDate(due.getDate() + Number(contract.payment_term_days || 0));
    setFiadoDueDate(due.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
  }, [selectedContractId, eligibleContracts]);

  useEffect(() => {
    setSelectedContractId("sem_contrato");
    setFiadoDueDate("");
  }, [selectedCustomerId]);

  // Fetch customer benefits when a customer is selected
  const { data: customerBenefits = [] } = useQuery({
    queryKey: ["pdv-customer-benefits", selectedCustomer?.id, selectedCompany?.id],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("customer_benefits" as any)
        .select("*")
        .eq("customer_id", selectedCustomer!.id)
        .eq("company_id", selectedCompany!.id)
        .eq("ativo", true) as any);
      if (error) throw error;
      const now = new Date();
      return ((data || []) as any[]).filter((b: any) => {
        if (b.data_fim && new Date(b.data_fim) < now) return false;
        if (b.data_inicio && new Date(b.data_inicio) > now) return false;
        return true;
      });
    },
    enabled: !!selectedCustomer?.id && !!selectedCompany?.id,
  });

  // Fetch product categories for benefit scope matching
  const cartProductIds = useMemo(() => cart.map(i => i._realProductId || i.product_id).filter(Boolean), [cart]);
  const { data: productCategories = [] } = useQuery({
    queryKey: ["pdv-product-categories", cartProductIds],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id, category_id")
        .in("id", cartProductIds);
      return (data || []) as { id: string; category_id: string | null }[];
    },
    enabled: cartProductIds.length > 0,
  });

  // Calculate best benefit discount for an item
  // Uses ref for productCategories to avoid circular dependency: cart → cartProductIds → productCategories → effect → cart
  const getItemBenefitDiscount = useCallback((productId: string, itemPrice: number): { discount: number; benefitName: string; aplicar_no_preco: boolean } | null => {
    if (customerBenefits.length === 0) return null;

    const normalizeId = (value: unknown) => {
      const s = String(value ?? "").trim().replace(/[{}]/g, "").toLowerCase();
      return s;
    };
    const normalizeIdList = (value: unknown): string[] => {
      if (typeof value === "string") {
        // Handle Postgres array string format: "{uuid1,uuid2}"
        const cleaned = value.replace(/[{}]/g, "").trim();
        return cleaned ? cleaned.split(",").map(s => s.trim().toLowerCase()).filter(Boolean) : [];
      }
      if (!Array.isArray(value)) return [];
      return value.map(normalizeId).filter(Boolean);
    };

    // Use ref to get latest productCategories without creating dependency cycle
    const currentProductCategories = productCategoriesRef.current;
    const catMap = currentProductCategories.find((p) => p.id === productId);
    const categoryId = catMap?.category_id ? normalizeId(catMap.category_id) : "";

    let bestDiscount = 0;
    let bestName = "";
    let bestAplicarNoPreco = false;

    for (const b of customerBenefits) {
      if (b.tipo !== "desconto" && b.tipo !== "cupom") continue;

      const scope = String(b.escopo ?? "todos").trim().toLowerCase();
      const pIds = normalizeIdList(b.produtos_ids);
      const cIds = normalizeIdList(b.categorias_ids);

      // Strict scope matching: skip if scope is category but product has no category or doesn't match
      if (scope === "produtos" || scope === "produto") {
        if (!pIds.includes(normalizeId(productId))) continue;
      } else if (scope === "categorias" || scope === "categoria") {
        // Product must have a category AND it must match one of the benefit's categories
        if (!categoryId || cIds.length === 0 || !cIds.includes(categoryId)) continue;
      }
      // scope "todos" passes through

      let disc = 0;
      if (b.tipo_valor === "percentual") {
        disc = itemPrice * (b.valor / 100);
      } else {
        disc = Math.min(b.valor, itemPrice);
      }

      if (disc > bestDiscount) {
        bestDiscount = disc;
        bestName = b.nome;
        bestAplicarNoPreco = !!b.aplicar_no_preco;
      }
    }

    return bestDiscount > 0 ? { discount: bestDiscount, benefitName: bestName, aplicar_no_preco: bestAplicarNoPreco } : null;
  }, [customerBenefits]);

  // Auto-focus barcode input on mount and mark with data attribute
  useEffect(() => {
    barcodeInputRef.current?.focus();
    if (barcodeInputRef.current) {
      barcodeInputRef.current.dataset.barcodeInput = "true";
    }
  }, []);

  // When customer changes, recalculate cart prices based on trust level and benefits
  // Use a ref to track productCategories to avoid the cycle: cart → cartProductIds → productCategories → effect → cart
  const productCategoriesRef = useRef(productCategories);
  productCategoriesRef.current = productCategories;

  useEffect(() => {
    if (!products || cart.length === 0) return;
    
    setCart(prev => {
      const updated = prev.map(item => {
        if (item.price_manual) return item;
        const productId = item._realProductId || item.product_id;
        const product = products.find(p => p.id === productId);
        if (!product) return item;

        const levelPrice = getTrustLevelPrice(product, customerLevel);
        const benefit = getItemBenefitDiscount(productId, levelPrice);
        const finalPrice = benefit ? levelPrice - benefit.discount : levelPrice;

        if (item.unit_price === finalPrice && item.original_price === levelPrice) return item;

        return recalcLine(
          {
            ...item,
            original_price: levelPrice,
            discount_per_unit: benefit?.discount || 0,
            discount_name: benefit?.benefitName || null,
          },
          item.quantity,
          finalPrice,
        );

      });
      // Only update if something actually changed
      const changed = updated.some((item, i) => item !== prev[i]);
      return changed ? updated : prev;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomerId, customerBenefits, productCategories]);

  /** Logo da empresa exibida na coluna do carrinho. */
  const { data: companyLogoUrl } = useQuery({
    queryKey: ["pdv-company-logo", selectedCompany?.id],
    enabled: !!selectedCompany?.id,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data: store } = await (supabase as any)
        .from("company_store_config")
        .select("logo_url")
        .eq("company_id", selectedCompany!.id)
        .maybeSingle();
      if (store?.logo_url) return store.logo_url as string;
      const { data: quoteCfg } = await (supabase as any)
        .from("quote_pdf_settings")
        .select("logo_url")
        .eq("company_id", selectedCompany!.id)
        .maybeSingle();
      return (quoteCfg?.logo_url as string) || null;
    },
  });


  const readLocalProducts = useCallback(async (companyId: string) => {
    const cached = await localDB.products.where("company_id").equals(companyId).toArray();
    return cached
      .filter((p) => p.active !== false && (!p.tipo_item || ["revenda", "acabado"].includes(p.tipo_item)))
      .map((p) => ({ ...(p.raw || {}), id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, stock_quantity: p.stock_quantity }))
      .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
  }, []);

  const { data: products, isLoading } = useQuery({
    queryKey: ["pdv-products", selectedCompany?.id, isOffline],
    retry: false,
    queryFn: async () => {
      if (!selectedCompany?.id) return [];

      // Sem internet: lê o catálogo do banco local do computador
      if (!navigator.onLine) return readLocalProducts(selectedCompany.id);

      try {
        let allProducts: any[] = [];
        let from = 0;
        const pageSize = 1000;
        while (true) {
          const { data, error } = await supabase
            .from("products")
            .select("*")
            .eq("company_id", selectedCompany.id)
            .eq("active", true)
            // PDV vende apenas itens de revenda (matéria-prima, uso e consumo, ativos etc. ficam fora)
            .or("tipo_item.is.null,tipo_item.in.(revenda,acabado)")
            .order("name")
            .range(from, from + pageSize - 1);
          if (error) throw error;
          if (!data || data.length === 0) break;
          allProducts = allProducts.concat(data);
          if (data.length < pageSize) break;
          from += pageSize;
        }

        // Espelha no banco local para permitir venda offline
        cacheProductsLocally(selectedCompany.id, allProducts).catch(() => {});
        return allProducts;
      } catch (err) {
        // Rede instável/queda no meio da consulta: cai para o catálogo local
        const local = await readLocalProducts(selectedCompany.id);
        if (local.length > 0) return local;
        throw err;
      }
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: kitInstances } = useQuery({
    queryKey: ["pdv-kit-instances-sn", selectedCompany?.id, isOffline],
    retry: false,
    queryFn: async () => {
      if (!selectedCompany?.id || !navigator.onLine) return [];
      const { data, error } = await supabase
        .from("kit_instances")
        .select(`
          id, name, serial_number, status,
          product_kits (id, name, sku, price, price_bronze, price_prata, price_ouro, product_kit_items (product_id, quantity)),
          kit_instance_serials (
            product_id,
            product_serial_numbers (serial_number)
          )
        `)
        .eq("company_id", selectedCompany.id)
        .eq("status", "montado");
      if (error) throw error;
      return data;
    },
    enabled: !!selectedCompany?.id,
  });

  const { data: productSerials } = useQuery({
    queryKey: ["pdv-product-serials", selectedCompany?.id, isOffline],
    retry: false,
    queryFn: async () => {
      if (!selectedCompany?.id || !navigator.onLine) return [];
      let allSerials: any[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from("product_serial_numbers")
          .select("id, serial_number, product_id, status")
          .eq("company_id", selectedCompany.id)
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allSerials = allSerials.concat(data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return allSerials;
    },
    enabled: !!selectedCompany?.id,
  });

  // Helper: get price based on trust level
  const getTrustLevelPrice = (product: any, level: string): number => {
    const levelKey = `price_${level}`;
    const levelPrice = Number(product[levelKey]);
    if (levelPrice && levelPrice > 0) return levelPrice;
    return Number(product.price);
  };

  // Consume pending scan from layout only when products are ready
  useEffect(() => {
    if (!consumePendingScan || !pendingScanCode || !products) return;

    const code = consumePendingScan();
    if (!code) return;

    findAndAddProductRef.current(code);
  }, [pendingScanCode, consumePendingScan, products]);

  const finalizeSaleMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCompany?.id || cart.length === 0) {
        throw new Error("Carrinho vazio ou empresa não selecionada");
      }

      if (isCustomerRequired && !selectedCustomer) {
        throw new Error(t.pdvCustomerRequiredError || "Selecione um cliente para finalizar a venda.");
      }
      if (paymentMethod === "fiado" && !selectedCustomer) throw new Error("Selecione o cliente da venda fiada.");
      if (selectedContractId !== "sem_contrato" && !fiadoDueDate) throw new Error("Informe a data prevista de recebimento do contrato.");
      if (selectedContractId !== "sem_contrato" && !eligibleContracts.some((contract: any) => contract.id === selectedContractId)) throw new Error("Este contrato não está disponível para o cliente selecionado.");

      const cartSubtotal = cart.reduce((sum, item) => sum + item.total, 0);
      const boletoFee = paymentMethod === "boleto" ? cartSubtotal * (taxaBoletoPercent / 100) : 0;
      const subtotalWithFee = cartSubtotal + boletoFee;
      const total = subtotalWithFee - manualDiscount;
      const isLoan = paymentMethod === "emprestimo_mercadoria";

      const customerName = selectedCustomer?.nome || null;

      // ===== Venda offline: grava na fila local e imprime cupom não fiscal =====
      if (!navigator.onLine) {
        if (isLoan) {
          throw new Error("Empréstimo de mercadoria não está disponível sem internet.");
        }
        if (paymentMethod === "fiado") {
          throw new Error("Venda fiada precisa de internet para validar o contrato e gerar o controle financeiro.");
        }
        const opId = crypto.randomUUID();
        const localNumber = await nextLocalNumber(selectedCompany.id);
        const deviceId = await getDeviceId();

        const items = cart.map((item) => ({
          product_id: item._realProductId !== undefined ? item._realProductId : item.product_id,
          product_name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total: item.total,
          serial_number: item.serial_number || null,
          kit_instance_id: item.kit_instance_id || null,
          is_service: item.is_service || false,
          source_company_id: item.source_company_id || itemOrigins[item.product_id]?.company_id || null,
        }));

        await enqueueOperation({
          id: opId,
          company_id: selectedCompany.id,
          branch_id: null,
          device_id: deviceId,
          type: "sale",
          payload: {
            customer_id: selectedCustomer?.id || null,
            customer_name: customerName,
            customer_document: (selectedCustomer as any)?.cpf_cnpj || null,
            subtotal: cartSubtotal + boletoFee,
            discount: manualDiscount,
            total,
            payment_method: paymentMethod,
            contract_id: paymentMethod === "fiado" && selectedContractId !== "sem_contrato" ? selectedContractId : null,
            due_date: paymentMethod === "fiado" ? fiadoDueDate || null : null,
            payment_status: paymentMethod === "fiado" ? "pendente" : "pago",
            amount_paid: paymentMethod === "fiado" ? 0 : total,
            parcelas,
            quote_id: loadedQuoteId || null,
            notes: `Venda offline ${localNumber}`,
            items,
          },
          local_number: localNumber,
        });

        // Reflete a baixa no estoque local para não vender além do disponível
        for (const item of items) {
          if (!item.is_service && item.product_id) {
            await applyLocalStockDelta(item.product_id, -Number(item.quantity || 0));
          }
        }

        return {
          id: opId,
          total,
          sale_number: localNumber,
          _offline: true,
        } as any;
      }


      if (isLoan) {
        // Create merchandise loan - no revenue generated
        const { data: loan, error: loanError } = await supabase
          .from("merchandise_loans")
          .insert({
            company_id: selectedCompany.id,
            customer_name: customerName,
            status: "emprestado",
          })
          .select()
          .single();

        if (loanError) throw loanError;

        // Create loan items and debit stock
        for (const item of cart) {
          const productId = item._realProductId !== undefined ? item._realProductId : item.product_id;

          await supabase.from("merchandise_loan_items").insert({
            loan_id: loan.id,
            product_id: productId,
            quantity: item.quantity,
          });

          // Debit stock via stock movement
          if (!item.is_service) {
            await supabase.from("stock_movements").insert({
              company_id: selectedCompany.id,
              product_id: productId,
              type: "emprestimo",
              quantity: item.quantity,
              notes: `Empréstimo de mercadoria - Cliente: ${customerName || "N/A"}`,
              created_by: user?.id,
            });
          }
        }

        return { id: loan.id, total: 0, _isLoan: true };
      }

      // Regular sale flow
      const totalBenefitDiscount = cart.reduce((sum, item) => sum + (item.discount_per_unit * item.quantity), 0);

      const salePayload: any = {
          company_id: selectedCompany.id,
          customer_id: selectedCustomer?.id || null,
          customer_name: customerName,
          customer_document: (selectedCustomer as any)?.cpf_cnpj || null,
          subtotal: cartSubtotal + boletoFee,
          discount: manualDiscount,
          total,
          payment_method: paymentMethod,
          contract_id: paymentMethod === "fiado" && selectedContractId !== "sem_contrato" ? selectedContractId : null,
          due_date: paymentMethod === "fiado" ? fiadoDueDate || null : null,
          payment_status: paymentMethod === "fiado" ? "pendente" : "pago",
          amount_paid: paymentMethod === "fiado" ? 0 : total,
          parcelas,
          sold_by: user?.id,
          quote_id: loadedQuoteId || null,
        };

      // Retroactive date (admin only)
      if (isAdmin && retroactiveDate) {
        salePayload.created_at = new Date(retroactiveDate + "T12:00:00").toISOString();
      }

      const { data: sale, error: saleError } = await supabase
        .from("sales")
        .insert(salePayload)
        .select()
        .single();

      if (saleError) throw saleError;

      const saleItems = cart.map((item) => ({
        sale_id: sale.id,
        product_id: item._realProductId !== undefined ? item._realProductId : item.product_id,
        product_name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        total: item.total,
        kit_instance_id: item.kit_instance_id || null,
        serial_number: item.serial_number || null,
        source_company_id: item.source_company_id || itemOrigins[item.product_id]?.company_id || null,
      }));

      const { error: itemsError } = await supabase
        .from("sale_items")
        .insert(saleItems);

      if (itemsError) throw itemsError;

      // Create delivery entry (stock will only be deducted when delivery is confirmed)
      const { error: deliveryError } = await supabase
        .from("pdv_deliveries")
        .insert({
          company_id: selectedCompany.id,
          sale_id: sale.id,
          endereco_rua: "Retirada no local",
          status: "venda",
          taxa_entrega: 0,
        });

      if (deliveryError) throw deliveryError;

      // Upload receipt if provided
      let comprovanteUrl: string | null = null;
      if (receiptFile) {
        const ext = receiptFile.name.split(".").pop();
        const path = `comprovantes/${selectedCompany.id}/${Date.now()}_${sale.sale_number}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("order-receipts")
          .upload(path, receiptFile);
        if (!uploadError) {
          const { data: urlData } = supabase.storage
            .from("order-receipts")
            .getPublicUrl(path);
          comprovanteUrl = urlData?.publicUrl || null;
        }
      }

      // Create store_orders entries so PDV sales appear in order management
      if (selectedCustomer) {
        const storeOrderItems = cart.map((item) => ({
          company_id: selectedCompany.id,
          customer_id: selectedCustomer.id,
          product_id: (item._realProductId !== undefined ? item._realProductId : item.product_id) || null,
          produto_nome: item.name,
          quantidade: item.quantity,
          preco_unitario: item.unit_price,
          preco_original: item.original_price,
          preco_total: item.total,
          forma_pagamento: paymentMethod,
          parcelas,
          status: "confirmado",
          forma_entrega: "retirada",
          desconto_valor: item.discount_per_unit * item.quantity > 0 ? item.discount_per_unit * item.quantity : null,
          desconto_nome: item.discount_name || null,
          vendedor_id: currentMemberId || null,
          observacao: "Venda PDV #" + sale.sale_number,
          comprovante_url: comprovanteUrl,
        }));

        const { error: storeOrderError } = await supabase
          .from("store_orders")
          .insert(storeOrderItems);

        if (storeOrderError) console.error("Store order creation error:", storeOrderError);
      }

       if (paymentMethod === "fiado") {
         const financialDate = fiadoDueDate || new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
         try {
           await createReceitaFromSale({
             companyId: selectedCompany.id,
             saleId: sale.id,
             valor: total,
             descricao: `Venda PDV #${sale.sale_number}${selectedCustomer?.nome ? ` · ${selectedCustomer.nome}` : ""}`,
             data: financialDate,
             pago: false,
             natureza: cart.some((item) => !item.is_service) ? "mercadoria" : "servico",
             observacao: fiadoDueDate ? "Venda fiada com previsão de recebimento" : "Receita pendente sem previsão de recebimento",
           });
         } catch (error) {
           console.error("[PDV] falha ao lançar venda fiada no financeiro:", error);
           toast({ title: "Venda concluída", description: "O lançamento financeiro precisa ser sincronizado." });
         }
       }

      return sale;
    },
    onSuccess: (result: any) => {
      if (result?._offline) {
        setLastSaleTotal(result.total);
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 3000);
        toast({
          title: `Venda offline ${result.sale_number}`,
          description: "Registrada no computador. Será enviada automaticamente quando a internet voltar. Cupom não fiscal.",
        });
        setCart([]);
        setSelectedCustomerId("");
        setManualDiscount(0);
        setParcelas(1);
        setPaymentMethod("dinheiro");
       setFiadoDueDate("");
       setSelectedContractId("sem_contrato");
        setReceiptFile(null);
        setRetroactiveDate("");
        queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
        barcodeInputRef.current?.focus();
        return;
      }
      // Cotação convertida em venda
      if (loadedQuoteId && !result._isLoan) {
        (async () => {
          await (supabase as any)
            .from("quotes")
            .update({ status: "convertida", converted_sale_id: result.id, converted_at: new Date().toISOString() })
            .eq("id", loadedQuoteId);
          await (supabase as any).from("quote_history").insert({
            quote_id: loadedQuoteId,
            action: "conversao",
            new_value: `Venda ${result.id}`,
            user_id: profile?.id || null,
            user_name: (profile as any)?.full_name || null,
          });
          queryClient.invalidateQueries({ queryKey: ["quotes", selectedCompany?.id] });
          setLoadedQuoteId(null);
          setLoadedQuoteNumber(null);
        })();
      }
      if (result._isLoan) {

        toast({
          title: t.loanRegistered,
          description: t.loanRegisteredDesc,
        });
      } else {
        setLastSaleTotal(result.total);
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 3000);

        // NF-e emission is handled via /v1/product-invoices from Financeiro > Pedidos.
        // The /v1/orders flow was removed to prevent duplicate/conflicting emissions.

      }
      
      setCart([]);
      setSelectedCustomerId("");
      setManualDiscount(0);
      setParcelas(1);
      setPaymentMethod("dinheiro");
      setFiadoDueDate("");
      setSelectedContractId("sem_contrato");
      setReceiptFile(null);
      setRetroactiveDate("");
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-sales"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-deliveries"] });
      queryClient.invalidateQueries({ queryKey: ["merchandise-loans"] });
      queryClient.invalidateQueries({ queryKey: ["store-orders"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      barcodeInputRef.current?.focus();
    },
    onError: (error) => {
      toast({
        title: "Erro ao finalizar",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Disassemble kit and then add the individual product to cart
  const disassembleAndSellMutation = useMutation({
    mutationFn: async ({ kitInstance, product }: { kitInstance: any; product: any }) => {
      if (!selectedCompany?.id) throw new Error("Empresa não selecionada");

      const kitItems = (kitInstance.product_kits as any)?.product_kit_items || [];

      // Return stock for each product in the kit
      for (const item of kitItems) {
        await supabase.from("stock_movements").insert({
          company_id: selectedCompany.id,
          product_id: item.product_id,
          type: "entrada",
          quantity: item.quantity,
          notes: `${t.kitDisassemblyForSaleNote}: ${(kitInstance.product_kits as any)?.name || "Kit"}`,
          created_by: user?.id,
        });
      }

      // Update serial numbers linked to this kit instance back to 'disponivel'
      const { data: kitSerials } = await supabase
        .from("kit_instance_serials")
        .select("serial_number_id")
        .eq("kit_instance_id", kitInstance.id);

      if (kitSerials && kitSerials.length > 0) {
        const serialIds = kitSerials.map((s: any) => s.serial_number_id);
        await supabase
          .from("product_serial_numbers")
          .update({ status: "disponivel", updated_at: new Date().toISOString() })
          .in("id", serialIds);
      }

      // Update kit instance status
      const { error: updateError } = await supabase
        .from("kit_instances")
        .update({ status: "desmontado", disassembled_at: new Date().toISOString() })
        .eq("id", kitInstance.id);
      if (updateError) throw updateError;

      return { product, kitInstanceId: kitInstance.id };
    },
    onSuccess: ({ product, kitInstanceId }) => {
      queryClient.invalidateQueries({ queryKey: ["pdv-kit-instances-sn"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
      queryClient.invalidateQueries({ queryKey: ["pdv-products-stock"] });
      queryClient.invalidateQueries({ queryKey: ["kit-instances"] });
      queryClient.invalidateQueries({ queryKey: ["stock-movements"] });
      setKitDisassembleConfirm(null);
      
      // Refetch products before adding to cart since stock changed
      setTimeout(() => {
        const originalProduct = products?.find(p => p.id === product.id);
        if (originalProduct) {
          addToCart(originalProduct, kitInstanceId);
        }
      }, 500);
      
      toast({
        title: "Kit desmontado",
        description: "O kit foi desfeito e o produto está disponível para venda.",
      });
    },
    onError: (error) => {
      toast({
        title: "Erro ao desmontar kit",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleProductClick = (product: any, priceOverride?: number, opts?: AddToCartOptions) => {
    if (product._isSerialMatch && product._kitInstanceId) {
      // Product is inside a kit - show confirmation
      setKitDisassembleConfirm({
        product,
        serialNumber: product._matchedSN || "",
        kitInstance: product._kitInstance,
        kitName: product._kitName || "Kit",
      });
      return;
    }
    // For kit items, pass the kit_instance_id
    if (product._isKit && product._kitInstanceId) {
      addToCart(product, product._kitInstanceId, null, priceOverride, opts);
      return;
    }

    // If the product has no stock but exists inside a kit, offer to disassemble
    if (!product.is_service && Number(product.stock_quantity) <= 0 && kitInstances) {
      const kitWithProduct = kitInstances.find((inst) => {
        const kitItems = (inst.product_kits as any)?.product_kit_items || [];
        return kitItems.some((item: any) => item.product_id === product.id);
      });
      if (kitWithProduct) {
        setKitDisassembleConfirm({
          product,
          serialNumber: "",
          kitInstance: kitWithProduct,
          kitName: (kitWithProduct.product_kits as any)?.name || "Kit",
        });
        return;
      }
    }

    addToCart(product, undefined, null, priceOverride, opts);
  };

  const addToCart = (
    product: any,
    kitInstanceId?: string,
    serialNumber?: string | null,
    priceOverride?: number,
    opts?: AddToCartOptions,
  ) => {
    const isKitProduct = product._isKit === true;
    const actualProductId = isKitProduct ? null : product.id;
    const cartKey = isKitProduct
      ? `kit-${kitInstanceId}`
      : serialNumber
        ? `${product.id}__sn-${serialNumber}`
        : product.id;

    // Resolve price based on trust level
    const basePrice = isKitProduct
      ? (() => {
          const kit = product;
          const kp = (kit as any);
          const levelKey = `price_${customerLevel}`;
          const lp = Number(kp[levelKey]);
          return lp > 0 ? lp : Number(product.price);
        })()
      : getTrustLevelPrice(product, customerLevel);

    // Check for benefit discount
    const benefit = !isKitProduct ? getItemBenefitDiscount(product.id, basePrice) : null;
    const hasOverride = typeof priceOverride === "number" && !isNaN(priceOverride) && priceOverride >= 0;
    const finalPrice = hasOverride ? priceOverride! : (benefit ? basePrice - benefit.discount : basePrice);
    const addQty = Math.max(1, Math.floor(opts?.quantity || 1));
    const discountMode = opts?.discountMode;
    const discountPercent = opts?.discountPercent || 0;
    const discountValue = opts?.discountValue || 0;
    const hasDiscount = !!discountMode && (discountPercent > 0 || discountValue > 0);

    setCart((prev) => {
      const existingItem = prev.find((item) => item.product_id === cartKey);

      if (existingItem) {
        const nextQty = existingItem.quantity + addQty;
        if (!product.is_service && nextQty > Number(product.stock_quantity)) {
          toast({
            title: "Estoque insuficiente",
            description: `Quantidade disponível: ${product.stock_quantity}`,
            variant: "destructive",
          });
          return prev;
        }

        return prev.map((item) => {
          if (item.product_id !== cartKey) return item;
          const unit = hasOverride ? priceOverride! : item.unit_price;
          const merged: CartItem = {
            ...item,
            price_manual: hasOverride ? true : item.price_manual,
            ...(hasDiscount
              ? {
                  discount_mode: discountMode,
                  discount_percent: discountMode === "percent" ? discountPercent : item.discount_percent,
                  line_discount: discountMode === "valor" ? discountValue * nextQty : item.line_discount,
                }
              : {}),
          };
          return recalcLine(merged, nextQty, unit);
        });
      }

      const newItem: CartItem = {
        product_id: cartKey,
        name: product.name,
        quantity: addQty,
        unit_price: finalPrice,
        original_price: basePrice,
        total: finalPrice * addQty,
        is_service: product.is_service,
        stock_quantity: Number(product.stock_quantity),
        kit_instance_id: kitInstanceId || null,
        _realProductId: actualProductId,
        sku: product.sku || null,
        code: (product as any).code ?? product.sku ?? null,
        discount_per_unit: benefit?.discount || 0,
        discount_name: benefit?.benefitName || null,
        serial_number: serialNumber || null,
        image_url: (product as any).image_url || null,
        price_manual: hasOverride || undefined,
        discount_mode: discountMode || "percent",
        discount_percent: discountMode === "percent" ? discountPercent : 0,
        line_discount: discountMode === "valor" ? discountValue * addQty : 0,
      };

      return [...prev, recalcLine(newItem, addQty, finalPrice)];
    });

    setBarcodeInput("");
    setSearchTerm("");
    barcodeInputRef.current?.focus();
  };


  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product_id !== productId) return item;

          const newQuantity = item.quantity + delta;
          if (newQuantity <= 0) return null;

          if (!item.is_service && newQuantity > item.stock_quantity) {
            toast({
              title: "Estoque insuficiente",
              variant: "destructive",
            });
            return item;
          }

          return recalcLine(item, newQuantity, item.unit_price);
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const setQuantityDirect = (productId: string, newQuantity: number) => {
    if (isNaN(newQuantity) || newQuantity <= 0) return;
    setCart((prev) =>
      prev.map((item) => {
        if (item.product_id !== productId) return item;
        const qty = Math.floor(newQuantity);
        if (!item.is_service && qty > item.stock_quantity) {
          toast({ title: "Estoque insuficiente", variant: "destructive" });
          return item;
        }
        return recalcLine(item, qty, item.unit_price);
      })
    );
  };

  /** Edita o valor unitário de um item já no carrinho. */
  const setUnitPriceDirect = (productId: string, raw: string) => {
    setPriceDrafts((d) => ({ ...d, [productId]: raw }));
    const newPrice = parseFloat(raw.replace(",", "."));
    if (isNaN(newPrice) || newPrice < 0) return;
    setCart((prev) =>
      prev.map((item) =>
        item.product_id === productId
          ? { ...recalcLine(item, item.quantity, newPrice), price_manual: true }
          : item
      )
    );
  };

  const commitUnitPrice = (productId: string) => {
    setPriceDrafts((d) => {
      const next = { ...d };
      delete next[productId];
      return next;
    });
  };

  /** Desconto manual por item do carrinho (percentual por padrão, ou em R$). */
  const [discountDrafts, setDiscountDrafts] = useState<Record<string, string>>({});

  const setLineDiscountDirect = (productId: string, raw: string) => {
    setDiscountDrafts((d) => ({ ...d, [productId]: raw }));
    const parsed = parseFloat(raw.replace(",", "."));
    const value = isNaN(parsed) || parsed < 0 ? 0 : parsed;
    setCart((prev) =>
      prev.map((item) => {
        if (item.product_id !== productId) return item;
        if (item.discount_mode === "valor") {
          return recalcLine({ ...item, line_discount: value }, item.quantity, item.unit_price);
        }
        return recalcLine(
          { ...item, discount_percent: Math.min(value, 100) },
          item.quantity,
          item.unit_price,
        );
      })
    );
  };

  /** Alterna entre desconto em % e em R$ mantendo o valor equivalente. */
  const toggleDiscountMode = (productId: string) => {
    setDiscountDrafts((d) => {
      const next = { ...d };
      delete next[productId];
      return next;
    });
    setCart((prev) =>
      prev.map((item) => {
        if (item.product_id !== productId) return item;
        const bruto = item.quantity * item.unit_price;
        if (item.discount_mode === "valor") {
          const pct = bruto > 0 ? ((item.line_discount || 0) / bruto) * 100 : 0;
          return recalcLine(
            { ...item, discount_mode: "percent", discount_percent: Math.round(pct * 100) / 100 },
            item.quantity,
            item.unit_price,
          );
        }
        return recalcLine(
          { ...item, discount_mode: "valor", line_discount: item.line_discount || 0 },
          item.quantity,
          item.unit_price,
        );
      })
    );
  };

  const commitLineDiscount = (productId: string) => {
    setDiscountDrafts((d) => {
      const next = { ...d };
      delete next[productId];
      return next;
    });

  };




  const moveCartItem = (index: number, direction: -1 | 1) => {
    setCart((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleCartDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setCart((prev) => {
      const from = prev.findIndex((i) => i.product_id === active.id);
      const to = prev.findIndex((i) => i.product_id === over.id);
      if (from < 0 || to < 0) return prev;
      return arrayMove(prev, from, to);
    });
  };


  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product_id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setSelectedCustomerId("");
    setManualDiscount(0);
    barcodeInputRef.current?.focus();
  };

  const normalizeScanCode = (value: string) => String(value ?? "").trim();

  const submitBarcodeCode = (rawCode?: string) => {
    const raw = normalizeScanCode(rawCode ?? barcodeInputRef.current?.value ?? barcodeInput);
    if (!raw) return;
    findAndAddProduct(raw);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitBarcodeCode();
  };

  const findAndAddProduct = (code: string, attempt = 0) => {
    const normalizedCode = normalizeScanCode(code);
    const normalizedCodeLower = normalizedCode.toLowerCase();

    if (!normalizedCode) return;

    if (!products) {
      if (attempt < 8) {
        setTimeout(() => findAndAddProduct(normalizedCode, attempt + 1), 80);
      }
      return;
    }

    // Search by barcode or SKU first (string-safe, case-insensitive for SKU)
    const product = products.find((p) => {
      const barcode = normalizeScanCode(String(p.barcode ?? ""));
      const sku = normalizeScanCode(String(p.sku ?? "")).toLowerCase();
      return barcode === normalizedCode || sku === normalizedCodeLower;
    });

    if (product) {
      addToCart(product);
      return;
    }

    // Search by serial number
    const serialMatch = productSerials?.find(
      (s) => normalizeScanCode(String(s.serial_number ?? "")).toLowerCase() === normalizedCodeLower
    );
    if (serialMatch) {
      const serialProduct = products.find((p) => p.id === serialMatch.product_id);
      if (serialProduct) {
        // Check if this SN belongs to a kit
        let kitInstanceForProduct: any = null;
        for (const inst of (kitInstances || [])) {
          const found = (inst.kit_instance_serials || []).some((s: any) =>
            normalizeScanCode(String(s.product_serial_numbers?.serial_number || "")).toLowerCase() === normalizedCodeLower
          );
          if (found) {
            kitInstanceForProduct = inst;
            break;
          }
        }

        if (kitInstanceForProduct) {
          setKitDisassembleConfirm({
            product: serialProduct,
            serialNumber: normalizedCode,
            kitInstance: kitInstanceForProduct,
            kitName: (kitInstanceForProduct.product_kits as any)?.name || "Kit",
          });
        } else {
          addToCart(serialProduct);
        }
        setBarcodeInput("");
        setSearchTerm("");
        return;
      }
    }

    toast({
      title: "Produto não encontrado",
      description: `Código: ${normalizedCode}`,
      variant: "destructive",
    });
    setBarcodeInput("");
    setSearchTerm("");
  };

  // Keep ref in sync so global keydown listener can call latest version
  findAndAddProductRef.current = findAndAddProduct;

  const handleCameraScan = (barcode: string) => {
    findAndAddProduct(barcode);
  };

  const matchedKitProducts = useMemo(() => {
    if (!searchTerm.trim() || !kitInstances) return [];
    const term = searchTerm.toLowerCase();
    const matched = kitInstances.filter((inst) => {
      if ((inst.serial_number || "").toLowerCase().includes(term)) return true;
      return (inst.kit_instance_serials || []).some((s: any) =>
        (s.product_serial_numbers?.serial_number || "").toLowerCase().includes(term)
      );
    });
    return matched.map((inst) => {
      const componentSNs = (inst.kit_instance_serials || [])
        .map((s: any) => s.product_serial_numbers?.serial_number)
        .filter(Boolean);
      const kit = inst.product_kits as any;
      const kitPrice = (() => {
        const levelKey = `price_${customerLevel}`;
        const lp = Number(kit?.[levelKey]);
        return lp > 0 ? lp : Number(kit?.price || 0);
      })();
      return {
        id: `kit-instance-${inst.id}`,
        _kitInstanceId: inst.id,
        name: `🧰 ${kit?.name || "Kit"}${inst.name ? ` - ${inst.name}` : ""}`,
        price: kitPrice,
        stock_quantity: 1,
        is_service: false,
        barcode: inst.serial_number || null,
        sku: kit?.sku || inst.serial_number || null,
        active: true,
        _isKit: true,
        _kitSN: inst.serial_number || null,
        _componentSNs: componentSNs,
      };
    });
  }, [searchTerm, kitInstances, customerLevel]);

  const matchedSerialProducts = useMemo(() => {
    if (!searchTerm.trim() || !productSerials || !products || !kitInstances) return [];
    const term = searchTerm.toLowerCase();
    const matchedSerials = productSerials.filter((s) =>
      s.serial_number.toLowerCase().includes(term)
    );
    if (matchedSerials.length === 0) return [];
    
    const matchedProductIds = new Set(matchedSerials.map((s) => s.product_id));
    return products
      .filter((p) => matchedProductIds.has(p.id))
      .map((p) => {
        const sns = matchedSerials.filter((s) => s.product_id === p.id).map((s) => s.serial_number);
        
        // Check if any of these SNs belong to a kit instance
        let kitInstanceForProduct: any = null;
        let matchedSN = sns[0] || "";
        for (const inst of (kitInstances || [])) {
          const found = (inst.kit_instance_serials || []).some((s: any) =>
            sns.includes(s.product_serial_numbers?.serial_number || "")
          );
          if (found) {
            kitInstanceForProduct = inst;
            break;
          }
        }

        return {
          ...p,
          id: p.id,
          name: kitInstanceForProduct
            ? `📦 ${p.name} (SN: ${sns.join(", ")}) — no kit "${(kitInstanceForProduct.product_kits as any)?.name || "Kit"}"`
            : `📦 ${p.name} (SN: ${sns.join(", ")})`,
          _isSerialMatch: true,
          _kitInstanceId: kitInstanceForProduct?.id || null,
          _kitInstance: kitInstanceForProduct,
          _kitName: kitInstanceForProduct ? ((kitInstanceForProduct.product_kits as any)?.name || "Kit") : null,
          _matchedSN: matchedSN,
        };
      });
  }, [searchTerm, productSerials, products, kitInstances]);

  const filteredProducts = useMemo(() => {
    if (!searchTerm.trim()) return products || [];
    const serialMatchIds = new Set(matchedSerialProducts.map((p) => p.id));
    const productResults = products?.filter(
      (p) =>
        !serialMatchIds.has(p.id) && (
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.sku?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.barcode?.includes(searchTerm)
        )
    ) || [];
    return [...matchedKitProducts, ...matchedSerialProducts, ...productResults];
  }, [products, searchTerm, matchedKitProducts, matchedSerialProducts]);

  /** Resultados da empresa atual (somente quando há busca ativa). */
  const searchResults = useMemo(
    () => (searchTerm.trim() ? filteredProducts.slice(0, 40) : []),
    [filteredProducts, searchTerm],
  );

  /** Resultados dos demais estoques/estabelecimentos acessíveis (unidades/filiais). */
  const externalResults = useMemo(() => {
    if (!searchTerm.trim()) return [];
    const localIds = new Set((products || []).map((p: any) => p.id));
    const out: any[] = [];

    for (const item of multiStockSearch(searchTerm, 80)) {
      // mantém apenas origens que NÃO são da empresa/estoque já listado acima
      const origins = item.origins.filter(
        (o) => o.company_id !== selectedCompany?.id && !localIds.has(o.product_id),
      );
      if (origins.length === 0) continue;

      const top = origins[0];
      const primary = multiStockProductById.get(top.product_id) || item.primary;
      out.push({
        ...item,
        origins,
        primary,
        price: top.price || item.price,
        totalAvailable: origins.reduce((s, o) => s + (Number(o.available_qty) || 0), 0),
      });
    }

    return out.slice(0, 40);
  }, [searchTerm, multiStockSearch, multiStockProductById, products, selectedCompany?.id]);




  const cartSubtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const totalBenefitDiscount = cart.reduce((sum, item) => sum + (item.discount_per_unit * item.quantity), 0);
  const boletoFee = paymentMethod === "boleto" ? cartSubtotal * (taxaBoletoPercent / 100) : 0;
  const subtotalWithFee = cartSubtotal + boletoFee;
  const total = subtotalWithFee - manualDiscount;
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // ===== Bottom detail panel (selected product preview) =====
  const [detailProduct, setDetailProduct] = useState<any | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [detailDiscount, setDetailDiscount] = useState(0);
  const [detailDiscountMode, setDetailDiscountMode] = useState<"percent" | "value">("percent");
  const [detailSnSearch, setDetailSnSearch] = usePersistentFilter("PDVVendas:detailSnSearch", "");
  const [detailSelectedSNs, setDetailSelectedSNs] = useState<string[]>([]);
  /** Valor unitário editável (string vazia = usar preço da tabela) */
  const [detailPriceInput, setDetailPriceInput] = useState<string>("");

  const detailTablePrice = detailProduct
    ? (detailProduct._isKit ? Number(detailProduct.price) : getTrustLevelPrice(detailProduct, customerLevel))
    : 0;
  const detailPriceEdited = detailPriceInput.trim() !== "" && !isNaN(parseFloat(detailPriceInput.replace(",", ".")));
  const detailBasePrice = detailPriceEdited
    ? Math.max(0, parseFloat(detailPriceInput.replace(",", ".")))
    : detailTablePrice;
  const detailDiscountValue = detailDiscountMode === "percent"
    ? detailBasePrice * (detailDiscount / 100)
    : detailDiscount;
  const detailUnitPrice = Math.max(0, detailBasePrice - detailDiscountValue);
  const detailLineTotal = detailUnitPrice * detailQty;

  const detailAvailableSerials = useMemo(() => {
    if (!detailProduct || !productSerials) return [] as any[];
    const term = detailSnSearch.trim().toLowerCase();
    return productSerials
      .filter((s: any) => s.product_id === detailProduct.id && s.status === "disponivel")
      .filter((s: any) => !term || String(s.serial_number).toLowerCase().includes(term))
      .slice(0, 30);
  }, [detailProduct, productSerials, detailSnSearch]);

  const openDetail = (product: any) => {
    setDetailProduct(product);
    setDetailQty(1);
    setDetailDiscount(0);
    setDetailSnSearch("");
    setDetailSelectedSNs([]);
    setDetailPriceInput("");
  };

  const handleDetailAddToCart = (keepOpen: boolean) => {
    if (!detailProduct) return;
    // O preço unitário vai "bruto" (sem desconto) e o desconto é enviado como
    // desconto de linha, para aparecer nas colunas Valor e Desconto do carrinho.
    const opts: AddToCartOptions = {
      discountMode: detailDiscountMode === "percent" ? "percent" : "valor",
      discountPercent: detailDiscountMode === "percent" ? detailDiscount : 0,
      discountValue: detailDiscountMode === "percent" ? 0 : detailDiscount,
    };
    if (detailSelectedSNs.length > 0) {
      // Add one cart line per selected SN
      detailSelectedSNs.forEach((sn) =>
        addToCart(detailProduct, undefined, sn, detailBasePrice, { ...opts, quantity: 1 })
      );
    } else {
      handleProductClick(detailProduct, detailBasePrice, { ...opts, quantity: detailQty });
    }
    if (!keepOpen) setDetailProduct(null);
  };



  // Display trust level info
  const levelDisplay = selectedCustomer ? getTrustLevelDisplay(customerLevel, trustConfig) : null;


  return (
    <div className="relative min-h-[calc(100vh-120px)] flex flex-col">
      {/* Success Overlay */}
      {showSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md animate-in fade-in duration-200">
          <div className="p-10 rounded-none shadow-2xl text-center animate-in zoom-in duration-300 bg-gradient-to-br from-emerald-500 to-emerald-600 text-white">
            <div className="w-20 h-20 mx-auto mb-5 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm">
              <Check className="h-12 w-12" />
            </div>
            <h2 className="text-3xl font-bold mb-2">{t.saleFinalized}</h2>
          </div>
        </div>
      )}


      {/* TWO-COLUMN BODY: products grid (left) + cart (right) */}
      <div className="grid lg:grid-cols-[1fr_420px] gap-3 flex-1 min-h-0">

        {/* LEFT COLUMN: search + products grid */}
        <div className="flex flex-col gap-2 min-w-0">
      <div className="p-0">

        <form onSubmit={handleBarcodeSubmit} className="flex items-end gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
            <Input
              ref={barcodeInputRef}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setBarcodeInput(e.target.value);
              }}
              onKeyDown={(e) => {
                const isScannerTerminator =
                  e.key === "Enter" || e.key === "NumpadEnter" || e.key === "Tab";
                if (!isScannerTerminator) return;

                const currentValue = (barcodeInputRef.current?.value ?? searchTerm).trim();
                if (!currentValue) return;

                e.preventDefault();
                submitBarcodeCode(currentValue);
              }}
              placeholder={scannerDetected ? "Escaneie um produto ou digite..." : t.searchByNameSkuBarcode}
              className="pl-7 pr-8 h-12 text-base font-medium bg-transparent border-0 border-b border-white/20 rounded-none text-white placeholder:text-white/35 shadow-none focus-visible:ring-0 focus-visible:border-white/60 transition-colors"
              autoFocus
            />
            {searchTerm && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-1/2 -translate-y-1/2 h-7 w-7 rounded-none text-white/60 hover:text-white hover:bg-white/10"
                onClick={() => { setSearchTerm(""); setBarcodeInput(""); }}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
            <span className="pointer-events-none absolute -bottom-5 left-0 text-[10px] uppercase tracking-wider text-white/35">
              Digite o nome, SKU ou código do produto
            </span>
          </div>
          <div className="[&_button]:h-12 [&_button]:w-12 [&_button]:rounded-none [&_button]:border-0 [&_button]:border-b [&_button]:border-white/20 [&_button]:bg-transparent [&_button]:text-white/70 [&_button:hover]:bg-transparent [&_button:hover]:text-white [&_button:hover]:border-white/60 [&_svg]:h-5 [&_svg]:w-5">
            <BarcodeScanner onScan={handleCameraScan} />
          </div>
        </form>
      </div>


      {/* Search results — lista compacta (o centro da tela fica para os itens já adicionados) */}
      {searchTerm.trim().length > 0 && (searchResults.length > 0 || externalResults.length > 0) && (
        <div className="mt-3 overflow-hidden rounded-none border border-white/10 bg-transparent">
          <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-2">
            <span className="text-xs font-medium text-white/70">
              Resultados para "{searchTerm}"
            </span>
            <Badge variant="secondary" className="bg-[#1e3a5f]/50 font-mono text-white/70">
              {searchResults.length + externalResults.length}
            </Badge>
          </div>
          <div className="max-h-[320px] overflow-y-auto divide-y divide-white/5">
            {searchResults.map((product: any) => {
              const inCart = cart.find((c) => c.product_id === product.id);
              const isSerialInKit = product._isSerialMatch && product._kitInstanceId;
              const stockQty = Number(product.stock_quantity) || 0;
              const reservedQty = Number(product.reserved_quantity) || 0;
              const outOfStock = !isSerialInKit && !product.is_service && stockQty === 0;
              const displayPrice = product._isKit ? Number(product.price) : getTrustLevelPrice(product, customerLevel);
              const benefit = !product._isKit ? getItemBenefitDiscount(product.id, displayPrice) : null;
              const finalPrice = benefit ? displayPrice - benefit.discount : displayPrice;

              return (
                <button
                  key={product.id + (product._isSerialMatch ? "-sn" : "") + (product._isKit ? "-kit" : "")}
                  onClick={(e) => { e.stopPropagation(); if (!outOfStock) openDetail(product); }}
                  disabled={outOfStock}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-white/[0.05]",
                    inCart && "bg-[#1e3a5f]/20",
                    outOfStock && "cursor-not-allowed bg-red-500/[0.06] hover:bg-red-500/[0.06]",
                  )}
                >
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-none bg-white/5 flex items-center justify-center">
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.name} className={cn("h-full w-full object-contain", outOfStock && "opacity-50 grayscale")} loading="lazy" />
                    ) : (
                      <Package className={cn("h-4 w-4", outOfStock ? "text-red-400/50" : "text-white/25")} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-sm font-medium", outOfStock ? "text-red-400" : "text-white")}>{product.name}</p>
                    <p className={cn("truncate font-mono text-[11px]", outOfStock ? "text-red-400/60" : "text-white/45")}>
                      {[product.sku, product.codigo_fiscal, product.barcode].filter(Boolean).join(" · ") || "sem código"}
                    </p>

                    <p className={cn("truncate text-[11px]", outOfStock ? "text-red-400/60" : "text-[#9ec5ea]")}>
                      <Building2 className="mr-1 inline h-3 w-3 align-[-2px]" />
                      {[
                        multiStockOriginById.get(product.id)?.company_name ||
                          selectedCompany?.nome_fantasia ||
                          selectedCompany?.razao_social ||
                          "Unidade atual",
                        multiStockOriginById.get(product.id)?.warehouse_name,
                        multiStockOriginById.get(product.id)?.location,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>

                  {product._isKit && (
                    <Badge variant="outline" className="shrink-0 border-blue-500/30 text-[10px] text-blue-300">Kit</Badge>
                  )}

                  <span
                    className={cn(
                      "shrink-0 rounded-none px-1.5 py-0.5 text-[10px] tabular-nums",
                      product.is_service
                        ? "bg-purple-500/15 text-purple-300"
                        : outOfStock
                          ? "bg-red-500/15 text-red-400"
                          : "bg-white/5 text-white/50",
                    )}
                  >
                    {product.is_service ? "Serviço" : outOfStock ? "Sem estoque (0 un)" : `${stockQty} un`}
                  </span>
                  {!product.is_service && reservedQty > 0 && (
                    <span
                      title={`${reservedQty} un reservada(s) em pedidos/separações`}
                      className="shrink-0 rounded-none bg-amber-500/15 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-300"
                    >
                      {reservedQty} reservada{reservedQty > 1 ? "s" : ""}
                    </span>
                  )}
                  <span className={cn("w-24 shrink-0 text-right text-sm font-bold tabular-nums", outOfStock ? "text-red-400" : "text-[#5b9bd5]")}>
                    R$ {finalPrice.toFixed(2)}
                  </span>

                  {inCart && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1e3a5f] text-[10px] font-bold text-white">
                      {inCart.quantity}
                    </span>
                  )}
                </button>
              );
            })}

            {externalResults.length > 0 && (
              <div className="bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/40">
                Outros estoques / estabelecimentos
              </div>
            )}
            {externalResults.map((item: any) => {
              const extOut = !item.primary?.is_service && Number(item.totalAvailable) <= 0;
              return (
              <button
                key={`ext-${item.key}`}
                onClick={(e) => { e.stopPropagation(); if (!extOut) openDetail({ ...item.primary, _origin: item.origins[0] }); }}
                disabled={extOut}
                className={cn(
                  "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-white/[0.05]",
                  extOut && "cursor-not-allowed bg-red-500/[0.06] hover:bg-red-500/[0.06]",
                )}
              >
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-none bg-white/5 flex items-center justify-center">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} className={cn("h-full w-full object-contain", extOut && "opacity-50 grayscale")} loading="lazy" />
                  ) : (
                    <Package className={cn("h-4 w-4", extOut ? "text-red-400/50" : "text-white/25")} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm font-medium", extOut ? "text-red-400" : "text-white")}>{item.name}</p>
                  <p className={cn("truncate font-mono text-[11px]", extOut ? "text-red-400/60" : "text-white/40")}>
                    {[item.sku, item.code].filter(Boolean).join(" · ") || "sem código"}
                  </p>
                  <p className={cn("truncate text-[11px]", extOut ? "text-red-400/60" : "text-white/45")}>
                    {item.origins
                      .slice(0, 2)
                      .map((o: any) => `${[o.company_name, o.warehouse_name, o.location].filter(Boolean).join(" · ")} (${o.available_qty} un)`)
                      .join("  |  ")}
                    {item.origins.length > 2 ? `  +${item.origins.length - 2}` : ""}
                  </p>
                </div>
                <span className="hidden sm:inline-block max-w-[140px] shrink-0 truncate rounded-none bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                  {item.origins[0]?.company_name || "Outra unidade"}
                </span>
                <span className={cn(
                  "shrink-0 rounded-none px-1.5 py-0.5 text-[10px] tabular-nums",
                  extOut ? "bg-red-500/15 text-red-400" : "bg-emerald-500/10 text-emerald-300",
                )}>
                  {extOut ? "Sem estoque (0 un)" : `${item.totalAvailable} un`}
                </span>
                {!item.primary?.is_service && Number(item.totalReserved) > 0 && (
                  <span
                    title={`${item.totalReserved} un reservada(s) em pedidos/separações`}
                    className="shrink-0 rounded-none bg-amber-500/15 px-1.5 py-0.5 text-[10px] tabular-nums text-amber-300"
                  >
                    {item.totalReserved} reservada{Number(item.totalReserved) > 1 ? "s" : ""}
                  </span>
                )}
                <span className={cn("w-24 shrink-0 text-right text-sm font-bold tabular-nums", extOut ? "text-red-400" : "text-[#5b9bd5]")}>
                  R$ {Number(item.price).toFixed(2)}
                </span>

              </button>
              );
            })}


          </div>
        </div>
      )}


      {/* SELECTED PRODUCT DETAIL PANEL (inside left column) */}
      {detailProduct && (
        <div className="mt-3 rounded-none border border-white/10 bg-transparent p-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="grid grid-cols-1 md:grid-cols-[1.6fr_1fr_1fr_1fr_auto] gap-4 items-start">
            <div className="flex gap-3 min-w-0">
              <div className="h-16 w-16 rounded-none bg-white/5 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                {detailProduct.image_url ? (
                  <img src={detailProduct.image_url} alt={detailProduct.name} className="w-full h-full object-cover" />
                ) : (
                  <Package className="h-7 w-7 text-white/40" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white text-sm truncate">{detailProduct.name}</p>
                {detailProduct.sku && <p className="text-[11px] text-white/50 font-mono">{detailProduct.sku}</p>}
                <div className="flex items-center gap-2 mt-1 text-[11px] text-white/60">
                  {detailProduct.category_name && <span>Categoria: <span className="text-white/80">{detailProduct.category_name}</span></span>}
                </div>
                {!detailProduct.is_service && (
                  <p className="text-[11px] mt-1">
                    <span className="text-emerald-400 font-semibold">Estoque disponível: {Number(detailProduct.stock_quantity) || 0} un</span>
                    {Number(detailProduct.reserved_quantity) > 0 && (
                      <span className="ml-2 text-amber-300 font-semibold">Reservado: {Number(detailProduct.reserved_quantity)} un</span>
                    )}
                  </p>
                )}
              </div>
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-white/40 font-medium">Quantidade</Label>
              <div className="flex items-center gap-1 mt-1">
                <Button type="button" size="icon" variant="outline" className="h-9 w-9 bg-white/5 border-white/15 text-white hover:bg-white/10" onClick={() => setDetailQty(q => Math.max(1, q - 1))}>
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <Input type="number" min={1} value={detailQty} onChange={(e) => setDetailQty(Math.max(1, parseInt(e.target.value) || 1))} className="h-9 text-center bg-white/5 border-white/15 text-white" />
                <Button type="button" size="icon" variant="outline" className="h-9 w-9 bg-white/5 border-white/15 text-white hover:bg-white/10" onClick={() => setDetailQty(q => q + 1)}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-white/40 font-medium">Valor Unitário (editável)</Label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-white/40">R$</span>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={detailPriceInput}
                  placeholder={detailTablePrice.toFixed(2)}
                  onChange={(e) => setDetailPriceInput(e.target.value)}
                  className="h-9 pl-8 bg-white/5 border-white/15 text-white font-semibold tabular-nums"
                />
              </div>
              <p className="mt-0.5 text-[10px] text-white/40">
                {detailPriceEdited ? `Tabela: R$ ${detailTablePrice.toFixed(2)}` : "Usando preço da tabela"}
                {detailDiscount > 0 && ` · c/ desc: R$ ${detailUnitPrice.toFixed(2)}`}
              </p>
            </div>

            <div>
              <Label className="text-[10px] uppercase tracking-wider text-white/40 font-medium">Desconto</Label>
              <div className="flex items-center gap-1 mt-1">
                <Input type="number" min={0} step="0.01" value={detailDiscount} onChange={(e) => setDetailDiscount(parseFloat(e.target.value) || 0)} className="h-9 bg-white/5 border-white/15 text-white" />
                <Button type="button" size="sm" variant={detailDiscountMode === "percent" ? "default" : "outline"} className={cn("h-9 px-2", detailDiscountMode === "percent" ? "bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white" : "bg-white/5 border-white/15 text-white hover:bg-white/10")} onClick={() => setDetailDiscountMode("percent")}>%</Button>
                <Button type="button" size="sm" variant={detailDiscountMode === "value" ? "default" : "outline"} className={cn("h-9 px-2", detailDiscountMode === "value" ? "bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white" : "bg-white/5 border-white/15 text-white hover:bg-white/10")} onClick={() => setDetailDiscountMode("value")}>R$</Button>
              </div>
            </div>
            <div className="min-w-[140px]">
              <Label className="text-[10px] uppercase tracking-wider text-white/40 font-medium">Total do Item</Label>
              <div className="h-9 mt-1 px-3 flex items-center justify-end rounded-none bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-bold tabular-nums">
                R$ {detailLineTotal.toFixed(2)}
              </div>
            </div>
          </div>

          {!detailProduct.is_service && detailAvailableSerials.length > 0 && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <div className="flex items-center gap-3 mb-2">
                <Label className="text-[11px] uppercase tracking-wider text-white/50 font-medium shrink-0">Selecionar Nº de Série (SN)</Label>
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
                  <Input value={detailSnSearch} onChange={(e) => setDetailSnSearch(e.target.value)} placeholder="Buscar SN..." className="h-8 pl-8 text-xs bg-white/5 border-white/15 text-white" />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {detailAvailableSerials.map((s: any) => {
                  const active = detailSelectedSNs.includes(s.serial_number);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setDetailSelectedSNs(prev => active ? prev.filter(x => x !== s.serial_number) : [...prev, s.serial_number])}
                      className={cn(
                        "text-[11px] font-mono px-2 py-1 rounded-none border transition",
                        active
                          ? "bg-[#1e3a5f] border-[#2a4f7f] text-white"
                          : "bg-white/5 border-white/15 text-white/70 hover:bg-white/10"
                      )}
                    >
                      {active && <Check className="inline h-3 w-3 mr-1" />}
                      {s.serial_number}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button onClick={() => handleDetailAddToCart(false)} className="bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white h-11">
              <ShoppingCart className="h-4 w-4 mr-2" /> Adicionar ao Carrinho
            </Button>
            <Button onClick={() => setDetailProduct(null)} variant="outline" className="bg-white/5 border-white/15 text-white hover:bg-white/10 h-11">
              <X className="h-4 w-4 mr-2" /> Fechar
            </Button>
          </div>
        </div>
      )}

      {/* Área principal vazia — apenas orientação, sem listar produtos */}
      {cart.length === 0 && !detailProduct && !searchTerm.trim() && (
        <div className="mt-3 flex min-h-[320px] flex-col items-center justify-center px-6 text-center">
          <p className="text-sm font-medium text-white/70">Pesquise um produto para começar</p>
          <p className="mt-1 text-xs text-white/40">
            Use a busca acima (nome, SKU ou código) para localizar produtos em todas as unidades.
          </p>
        </div>
      )}

      {/* ITENS ADICIONADOS — ocupam a área principal */}
      {cart.length > 0 && !detailProduct && !searchTerm.trim() && (
        <div className="mt-3 overflow-hidden rounded-none border border-white/10 bg-transparent">
          <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-3 py-2">
            <span className="text-xs font-medium text-white/70">Produtos adicionados</span>
            <Badge variant="secondary" className="bg-[#1e3a5f]/50 font-mono text-white/70">
              {itemCount} {itemCount === 1 ? "item" : "itens"}
            </Badge>
          </div>
          <div className="hidden grid-cols-[62px_1fr_120px_150px_120px_110px_36px] gap-2 border-b border-white/10 px-3 py-1.5 text-[10px] uppercase tracking-wide text-white/35 md:grid">
            <span>Ordem</span>
            <span>Produto</span>
            <span className="text-center">Qtd</span>
            <span className="text-right">Valor unitário</span>
            <span className="text-right">Desconto (% ou R$)</span>
            <span className="text-right">Total</span>
            <span />
          </div>
          <DndContext
            sensors={dndSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleCartDragEnd}
          >
            <SortableContext items={cart.map((i) => i.product_id)} strategy={verticalListSortingStrategy}>
          <div className="max-h-[520px] overflow-y-auto divide-y divide-white/5">
            {cart.map((item, index) => (
              <SortableCartRow key={`main-${item.product_id}`} id={item.product_id}>
                {(handleProps) => (
                  <>
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-bold text-[#5b9bd5]">{index + 1}</span>
                  <button
                    type="button"
                    title="Arraste para reordenar"
                    {...handleProps}
                    className="cursor-grab rounded p-1 text-white/40 hover:bg-white/10 hover:text-white active:cursor-grabbing touch-none"
                  >
                    <GripVertical className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex min-w-0 items-center gap-2">

                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} className="h-9 w-9 shrink-0 rounded-none border border-white/10 object-cover" loading="lazy" />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-none bg-white/5">
                      <Package className="h-4 w-4 text-white/25" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{item.name}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const o = item._realProductId
                          ? itemOrigins[item._realProductId] || multiStockOriginById?.get?.(item._realProductId)
                          : null;
                        const unidade = formatUnitLabel(o, "");
                        return unidade ? (
                          <span className="truncate text-[10px] text-white/45">Unidade: {unidade}</span>
                        ) : null;
                      })()}

                      {item.serial_number && (
                        <span className="font-mono text-[10px] text-blue-300">SN: {item.serial_number}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-1">
                  <Button variant="outline" size="icon" className="h-7 w-7 rounded-none border-white/15 bg-transparent text-white hover:bg-white/10" onClick={() => updateQuantity(item.product_id, -1)}>
                    <Minus className="h-3 w-3" />
                  </Button>
                  <Input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) => setQuantityDirect(item.product_id, parseInt(e.target.value))}
                    className="h-7 w-12 border-white/15 bg-transparent p-0 text-center text-sm font-bold tabular-nums text-white [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <Button variant="outline" size="icon" className="h-7 w-7 rounded-none border-white/15 bg-transparent text-white hover:bg-white/10" onClick={() => updateQuantity(item.product_id, 1)}>
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-white/40">R$</span>
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={priceDrafts[item.product_id] ?? String(item.unit_price)}
                    onChange={(e) => setUnitPriceDirect(item.product_id, e.target.value)}
                    onBlur={() => commitUnitPrice(item.product_id)}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-8 border-white/15 bg-white/5 pl-7 text-right text-sm tabular-nums text-white"
                  />
                </div>
                <div>
                  <div className="flex items-stretch">
                    <button
                      type="button"
                      onClick={() => toggleDiscountMode(item.product_id)}
                      title="Alternar entre desconto em % e em R$"
                      className="h-8 w-9 shrink-0 border border-r-0 border-white/15 bg-white/10 text-[11px] font-bold text-amber-300 hover:bg-white/20"
                    >
                      {item.discount_mode === "valor" ? "R$" : "%"}
                    </button>
                    <Input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={item.discount_mode === "valor" ? undefined : 100}
                      step="0.01"
                      title={item.discount_mode === "valor" ? "Desconto do item em reais (R$)" : "Desconto do item em percentual (%)"}
                      placeholder={item.discount_mode === "valor" ? "0,00" : "0"}
                      value={
                        discountDrafts[item.product_id] ??
                        String(item.discount_mode === "valor" ? item.line_discount ?? 0 : item.discount_percent ?? 0)
                      }
                      onChange={(e) => setLineDiscountDirect(item.product_id, e.target.value)}
                      onBlur={() => commitLineDiscount(item.product_id)}
                      onFocus={(e) => e.currentTarget.select()}
                      className="h-8 border-white/15 bg-white/5 text-right text-sm tabular-nums text-amber-300"
                    />
                  </div>
                  {item.discount_mode !== "valor" && (item.line_discount || 0) > 0 && (
                    <p className="mt-0.5 text-right text-[10px] tabular-nums text-amber-300/70">
                      = R$ {(item.line_discount || 0).toFixed(2)}
                    </p>
                  )}
                </div>

                <p className="text-right text-sm font-bold tabular-nums text-white">R$ {item.total.toFixed(2)}</p>
                <Button variant="ghost" size="icon" className="h-7 w-7 justify-self-end text-red-400 hover:bg-red-500/10" onClick={() => removeFromCart(item.product_id)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
                  </>
                )}
              </SortableCartRow>
            ))}
          </div>
            </SortableContext>
          </DndContext>
        </div>

      )}




        </div>

        {/* /LEFT COLUMN */}


        {/* RIGHT COLUMN: cart + checkout */}
        <div className="lg:sticky lg:top-2 lg:h-[calc(100vh-180px)] rounded-none border border-white/10 bg-transparent overflow-hidden flex flex-col min-h-[400px]">
      <div className={cn(
        "flex-1 overflow-hidden flex flex-col",
        isDark ? "" : ""
      )}>

        {/* Cart actions (sem card/ícone/título) */}
        {cart.length > 0 && (
          <div className="px-4 pt-3 flex items-center justify-end shrink-0">
            <Button
              variant="ghost"
              size="sm"
              className={cn("h-8 text-xs rounded-none", theme.errorText, "hover:bg-red-500/10")}
              onClick={clearCart}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" />
              {t.clear}
            </Button>
          </div>
        )}


        {/* Área da marca — os itens são listados na área principal */}
        <div className="flex-1 overflow-hidden p-6 flex items-center justify-center">
          {companyLogoUrl ? (
            <img
              src={companyLogoUrl}
              alt={selectedCompany?.nome_fantasia || selectedCompany?.razao_social || "Logo"}
              className="max-h-40 max-w-[80%] object-contain opacity-90"
              loading="lazy"
            />
          ) : (
            <div className="text-center">
              <div
                className={cn(
                  "mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-none text-xl font-black",
                  isDark ? "bg-white/5 text-white/60" : "bg-slate-100 text-slate-500",
                )}
              >
                {(selectedCompany?.nome_fantasia || selectedCompany?.razao_social || "?")
                  .trim()
                  .charAt(0)
                  .toUpperCase()}
              </div>
              <p className={cn("text-sm font-semibold", theme.textPrimary)}>
                {selectedCompany?.nome_fantasia || selectedCompany?.razao_social || ""}
              </p>
            </div>
          )}
        </div>


        {/* Bottom checkout area - always visible */}
        <div className={cn("shrink-0 p-4 space-y-3 border-t", theme.border)}>
          <div className={cn(
            "rounded-none border p-3",
            isDark ? "bg-white/[0.03] border-white/10" : "bg-muted/40 border-border"
          )}>
            <div className="grid grid-cols-[1.4fr_1fr] gap-3">
              {/* Customer */}
              <div className="space-y-1.5 min-w-0">
                <Label className={cn("text-[10px] uppercase tracking-wider font-semibold flex items-center gap-1.5", theme.textSecondary)}>
                  <Users className="h-3 w-3" />
                  {t.customer}
                  {isCustomerRequired && <span className="text-red-500">*</span>}
                </Label>
                <Popover open={customerOpen} onOpenChange={setCustomerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      role="combobox"
                      aria-expanded={customerOpen}
                      className={cn(
                        "h-10 w-full rounded-none border px-3 text-left text-sm font-medium flex items-center justify-between gap-2",
                        theme.inputBg, theme.border, theme.textPrimary,
                        isCustomerRequired && !selectedCustomer && "border-red-500/50"
                      )}
                    >
                      <span className="truncate">
                        {selectedCustomer
                          ? `${selectedCustomer.nome}${selectedCustomer.endereco_cidade ? ` — ${selectedCustomer.endereco_cidade}${selectedCustomer.endereco_uf ? `/${selectedCustomer.endereco_uf}` : ""}` : ""}`
                          : (isCustomerRequired ? (t.required || "Obrigatório") : (t.optional || "Opcional"))}
                      </span>
                      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className={cn("z-[60] w-[--radix-popover-trigger-width] min-w-[280px] p-0", isDark ? "bg-[#1c2333] border-white/10" : "bg-popover")}
                  >
                    <Command
                      className={isDark ? "bg-transparent" : ""}
                      filter={(v, search, keywords) => {
                        if (!search.trim()) return 1;
                        return matchesCustomerSearch(keywords?.length ? keywords.join(" ") : v, search) ? 1 : 0;
                      }}
                    >
                      <CommandInput
                        placeholder="Buscar por nome, CNPJ/CPF ou cidade..."
                        className={cn(isDark && "text-white placeholder:text-white/40")}
                      />
                      <CommandList className="max-h-72">
                        <CommandEmpty className={cn("py-4 text-center text-sm", theme.textSecondary)}>
                          Nenhum cliente encontrado.
                        </CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            value="nenhum __none__"
                            onSelect={() => { setSelectedCustomerId("__none__"); setCustomerOpen(false); }}
                            className={cn(isDark && "text-white/60 aria-selected:bg-[#2a3a5c] aria-selected:text-white")}
                          >
                            <Check className={cn("mr-2 h-4 w-4 shrink-0", !selectedCustomer ? "opacity-100" : "opacity-0")} />
                            {t.none || "Nenhum"}
                          </CommandItem>
                          {sellerCustomers?.map((c) => {
                            const cityUf = c.endereco_cidade
                              ? `${c.endereco_cidade}${c.endereco_uf ? `/${c.endereco_uf}` : ""}`
                              : "";
                            return (
                              <CommandItem
                                key={c.id}
                                value={c.id}
                                keywords={[customerSearchText(c)]}
                                onSelect={() => { void pickCustomer(c); }}
                                className={cn(isDark && "text-white aria-selected:bg-[#2a3a5c] aria-selected:text-white")}
                              >
                                <Check className={cn("mr-2 h-4 w-4 shrink-0", selectedCustomerId === c.id ? "opacity-100" : "opacity-0")} />
                                <div className="flex flex-col min-w-0">
                                  <span className="truncate font-medium">{c.nome}</span>
                                  <span className={cn("text-[10px] truncate", theme.textSecondary)}>
                                    {c.cpf_cnpj || "Sem CNPJ/CPF"}
                                    {cityUf ? ` • ${cityUf}` : ""}
                                    {c.telefone ? ` • ${c.telefone}` : ""}
                                    {c._tomador ? " • cadastro de nota de serviço" : ""}
                                  </span>
                                </div>
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Discount */}
              <div className="space-y-1.5">
                <Label className={cn("text-[10px] uppercase tracking-wider font-semibold", theme.textSecondary)}>{t.discount}</Label>
                <div className="relative">
                  <span className={cn(
                    "absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold px-1.5 py-0.5 rounded",
                    isDark ? "bg-white/10 text-white/70" : "bg-muted text-muted-foreground"
                  )}>R$</span>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualDiscount || ""}
                    onChange={(e) => setManualDiscount(Number(e.target.value) || 0)}
                    className={cn(
                      "h-10 pl-12 pr-2 rounded-none text-sm font-semibold tabular-nums text-right",
                      theme.inputBg, theme.border, theme.textPrimary,
                      manualDiscount > 0 && (isDark ? "border-emerald-500/40 text-emerald-300" : "border-emerald-500/40 text-emerald-700")
                    )}
                    placeholder="0,00"
                  />
                </div>
              </div>
            </div>

            {/* Selected customer details */}
            {selectedCustomer && (selectedCustomer.cpf_cnpj || selectedCustomer.endereco_cidade) && (
              <div className={cn("flex flex-wrap gap-x-3 gap-y-0.5 mt-2 text-[10px]", theme.textSecondary)}>
                {selectedCustomer.cpf_cnpj && (
                  <span>CNPJ/CPF: <span className={cn("font-semibold", theme.textPrimary)}>{selectedCustomer.cpf_cnpj}</span></span>
                )}
                {selectedCustomer.endereco_cidade && (
                  <span>Cidade: <span className={cn("font-semibold", theme.textPrimary)}>{selectedCustomer.endereco_cidade}{selectedCustomer.endereco_uf ? `/${selectedCustomer.endereco_uf}` : ""}</span></span>
                )}
              </div>
            )}

            {/* Customer info badges */}
            {selectedCustomer && (levelDisplay || isCustomerPendente) && (
              <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2.5 border-t border-dashed border-white/5">
                {levelDisplay && (
                  <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-none border inline-flex items-center gap-1", levelDisplay.badgeClass)}>
                    <span>{levelDisplay.emoji}</span> {levelDisplay.label}
                  </span>
                )}
                {isCustomerPendente && (
                  <span className={cn("text-[10px] font-bold px-2 py-0.5 rounded-none inline-flex items-center gap-1", isDark ? "bg-amber-500/20 text-amber-300" : "bg-amber-50 text-amber-600 border border-amber-200")}>
                    <AlertTriangle className="h-2.5 w-2.5" />
                    Pendente
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Active customer benefits info */}
          {selectedCustomer && customerBenefits.length > 0 && (
            <div className={cn(
              "p-2.5 rounded-none border space-y-1",
              isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"
            )}>
              <p className={cn("text-[10px] font-semibold flex items-center gap-1", isDark ? "text-emerald-300" : "text-emerald-700")}>
                <Gift className="h-3 w-3" />
                Benefícios ativos do cliente
              </p>
              {customerBenefits.map((b: any) => (
                <div key={b.id} className={cn("text-[10px]", isDark ? "text-emerald-400/80" : "text-emerald-600")}>
                  <span className="font-medium">{b.nome}</span>
                  {" — "}
                  {b.tipo_valor === "percentual" ? `${b.valor}%` : `R$ ${Number(b.valor).toFixed(2)}`}
                  {b.escopo !== "todos" && ` (${b.escopo})`}
                </div>
              ))}
              {totalBenefitDiscount > 0 && (
                <p className={cn("text-[10px] font-bold", isDark ? "text-emerald-300" : "text-emerald-700")}>
                  Economia aplicada: -R$ {totalBenefitDiscount.toFixed(2)}
                </p>
              )}
            </div>
          )}

          {/* Pagamento */}
          <div className="space-y-1.5">
            <Label className={cn("text-xs font-medium", theme.textSecondary)}>{t.paymentMethod}</Label>
            <Select
              value={paymentMethod}
               onValueChange={(v) => { setPaymentMethod(v); if (v !== "boleto") setParcelas(1); if (v !== "fiado") { setFiadoDueDate(""); setSelectedContractId("sem_contrato"); } }}
            >
              <SelectTrigger className={cn("h-10 rounded-none", theme.inputBg, theme.border, theme.textPrimary)}>
                <SelectValue>
                  {(() => {
                    const m = PAYMENT_METHODS.find((x) => x.value === paymentMethod);
                    if (!m) return null;
                    const Icon = m.icon;
                    return (
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        <span className="text-sm font-medium">{m.label}</span>
                      </span>
                    );
                  })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className={cn("z-[60]", isDark ? "bg-[#1c2333] border-white/10" : "bg-popover")}>
                {PAYMENT_METHODS.map((method) => {
                  const Icon = method.icon;
                  return (
                    <SelectItem
                      key={method.value}
                      value={method.value}
                      className={cn(isDark && "text-white focus:bg-[#2a3a5c] focus:text-white")}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        {method.label}
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {paymentMethod === "fiado" && (
            <div className="space-y-2 border p-3">
              <Label className={theme.textSecondary}>Contrato do cliente</Label>
              <Select value={selectedContractId} onValueChange={setSelectedContractId} disabled={!selectedCustomer}>
                <SelectTrigger className={cn("h-10 rounded-none", theme.inputBg, theme.border, theme.textPrimary)}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="sem_contrato">Sem contrato</SelectItem>{eligibleContracts.map((contract: any) => <SelectItem key={contract.id} value={contract.id}>{contract.contract_number} · {contract.title}</SelectItem>)}</SelectContent>
              </Select>
              <Label className={theme.textSecondary}>Previsão de recebimento</Label>
              <Input type="date" value={fiadoDueDate} onChange={(event) => setFiadoDueDate(event.target.value)} className={cn("rounded-none", theme.inputBg, theme.border, theme.textPrimary)} />
              <p className={cn("text-xs", theme.textSecondary)}>{fiadoDueDate ? "A venda irá para Contas a Receber." : "Sem data e sem contrato, ficará como receita pendente no Financeiro."}</p>
            </div>
          )}

          {/* Boleto: block installments for pending customers */}
          {paymentMethod === "boleto" && isCustomerPendente && (
            <div className={cn(
              "text-xs p-2.5 rounded-none text-center border flex items-center justify-center gap-2",
              isDark ? "bg-amber-500/10 text-amber-400 border-amber-500/20" : "bg-amber-50 text-amber-700 border-amber-200"
            )}>
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Clientes com status financeiro pendente não podem parcelar no boleto.
            </div>
          )}

          {/* Parcelas - only for boleto (and non-pending customers) */}
          {paymentMethod === "boleto" && !isCustomerPendente && (() => {
            const parcelasOpts = (companyConfig?.pdv_parcelas_boleto as Array<{parcelas: number; entrada_percent: number}>) || [];
            if (parcelasOpts.length === 0) return (
              <div className={cn("text-xs p-2 rounded-none text-center", isDark ? "bg-yellow-500/10 text-yellow-400" : "bg-yellow-50 text-yellow-700")}>
                Nenhuma opção de parcelamento configurada. Vá em Configurações para adicionar.
              </div>
            );
            return (
              <div className="space-y-1.5">
                <Label className={cn("text-xs font-medium flex items-center gap-1", theme.textSecondary)}>
                  <Receipt className="h-3 w-3" />
                  Parcelamento (Boleto)
                </Label>
                <div className="flex gap-2 flex-wrap">
                  {/* À vista option - only if no configured 1-parcela */}
                  {!parcelasOpts.some(o => o.parcelas === 1) && (
                    <button
                      type="button"
                      onClick={() => setParcelas(1)}
                      className={cn(
                        "px-3 py-2 rounded-none border text-xs font-bold transition-all text-center",
                        isDark ? "border-white/10 hover:border-white/20" : "border-slate-200 hover:border-slate-300",
                        parcelas === 1 && "border-[#1e3a5f] shadow-md",
                        parcelas === 1 && (isDark ? "bg-[#1e3a5f]/30 text-white" : "bg-[#1e3a5f]/10 text-[#1e3a5f]"),
                        parcelas !== 1 && theme.textSecondary
                      )}
                    >
                      <div>1x (à vista)</div>
                      {total > 0 && <div className="text-[10px] opacity-70">R$ {total.toFixed(2)}</div>}
                    </button>
                  )}
                  {parcelasOpts.sort((a,b) => a.parcelas - b.parcelas).map((opt) => {
                    const entrada = total * (opt.entrada_percent / 100);
                    const restante = total - entrada;
                    const valorParcela = restante / opt.parcelas;
                    return (
                      <button
                        key={opt.parcelas}
                        type="button"
                        onClick={() => setParcelas(opt.parcelas)}
                        className={cn(
                          "px-3 py-2 rounded-none border text-xs font-bold transition-all text-center min-w-[90px]",
                          isDark ? "border-white/10 hover:border-white/20" : "border-slate-200 hover:border-slate-300",
                          parcelas === opt.parcelas && "border-[#1e3a5f] shadow-md",
                          parcelas === opt.parcelas && (isDark ? "bg-[#1e3a5f]/30 text-white" : "bg-[#1e3a5f]/10 text-[#1e3a5f]"),
                          parcelas !== opt.parcelas && theme.textSecondary
                        )}
                      >
                        <div>{opt.parcelas}x{opt.parcelas === 1 && opt.entrada_percent > 0 ? " c/ entrada" : ""}</div>
                        {total > 0 && (
                          <div className="text-[10px] opacity-70">
                            {opt.entrada_percent > 0 && `Entrada ${opt.entrada_percent}%`}
                            {opt.entrada_percent > 0 && <br />}
                            {opt.parcelas === 1
                              ? `R$ ${(total - (total * opt.entrada_percent / 100)).toFixed(2)} restante`
                              : `R$ ${valorParcela.toFixed(2)}/parcela`}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Totais */}
          <div className="space-y-2 pt-2">
            <div className="flex justify-between text-sm">
              <span className={theme.textSecondary}>{t.subtotal}</span>
              <span className={cn("tabular-nums", theme.textPrimary)}>R$ {cartSubtotal.toFixed(2)}</span>
            </div>
            {totalBenefitDiscount > 0 && (
              <div className={cn("flex justify-between text-sm", isDark ? "text-emerald-400" : "text-emerald-600")}>
                <span className="flex items-center gap-1">
                  <Percent className="h-3 w-3" />
                  Benefícios
                </span>
                <span className="tabular-nums">já aplicado nos itens</span>
              </div>
            )}
            {boletoFee > 0 && (
              <div className={cn("flex justify-between text-sm", isDark ? "text-sky-400" : "text-sky-600")}>
                <span className="flex items-center gap-1">
                  <Receipt className="h-3 w-3" />
                  Taxa Boleto ({taxaBoletoPercent}%)
                </span>
                <span className="tabular-nums">+ R$ {boletoFee.toFixed(2)}</span>
              </div>
            )}
            {manualDiscount > 0 && (
              <div className={cn("flex justify-between text-sm", theme.errorText)}>
                <span>{t.discount}</span>
                <span className="tabular-nums">- R$ {manualDiscount.toFixed(2)}</span>
              </div>
            )}
            <div className={cn("flex justify-between items-end pt-3 border-t", theme.border)}>
              <div>
                <span className={cn("font-bold text-lg", theme.textPrimary)}>{t.total}</span>
              </div>
              <span className="text-2xl font-black tabular-nums text-[#1e3a5f]">
                R$ {total.toFixed(2)}
              </span>
            </div>

            {/* Boleto installment breakdown */}
            {paymentMethod === "boleto" && !isCustomerPendente && (() => {
              const parcelasOpts = (companyConfig?.pdv_parcelas_boleto as Array<{parcelas: number; entrada_percent: number}>) || [];
              const opt = parcelasOpts.find(o => o.parcelas === parcelas);
              if (!opt) return null;
              if (parcelas === 1 && opt.entrada_percent === 0) return null;
              const entrada = total * (opt.entrada_percent / 100);
              const restante = total - entrada;
              const valorParcela = restante / opt.parcelas;
              return (
                <div className={cn(
                  "mt-3 p-3 rounded-none border space-y-2",
                  isDark ? "bg-transparent border-white/10" : "bg-slate-50 border-slate-200"
                )}>
                  <div className={cn("text-[10px] font-semibold uppercase tracking-wider", theme.textSecondary)}>
                    {t.boletInstallment}
                  </div>
                  {opt.entrada_percent > 0 && (
                    <div className={cn("flex justify-between items-center p-2 rounded-none", isDark ? "bg-emerald-500/10" : "bg-emerald-50")}>
                      <div className="flex items-center gap-2">
                        <div className={cn("w-2 h-2 rounded-full", isDark ? "bg-emerald-400" : "bg-emerald-500")} />
                        <span className={cn("text-sm font-medium", isDark ? "text-emerald-400" : "text-emerald-700")}>
                          {t.entryLabel} ({opt.entrada_percent}%)
                        </span>
                      </div>
                      <span className={cn("text-sm font-bold tabular-nums", isDark ? "text-emerald-400" : "text-emerald-700")}>
                        R$ {entrada.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className={cn("flex justify-between items-center p-2 rounded-none", isDark ? "bg-[#1e3a5f]/20" : "bg-[#1e3a5f]/5")}>
                    <div className="flex items-center gap-2">
                      <div className={cn("w-2 h-2 rounded-full", isDark ? "bg-[#5b9bd5]" : "bg-[#1e3a5f]")} />
                      <span className={cn("text-sm font-medium", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")}>
                        {opt.parcelas}x de R$ {valorParcela.toFixed(2)}
                      </span>
                    </div>
                    <span className={cn("text-sm font-bold tabular-nums", isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]")}>
                      Total: R$ {restante.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Bloco final — organizado em grade compacta */}
          <div className={cn("mt-2 grid gap-2 rounded-none border p-2.5", isDark ? "border-white/10 bg-transparent" : "border-slate-200 bg-slate-50")}>
            <div className={cn("grid gap-2", isAdmin ? "sm:grid-cols-2" : "grid-cols-1")}>
              {/* Data retroativa (admin only) */}
              {isAdmin && (
                <div className="space-y-1">
                  <Label className={cn("text-[10px] uppercase tracking-wide", isDark ? "text-white/45" : "text-muted-foreground")}>
                    Data da venda (retroativa)
                  </Label>
                  <Input
                    type="date"
                    value={retroactiveDate}
                    onChange={(e) => setRetroactiveDate(e.target.value)}
                    max={new Date().toISOString().split("T")[0]}
                    className={cn("h-9 text-xs rounded-none", isDark ? "bg-white/5 border-white/10 text-white" : "")}
                    placeholder="Hoje (padrão)"
                  />
                </div>
              )}

              {/* Anexar comprovante */}
              <div className="space-y-1">
                <Label className={cn("text-[10px] uppercase tracking-wide", isDark ? "text-white/45" : "text-muted-foreground")}>
                  Comprovante
                </Label>
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setReceiptFile(file);
                    e.target.value = "";
                  }}
                />
                {receiptFile ? (
                  <div className={cn(
                    "flex h-9 items-center justify-between gap-2 rounded-none border px-2.5",
                    isDark ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"
                  )}>
                    <div className="flex min-w-0 items-center gap-2">
                      <FileCheck className={cn("h-3.5 w-3.5 shrink-0", isDark ? "text-emerald-400" : "text-emerald-600")} />
                      <span className={cn("truncate text-[11px] font-medium", isDark ? "text-emerald-300" : "text-emerald-700")}>
                        {receiptFile.name}
                      </span>
                    </div>
                    <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => setReceiptFile(null)}>
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    className={cn(
                      "h-9 w-full gap-2 rounded-none text-xs",
                      isDark ? "border-white/10 bg-white/5 text-white/70 hover:text-white hover:bg-white/10" : "border-slate-200 text-slate-500 hover:text-slate-700"
                    )}
                    onClick={() => receiptInputRef.current?.click()}
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    Anexar
                  </Button>
                )}
              </div>
            </div>

            {isAdmin && retroactiveDate && (
              <p className={cn("text-[10px]", isDark ? "text-amber-400/80" : "text-amber-600")}>
                ⚠ Venda será registrada em {new Date(retroactiveDate + "T12:00:00").toLocaleDateString("pt-BR")}
              </p>
            )}

            {/* Ações */}
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button
                className={cn(
                  "h-12 gap-2 rounded-none text-base font-bold transition-all",
                  "bg-gradient-to-r from-[#1e3a5f] to-[#2a4f7f] text-white",
                  "hover:from-[#1a3355] hover:to-[#254570] hover:shadow-lg hover:shadow-[#1e3a5f]/30",
                  "disabled:opacity-40 disabled:shadow-none"
                )}
                onClick={() => finalizeSaleMutation.mutate()}
                disabled={cart.length === 0 || finalizeSaleMutation.isPending || (isCustomerRequired && !selectedCustomer)}
              >
                {finalizeSaleMutation.isPending ? (
                  t.processing
                ) : (
                  <>
                    <Check className="h-5 w-5" />
                    {paymentMethod === "emprestimo_mercadoria" ? t.registerLoan : t.finalizeSale}
                  </>
                )}
              </Button>

              <Button
                variant="outline"
                className={cn(
                  "h-12 gap-2 rounded-none px-3 text-xs",
                  isDark ? "border-white/15 bg-white/5 text-white hover:bg-white/10" : "border-slate-200"
                )}
                onClick={() => setShowQuoteDialog(true)}
                disabled={cart.length === 0}
              >
                <FileText className="h-4 w-4" />
                Cotação
              </Button>
            </div>

            {loadedQuoteNumber && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
                <span className={quoteEditMode ? "text-amber-300" : "text-emerald-300"}>
                  {quoteEditMode
                    ? `Editando cotação ${loadedQuoteNumber} — altere itens, cliente e condições`
                    : `Cotação ${loadedQuoteNumber} carregada — confira estoque e preços`}
                </span>
                <button
                  type="button"
                  className="rounded border border-white/15 px-2 py-0.5 text-white/60 hover:bg-white/10 hover:text-white"
                  onClick={() => {
                    setLoadedQuoteId(null);
                    setLoadedQuoteNumber(null);
                    setLoadedQuoteData(null);
                    setQuoteEditMode(false);
                  }}
                >
                  desvincular
                </button>
              </div>
            )}

          </div>


        </div>
      </div>
        </div>
        {/* /RIGHT COLUMN */}
      </div>
      {/* /TWO-COLUMN BODY */}

      {/* (detail panel moved inside left column) */}


      {/* FOOTER — caixa/abertura/versão/conexão */}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-4 px-4 py-2 rounded-none border border-white/10 bg-transparent text-[11px] font-mono text-white/60">
        <div className="flex items-center gap-5">
          <span>Caixa: <span className="text-white/80">001</span></span>
          <span>Abertura: <span className="text-white/80">{new Date().toLocaleDateString("pt-BR")}</span></span>
        </div>
        <div className="flex items-center gap-5">
          <span>Versão: <span className="text-white/80">2.5.0</span></span>
          <span className="flex items-center gap-1.5">
            Conexão: <span className="text-emerald-400">Online</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </span>
        </div>
      </div>



      {/* Kit Disassemble Confirmation Dialog */}
      <AlertDialog open={!!kitDisassembleConfirm} onOpenChange={(o) => !o && setKitDisassembleConfirm(null)}>
        <AlertDialogContent className={cn(isDark && "bg-[#161b22] border-white/10")}>
          <AlertDialogHeader>
            <AlertDialogTitle className={cn("flex items-center gap-2", isDark && "text-white")}>
              <Unlink className="h-5 w-5 text-orange-500" />
              Desmontar Kit para Venda
            </AlertDialogTitle>
            <AlertDialogDescription className={cn("text-sm", isDark && "text-white/70")}>
              Se o produto de SN: <strong className={cn(isDark ? "text-white" : "text-foreground")}>{kitDisassembleConfirm?.serialNumber}</strong> for vendido, o kit{" "}
              <strong className={cn(isDark ? "text-white" : "text-foreground")}>"{kitDisassembleConfirm?.kitName}"</strong>{" "}
              será desfeito. Todos os produtos do kit voltarão ao estoque individual.
              <br /><br />
              Confirma essa operação?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(isDark && "bg-white/10 border-white/15 text-white hover:bg-white/20 hover:text-white")}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (kitDisassembleConfirm) {
                  disassembleAndSellMutation.mutate({
                    kitInstance: kitDisassembleConfirm.kitInstance,
                    product: kitDisassembleConfirm.product,
                  });
                }
              }}
              disabled={disassembleAndSellMutation.isPending}
              className="bg-orange-600 hover:bg-orange-700"
            >
              {disassembleAndSellMutation.isPending ? "Desmontando..." : "Confirmar e Desmontar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SaveQuoteDialog
        open={showQuoteDialog}
        onOpenChange={setShowQuoteDialog}
        items={quoteItems}
        customer={
          selectedCustomer
            ? {
                id: selectedCustomer.id,
                name: selectedCustomer.nome,
                phone: selectedCustomer.telefone,
                email: selectedCustomer.email,
                document: selectedCustomer.cpf_cnpj,
                address: [
                  [selectedCustomer.endereco_rua, selectedCustomer.endereco_numero].filter(Boolean).join(", "),
                  selectedCustomer.endereco_bairro,
                  [selectedCustomer.endereco_cidade, selectedCustomer.endereco_uf].filter(Boolean).join(" - "),
                  selectedCustomer.endereco_cep,
                ]
                  .filter(Boolean)
                  .join(" · "),
              }
            : null
        }
        discount={manualDiscount}
        paymentMethod={paymentMethod}
        quoteId={loadedQuoteId}
        initialQuote={loadedQuoteData}
        editMode={quoteEditMode}
        onSaved={() => {
          setCart([]);
          setManualDiscount(0);
          setLoadedQuoteId(null);
          setLoadedQuoteNumber(null);
          setLoadedQuoteData(null);
          setQuoteEditMode(false);
        }}
      />
    </div>
  );
};


const InfoCell = ({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) => (
  <div className="min-w-0">
    <p className="text-[10px] uppercase tracking-wider text-white/40 font-medium">{label}</p>
    <p className={cn("text-sm text-white truncate", mono && "font-mono text-white/50")}>{value}</p>
  </div>
);

export default PDVVendas;

