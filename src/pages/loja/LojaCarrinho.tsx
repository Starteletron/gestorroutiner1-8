import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import descontoTag from "@/assets/desconto-tag.png";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useStoreCart } from "@/contexts/StoreCartContext";
import StoreLoginDialog, { StoreCustomerSession } from "@/components/loja/StoreLoginDialog";
import CustomerLevelBadge from "@/components/loja/CustomerLevelBadge";
import { extractTrustConfig } from "@/lib/trust-levels";
import {
  ChevronLeft,
  Trash2,
  Plus,
  Minus,
  ShoppingCart,
  ShoppingBag,
  LogIn,
  LogOut,
  Loader2,
  CheckCircle,
  Paperclip,
  FileText,
  X,
  UserCheck,
  Receipt,
  Package,
  Heart,
  Tag,
  Percent,
  Truck,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

interface ParcelaConfig {
  parcelas: number;
  entrada_percent: number;
}

const PAYMENT_METHODS = [
  { value: "pix", label: "Pix" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "cartao_credito", label: "Cartão de Crédito" },
  { value: "cartao_debito", label: "Cartão de Débito" },
  { value: "boleto", label: "Boleto" },
  { value: "financiamento", label: "Financiamento" },
];

const METHODS_WITHOUT_RECEIPT = ["dinheiro", "financiamento"];

const formatPrice = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const LojaCarrinho = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const cart = useStoreCart();
  const { items, removeItem, updateQuantity, clearCart, totalItems, totalPrice } = cart;

  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [customerSession, setCustomerSession] = useState<StoreCustomerSession | null>(null);

  // Checkout state
  const [paymentMethod, setPaymentMethod] = useState("pix");
  const [parcelas, setParcelas] = useState(1);
  const [formaEntrega, setFormaEntrega] = useState("retirada");
  const [observation, setObservation] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [orderNumbers, setOrderNumbers] = useState<string[]>([]);
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [parcelasConfig, setParcelasConfig] = useState<ParcelaConfig[]>([]);
  const [taxaBoletoPercent, setTaxaBoletoPercent] = useState(1);
  const [pixChave, setPixChave] = useState("");
  const [pixTipo, setPixTipo] = useState("");
  const [pixQrcodeUrl, setPixQrcodeUrl] = useState("");
  const [pixCopied, setPixCopied] = useState(false);
  const [comprovantes, setComprovantes] = useState<File[]>([]);
  const [vendedorId, setVendedorId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Favorites
  const [favorites, setFavorites] = useState<string[]>([]);
  // Selected items for checkout
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const { data: store } = useQuery({
    queryKey: ["public-store", slug],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_store_config")
        .select("*")
        .eq("slug", slug!)
        .eq("ativo", true)
        .maybeSingle();
      if (error) throw error;
      return data as any;
    },
    enabled: !!slug,
  });

  const companyId = store?.company_id;
  const primary = store?.cor_primaria || "#0ea5e9";
  const secondary = store?.cor_secundaria || "#0f172a";

  const { data: trustConfig } = useQuery({
    queryKey: ["store-trust-config", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", companyId!)
        .single();
      return extractTrustConfig(data?.configuracoes);
    },
    enabled: !!companyId,
  });

  // Load session & favorites
  useEffect(() => {
    if (!companyId) return;
    const saved = localStorage.getItem(`store_session_${companyId}`);
    if (saved) {
      try { setCustomerSession(JSON.parse(saved)); } catch { }
    }
    const savedFavs = localStorage.getItem(`store_favorites_${companyId}`);
    if (savedFavs) {
      try { setFavorites(JSON.parse(savedFavs)); } catch { }
    }
  }, [companyId]);

  const handleLogout = () => {
    if (companyId) localStorage.removeItem(`store_session_${companyId}`);
    setCustomerSession(null);
  };

  const toggleFavorite = useCallback((itemId: string) => {
    setFavorites(prev => {
      const next = prev.includes(itemId)
        ? prev.filter(f => f !== itemId)
        : [...prev, itemId];
      if (companyId) localStorage.setItem(`store_favorites_${companyId}`, JSON.stringify(next));
      return next;
    });
  }, [companyId]);

  // Fetch favorite products details
  const { data: favoriteProducts = [] } = useQuery({
    queryKey: ["store-favorite-products", companyId, favorites],
    queryFn: async () => {
      if (favorites.length === 0) return [];
      const { data } = await supabase
        .from("products")
        .select("id, name, price, image_url, stock_quantity")
        .in("id", favorites)
        .eq("active", true);
      return data || [];
    },
    enabled: !!companyId && favorites.length > 0,
  });

  // Fetch vendedores
  const { data: vendedores = [] } = useQuery({
    queryKey: ["store-vendedores", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_members")
        .select("id, nome, funcao")
        .eq("company_id", companyId!)
        .eq("status", "ativo")
        .eq("funcao", "Vendedor")
        .order("nome");
      if (error) throw error;
      return data || [];
    },
    enabled: !!companyId,
  });

  // Fetch boleto config
  useEffect(() => {
    if (!companyId) return;
    supabase
      .from("companies")
      .select("configuracoes")
      .eq("id", companyId)
      .single()
      .then(({ data }) => {
        const cfg = data?.configuracoes as Record<string, any> | null;
        const opts = cfg?.pdv_parcelas_boleto as ParcelaConfig[] | undefined;
        setParcelasConfig(opts && opts.length > 0 ? opts : []);
        setTaxaBoletoPercent(cfg?.pdv_taxa_boleto ?? 1);
        setPixChave(cfg?.pdv_pix_chave ?? "");
        setPixTipo(cfg?.pdv_pix_tipo ?? "");
        setPixQrcodeUrl(cfg?.pdv_pix_qrcode_url ?? "");
      });
  }, [companyId]);

  useEffect(() => {
    if (paymentMethod !== "boleto") setParcelas(1);
  }, [paymentMethod]);

  // Fetch customer benefits (active discounts)
  const { data: customerBenefits = [] } = useQuery({
    queryKey: ["customer-benefits-cart", customerSession?.customer_id, companyId],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("customer_benefits" as any)
        .select("*")
        .eq("customer_id", customerSession!.customer_id)
        .eq("company_id", companyId!)
        .eq("ativo", true) as any);
      if (error) throw error;
      const now = new Date();
      return ((data || []) as any[]).filter((b: any) => {
        if (b.data_fim && new Date(b.data_fim) < now) return false;
        if (b.data_inicio && new Date(b.data_inicio) > now) return false;
        return true;
      });
    },
    enabled: !!customerSession?.customer_id && !!companyId,
  });

  // Fetch product category_ids for scope matching
  const productIds = items.filter(i => i.type === "product").map(i => i.id);
  const { data: productCategories = [] } = useQuery({
    queryKey: ["product-categories-cart", productIds],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id, category_id")
        .in("id", productIds);
      return (data || []) as { id: string; category_id: string | null }[];
    },
    enabled: productIds.length > 0,
  });

  // Calculate best discount per item
  const getItemDiscount = useCallback((itemId: string, _itemType: string, itemPrice: number): { discount: number; benefitName: string; aplicar_no_preco: boolean } | null => {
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

    const catMap = productCategories.find((p) => p.id === itemId);
    const categoryId = catMap?.category_id ? normalizeId(catMap.category_id) : "";

    let bestDiscount = 0;
    let bestName = "";
    let bestAplicarNoPreco = false;

    for (const b of customerBenefits) {
      if (b.tipo !== "desconto" && b.tipo !== "cupom") continue;
      // Skip hidden benefits - their discount is already baked into item.price
      if (b.aplicar_no_preco) continue;

      const scope = String(b.escopo ?? "todos").trim().toLowerCase();
      const benefitProductIds = normalizeIdList(b.produtos_ids);
      const cIds = normalizeIdList(b.categorias_ids);

      // Strict scope matching
      if (scope === "produtos" || scope === "produto") {
        if (!benefitProductIds.includes(normalizeId(itemId))) continue;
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
  }, [customerBenefits, productCategories]);

  // Auto-select new items
  useEffect(() => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      items.forEach(i => { if (!next.has(i.id)) next.add(i.id); });
      prev.forEach(id => { if (!items.some(i => i.id === id)) next.delete(id); });
      return next;
    });
  }, [items]);

  const requiresReceipt = !METHODS_WITHOUT_RECEIPT.includes(paymentMethod);
  const isLoggedIn = !!customerSession;

  const selectedItems = items.filter(i => selectedIds.has(i.id));
  const selectedTotalItems = selectedItems.reduce((s, i) => s + i.quantity, 0);

  // Calculate totals with discounts
  const { selectedTotalPrice, totalDiscount, itemDiscounts } = useMemo(() => {
    let total = 0;
    let disc = 0;
    const discMap: Record<string, { discount: number; benefitName: string; aplicar_no_preco: boolean }> = {};

    for (const item of selectedItems) {
      const lineTotal = item.price * item.quantity;
      const benefit = getItemDiscount(item.id, item.type, item.price);
      if (benefit) {
        const lineDisc = benefit.discount * item.quantity;
        disc += lineDisc;
        discMap[item.id] = benefit;
        total += lineTotal - lineDisc;
      } else {
        total += lineTotal;
      }
    }
    return { selectedTotalPrice: total, totalDiscount: disc, itemDiscounts: discMap };
  }, [selectedItems, getItemDiscount]);

  const allSelected = items.length > 0 && selectedIds.size === items.length;

  const subtotalBeforeDiscount = selectedTotalPrice + totalDiscount;
  const boletoFeeBeforeDiscount = paymentMethod === "boleto" ? subtotalBeforeDiscount * (taxaBoletoPercent / 100) : 0;
  const boletoFee = paymentMethod === "boleto" ? selectedTotalPrice * (taxaBoletoPercent / 100) : 0;
  const totalBeforeDiscount = subtotalBeforeDiscount + boletoFeeBeforeDiscount;
  const totalWithFee = selectedTotalPrice + boletoFee;

  const selectedOpt = parcelasConfig.find((o) => o.parcelas === parcelas);
  const entrada = selectedOpt ? totalWithFee * (selectedOpt.entrada_percent / 100) : 0;
  const restante = totalWithFee - entrada;
  const valorParcela = parcelas > 1 && selectedOpt ? restante / selectedOpt.parcelas : totalWithFee;

  const MAX_COMPROVANTES = 5;
  const ALLOWED_RECEIPT_TYPES = /^(image\/(png|jpe?g|webp|heic|heif)|application\/pdf)$/i;

  const uploadComprovantes = async (): Promise<string[]> => {
    if (!comprovantes.length || !companyId) return [];
    const urls: string[] = [];
    for (const file of comprovantes) {
      const rawExt = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const ext = rawExt.slice(0, 5) || "jpg";
      const path = `${companyId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from("order-receipts").upload(path, file, {
        contentType: file.type || undefined,
        upsert: false,
      });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from("order-receipts").getPublicUrl(path);
      urls.push(urlData.publicUrl);
    }
    return urls;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const valid: File[] = [];
    for (const file of files) {
      if (!ALLOWED_RECEIPT_TYPES.test(file.type)) {
        toast.error(`"${file.name}": tipo não permitido. Use imagem ou PDF.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`"${file.name}": máximo 10MB por arquivo.`);
        continue;
      }
      valid.push(file);
    }
    setComprovantes((prev) => {
      const next = [...prev, ...valid].slice(0, MAX_COMPROVANTES);
      if (prev.length + valid.length > MAX_COMPROVANTES) {
        toast.error(`Máximo ${MAX_COMPROVANTES} comprovantes.`);
      }
      return next;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeComprovante = (idx: number) => {
    setComprovantes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCheckout = async () => {
    if (!customerSession || !companyId) return;
    setEmailSentTo(null);
    setEmailNotice(null);
    if (requiresReceipt && comprovantes.length === 0) {
      toast.error("Anexe pelo menos um comprovante de pagamento para continuar.");
      return;
    }
    if (vendedores.length > 0 && !vendedorId) {
      toast.error("Selecione o vendedor responsável.");
      return;
    }
    if (selectedItems.length === 0) {
      toast.error("Selecione pelo menos um produto para finalizar.");
      return;
    }
    setLoading(true);
    try {
      let comprovanteUrl: string | null = null;
      if (comprovantes.length > 0) {
        const urls = await uploadComprovantes();
        // Store as newline-separated list — backward compatible with single-URL readers
        comprovanteUrl = urls.join("\n");
      }

      const collectedNumbers: string[] = [];
      let sharedOrderNumber: string | null = null;

      for (const item of selectedItems) {
        const benefit = itemDiscounts[item.id];
        const unitPrice = benefit ? item.price - benefit.discount : item.price;
        const lineTotal = unitPrice * item.quantity * (paymentMethod === "boleto" ? 1 + taxaBoletoPercent / 100 : 1);
        const payload = {
          company_id: companyId,
          customer_id: customerSession.customer_id,
          product_id: item.type === "product" ? item.id : null,
          kit_id: item.type === "kit" ? item.id : null,
          produto_nome: item.name,
          quantidade: item.quantity,
          preco_unitario: unitPrice,
          preco_original: item.price,
          desconto_valor: benefit ? benefit.discount : 0,
          desconto_nome: benefit ? benefit.benefitName : null,
          preco_total: lineTotal,
          forma_pagamento: paymentMethod,
          observacao: observation || null,
          parcelas,
          comprovante_url: comprovanteUrl,
          vendedor_id: vendedorId || customerSession.member_id || null,
          salesperson_id: customerSession.is_salesperson ? customerSession.member_id : null,
          forma_entrega: formaEntrega,
          ...(sharedOrderNumber ? { order_number: sharedOrderNumber } : {}),
        };

        const { data, error } = await supabase
          .from("store_orders")
          .insert(payload as any)
          .select("order_number")
          .single();

        if (error) throw error;

        const currentOrderNumber = (data as any)?.order_number || sharedOrderNumber;
        if (currentOrderNumber) {
          sharedOrderNumber = currentOrderNumber;
          collectedNumbers.push(currentOrderNumber);
        }
      }

      setOrderNumbers(Array.from(new Set(collectedNumbers)));
      setSuccess(true);
      clearCart();

      // Email notification with feedback
      const orderItems = selectedItems.map((item) => {
        const benefit = itemDiscounts[item.id];
        const up = benefit ? item.price - benefit.discount : item.price;
        const lt = up * item.quantity * (paymentMethod === "boleto" ? 1 + taxaBoletoPercent / 100 : 1);
        return {
          nome: item.name,
          quantidade: item.quantity,
          preco_unitario: up,
          preco_total: lt,
          preco_original: item.price,
          desconto_valor: benefit ? benefit.discount * item.quantity : 0,
          desconto_nome: benefit ? benefit.benefitName : null,
        };
      });
      try {
        const { data: emailResult, error: emailError } = await supabase.functions.invoke("notify-store-order", {
          body: {
            company_id: companyId,
            order_number: collectedNumbers[0] || "N/A",
            customer_name: customerSession.nome || "Cliente",
            customer_level: customerSession.nivel_confianca || "",
            items: orderItems,
            forma_pagamento: paymentMethod,
            total: totalWithFee,
            total_desconto: totalDiscount > 0 ? totalDiscount : undefined,
            observacao: observation || undefined,
            comprovante_url: comprovanteUrl || undefined,
            parcelas: parcelas > 1 ? parcelas : undefined,
            entrada: parcelas > 1 && selectedOpt ? entrada : undefined,
            valor_parcela: parcelas > 1 && selectedOpt ? valorParcela : undefined,
            forma_entrega: formaEntrega || undefined,
          },
        });

        if (emailError) {
          console.warn("Email notification failed:", emailError);
          setEmailSentTo(null);
          setEmailNotice("⚠️ Não foi possível confirmar o envio do e-mail de notificação.");
        } else if (emailResult?.success && emailResult?.email_sent_to) {
          setEmailSentTo(emailResult.email_sent_to);
          setEmailNotice(`📧 Notificação enviada para ${emailResult.email_sent_to}`);
        } else if (emailResult?.skipped) {
          setEmailSentTo(null);
          setEmailNotice("⚠️ Nenhum e-mail de pedidos está configurado no site.");
        } else {
          setEmailSentTo(null);
          setEmailNotice("⚠️ Não foi possível confirmar o envio do e-mail de notificação.");
        }
      } catch (e) {
        console.warn("Email notification failed:", e);
        setEmailSentTo(null);
        setEmailNotice("⚠️ Não foi possível confirmar o envio do e-mail de notificação.");
      }
    } catch (err) {
      console.error("Order error:", err);
      toast.error("Erro ao enviar pedido. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const moveToFavorites = (itemId: string) => {
    if (!favorites.includes(itemId)) {
      toggleFavorite(itemId);
    }
    removeItem(itemId);
    toast.success("Produto movido para favoritos");
  };

  if (!store) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-pulse text-slate-400">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ebebeb]">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b shadow-sm" style={{ backgroundColor: primary }}>
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(`/loja/${slug}`)} className="text-white/70 hover:text-white transition-colors">
              <ChevronLeft className="h-5 w-5" />
            </button>
            {store.logo_url ? (
              <img src={store.logo_url} alt={store.nome_loja} className="h-8 w-auto max-w-[120px] object-contain cursor-pointer" onClick={() => navigate(`/loja/${slug}`)} />
            ) : (
              <span className="text-white font-extrabold text-lg cursor-pointer" onClick={() => navigate(`/loja/${slug}`)}>{store.nome_loja}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {customerSession ? (
              <div className="flex items-center gap-2">
                <CustomerLevelBadge nivel={customerSession.nivel_confianca} config={trustConfig} />
                <button onClick={handleLogout} className="flex items-center gap-1.5 text-white/70 hover:text-white text-xs transition-colors">
                  <span className="hidden sm:inline text-white/90 truncate max-w-[80px]">{customerSession.nome}</span>
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button onClick={() => setShowLoginDialog(true)} className="flex items-center gap-1.5 text-white/70 hover:text-white text-xs transition-colors">
                <LogIn className="h-4 w-4" />
                <span className="hidden sm:inline">Entrar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {success ? (
          <div className="bg-white rounded-lg border border-slate-200 p-8 flex flex-col items-center gap-4">
            <CheckCircle className="h-16 w-16" style={{ color: primary }} />
            <h2 className="text-xl font-bold text-slate-800">Pedido Realizado!</h2>
            {orderNumbers.length > 0 && (
              <span className="text-sm font-mono font-bold px-3 py-1 rounded-lg bg-slate-100 text-slate-600">
                Pedido #{orderNumbers[0]}
              </span>
            )}
            <p className="text-sm text-slate-500 text-center max-w-md">
              Seu pedido foi enviado com sucesso. A loja entrará em contato em breve.
            </p>
            {emailNotice && (
              <p className="text-xs text-slate-400 text-center">
                {emailSentTo ? (
                  <>📧 Notificação enviada para <span className="font-semibold text-slate-600">{emailSentTo}</span></>
                ) : (
                  emailNotice
                )}
              </p>
            )}
            <button
              onClick={() => navigate(`/loja/${slug}`)}
              className="mt-4 px-8 py-3 rounded-lg text-white font-bold"
              style={{ backgroundColor: primary }}
            >
              Voltar para a Loja
            </button>
          </div>
        ) : items.length === 0 && favoriteProducts.length === 0 ? (
          <div className="bg-white rounded-lg border border-slate-200 p-12 flex flex-col items-center gap-4">
            <ShoppingBag className="h-16 w-16 text-slate-200" />
            <h2 className="text-lg font-semibold text-slate-500">Seu carrinho está vazio</h2>
            <button
              onClick={() => navigate(`/loja/${slug}`)}
              className="mt-2 text-sm font-semibold hover:underline"
              style={{ color: primary }}
            >
              Continuar comprando
            </button>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-4">
            {/* LEFT: Cart Items + Favorites */}
            <div className="flex-1 space-y-4">
              {/* Cart items card */}
              {items.length > 0 && (
                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => {
                        if (allSelected) {
                          setSelectedIds(new Set());
                        } else {
                          setSelectedIds(new Set(items.map(i => i.id)));
                        }
                      }}
                      className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
                    />
                    <h2 className="text-base font-semibold text-slate-800">
                      Produtos de <span className="font-bold">{store.nome_loja}</span>
                    </h2>
                  </div>

                  {/* Items */}
                  <div className="divide-y divide-slate-100">
                    {items.map((item) => (
                      <div key={item.id} className="px-5 py-4 flex items-start gap-3 overflow-hidden">
                        {/* Checkbox */}
                        <input
                          type="checkbox"
                          checked={selectedIds.has(item.id)}
                          onChange={() => {
                            setSelectedIds(prev => {
                              const next = new Set(prev);
                              if (next.has(item.id)) next.delete(item.id);
                              else next.add(item.id);
                              return next;
                            });
                          }}
                          className="w-4 h-4 mt-2 rounded accent-blue-600 cursor-pointer shrink-0"
                        />
                        <div
                          className="w-20 h-20 rounded-md overflow-hidden bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                          onClick={() => navigate(`/loja/${slug}/${item.id}`)}
                        >
                          {item.image_url ? (
                            <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="h-8 w-8 text-slate-300" />
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0 overflow-hidden">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <h3
                                className="text-sm text-slate-700 leading-snug cursor-pointer hover:text-blue-600 transition-colors line-clamp-2 break-words [overflow-wrap:anywhere]"
                                onClick={() => navigate(`/loja/${slug}/${item.id}`)}
                                title={item.name}
                              >
                                {item.name}
                              </h3>
                              {item.type === "kit" && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full text-white mt-1 inline-block" style={{ backgroundColor: primary }}>Kit</span>
                              )}
                            </div>
                            {/* Price on right */}
                            <div className="text-right shrink-0 max-w-[40%]">
                              {itemDiscounts[item.id] && !itemDiscounts[item.id].aplicar_no_preco ? (
                                <>
                                  <p className="text-[11px] text-slate-400 line-through">
                                    {formatPrice(item.price * item.quantity)}
                                  </p>
                                  <p className="text-lg font-semibold text-slate-900">
                                    {formatPrice((item.price - itemDiscounts[item.id].discount) * item.quantity)}
                                  </p>
                                  <div className="flex items-center gap-1 justify-end mt-0.5">
                                    <Percent className="h-3 w-3 text-emerald-500" />
                                    <span className="text-[10px] font-medium text-emerald-600">
                                      {itemDiscounts[item.id].benefitName}
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <p className="text-lg font-semibold text-slate-900">
                                    {formatPrice(itemDiscounts[item.id] 
                                      ? (item.price - itemDiscounts[item.id].discount) * item.quantity 
                                      : item.price * item.quantity)}
                                  </p>
                                  {item.quantity > 1 && (
                                    <p className="text-[11px] text-slate-400">
                                      {formatPrice(itemDiscounts[item.id] 
                                        ? item.price - itemDiscounts[item.id].discount 
                                        : item.price)} cada
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          {/* Quantity + actions row */}
                          <div className="flex items-center gap-4 mt-3">
                            {/* Quantity controls */}
                            <div className="flex items-center border border-slate-200 rounded-md">
                              <button
                                onClick={() => updateQuantity(item.id, item.quantity - 1)}
                                className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 transition-colors rounded-l-md"
                                style={{ color: primary }}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-10 text-center text-sm font-medium text-slate-800 border-x border-slate-200">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 transition-colors rounded-r-md"
                                style={{ color: primary }}
                                disabled={item.maxQuantity != null && item.quantity >= item.maxQuantity}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {/* Available stock */}
                            {item.maxQuantity != null && (
                              <span className="text-xs text-slate-400">
                                +{item.maxQuantity} disponíve{item.maxQuantity === 1 ? "l" : "is"}
                              </span>
                            )}

                            {/* Spacer */}
                            <div className="flex-1" />

                            {/* Actions */}
                            <button
                              onClick={() => removeItem(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"
                              title="Remover"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => moveToFavorites(item.id)}
                              className="p-1.5 text-slate-400 hover:text-red-400 transition-colors"
                              title="Mover para favoritos"
                            >
                              <Heart className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Favorites section */}
              {favoriteProducts.length > 0 && (
                <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
                    <Heart className="h-4 w-4 text-red-400" />
                    <h2 className="text-base font-semibold text-slate-800">Favoritos</h2>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {favoriteProducts.map((fav: any) => {
                      const isInCart = items.some(i => i.id === fav.id);
                      return (
                        <div key={fav.id} className="px-5 py-3 flex items-center gap-4">
                          <div
                            className="w-14 h-14 rounded-md overflow-hidden bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                            onClick={() => navigate(`/loja/${slug}/${fav.id}`)}
                          >
                            {fav.image_url ? (
                              <img src={fav.image_url} alt={fav.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="h-5 w-5 text-slate-300" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3
                              className="text-sm text-slate-700 truncate cursor-pointer hover:text-blue-600 transition-colors"
                              onClick={() => navigate(`/loja/${slug}/${fav.id}`)}
                            >
                              {fav.name}
                            </h3>
                            <p className="text-sm font-semibold text-slate-900 mt-0.5">{formatPrice(fav.price)}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {!isInCart && (
                              <button
                                onClick={() => {
                                  cart.addItem({
                                    id: fav.id,
                                    type: "product",
                                    name: fav.name,
                                    price: fav.price,
                                    image_url: fav.image_url,
                                    maxQuantity: fav.stock_quantity,
                                  });
                                  toast.success(`${fav.name} adicionado ao carrinho`);
                                }}
                                className="text-xs font-semibold px-3 py-1.5 rounded-md border transition-colors hover:bg-slate-50"
                                style={{ borderColor: primary, color: primary }}
                              >
                                Adicionar
                              </button>
                            )}
                            <button
                              onClick={() => toggleFavorite(fav.id)}
                              className="p-1.5 text-red-400 hover:text-red-500 transition-colors"
                              title="Remover dos favoritos"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {items.length > 0 && (
                <button
                  onClick={() => navigate(`/loja/${slug}`)}
                  className="text-sm font-semibold hover:underline"
                  style={{ color: primary }}
                >
                  ← Continuar comprando
                </button>
              )}
            </div>

            {/* RIGHT: Purchase Summary Sidebar */}
            {items.length > 0 && (
            <div className="lg:w-[340px] shrink-0">
              <div className="bg-white rounded-lg border border-slate-200 p-5 sticky top-16 space-y-4 relative">
                {totalDiscount > 0 && (
                  <img
                    src={descontoTag}
                    alt="Desconto"
                    className="absolute -top-8 -right-8 w-32 h-32 object-contain pointer-events-none z-10 rotate-12 drop-shadow-lg"
                  />
                )}
                <h3 className="text-base font-semibold text-slate-800">Resumo da compra</h3>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Produtos ({selectedTotalItems})</span>
                    <span className="font-medium text-slate-700">{formatPrice(selectedTotalPrice + totalDiscount)}</span>
                  </div>
                  {totalDiscount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-emerald-600 flex items-center gap-1">
                        <Percent className="h-3 w-3" />
                        Descontos
                      </span>
                      <span className="font-medium text-emerald-600">- {formatPrice(totalDiscount)}</span>
                    </div>
                  )}
                  {boletoFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Taxa boleto ({taxaBoletoPercent}%)</span>
                      <span className="font-medium text-slate-700">+ {formatPrice(boletoFee)}</span>
                    </div>
                  )}
                </div>

                {/* Active customer benefits info */}
                {customerBenefits.filter((b: any) => !b.aplicar_no_preco).length > 0 && totalDiscount === 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-1.5">
                    <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                      <Tag className="h-3 w-3" />
                      Seus benefícios ativos
                    </p>
                    {customerBenefits.filter((b: any) => !b.aplicar_no_preco).map((b: any) => (
                      <div key={b.id} className="text-[11px] text-emerald-600">
                        <span className="font-medium">{b.nome}</span>
                        {b.escopo === "categorias" && <span className="text-emerald-500"> • Categorias específicas</span>}
                        {b.escopo === "produtos" && <span className="text-emerald-500"> • Produtos específicos</span>}
                        {b.escopo === "todos" && <span className="text-emerald-500"> • Todos os produtos</span>}
                      </div>
                    ))}
                    <p className="text-[10px] text-emerald-500 italic">Adicione produtos elegíveis para aplicar o desconto</p>
                  </div>
                )}

                {/* Applied discounts detail */}
                {totalDiscount > 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-1">
                    <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                      <Percent className="h-3 w-3" />
                      Descontos aplicados
                    </p>
                    {Object.entries(itemDiscounts).map(([id, d]) => {
                      const item = items.find(i => i.id === id);
                      if (!item) return null;
                      return (
                        <div key={id} className="flex items-start justify-between gap-2 text-[11px] text-emerald-600 min-w-0">
                          <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]" title={item.name}>{item.name}</span>
                          <span className="font-medium shrink-0 ml-2">-{formatPrice(d.discount * item.quantity)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="border-t border-slate-100 pt-3 space-y-1">
                  {totalDiscount > 0 && (
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-slate-500">Valor sem desconto</span>
                      <span className="text-sm text-slate-400 line-through">{formatPrice(totalBeforeDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-base font-semibold text-slate-800">{totalDiscount > 0 ? "Total com desconto" : "Total"}</span>
                    <span className="text-xl font-bold" style={{ color: primary }}>
                      {formatPrice(totalWithFee)}
                    </span>
                  </div>
                </div>

                {!isLoggedIn ? (
                  <button
                    onClick={() => setShowLoginDialog(true)}
                    className="w-full flex items-center justify-center gap-2 py-3.5 rounded-lg text-white font-bold text-sm"
                    style={{ backgroundColor: primary }}
                  >
                    <LogIn className="h-5 w-5" />
                    Entrar para Finalizar
                  </button>
                ) : (
                  <>
                    {/* Payment method */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">Forma de Pagamento</label>
                      <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                        <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {PAYMENT_METHODS.map((m) => (
                            <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* PIX: show QR code and copy key */}
                    {paymentMethod === "pix" && pixChave && (
                      <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
                        <p className="text-xs font-semibold text-emerald-700 text-center">Pagamento via PIX</p>
                        <div className="flex justify-center">
                          <img
                            src={pixQrcodeUrl || `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(pixChave)}&margin=8`}
                            alt="QR Code PIX"
                            className="w-[160px] h-[160px] rounded-lg border border-emerald-200 bg-white p-1 object-contain"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-[10px] text-emerald-600 text-center">
                            {pixTipo ? `Chave ${pixTipo}: ` : "Chave: "}{pixChave}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(pixChave);
                              setPixCopied(true);
                              toast.success("Chave PIX copiada!");
                              setTimeout(() => setPixCopied(false), 3000);
                            }}
                            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all"
                            style={{
                              backgroundColor: pixCopied ? "#059669" : primary,
                              color: "#fff",
                            }}
                          >
                            {pixCopied ? (
                              <><CheckCircle className="h-3.5 w-3.5" /> Copiado!</>
                            ) : (
                              "📋 Copiar chave PIX"
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Boleto: block installments for pending customers */}
                    {paymentMethod === "boleto" && customerSession?.status_financeiro === "pendente" && (
                      <div className="text-xs p-3 rounded-lg text-center bg-amber-50 text-amber-700 border border-amber-200">
                        Clientes com status financeiro pendente não podem parcelar no boleto.
                      </div>
                    )}

                    {/* Boleto installments */}
                    {paymentMethod === "boleto" && parcelasConfig.length > 0 && customerSession?.status_financeiro !== "pendente" && (
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                          <Receipt className="h-3 w-3" /> Parcelamento
                        </label>
                        <div className="flex gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setParcelas(1)}
                            className={`px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-all ${parcelas === 1 ? "border-slate-800 bg-slate-800/10 text-slate-800" : "border-slate-200 text-slate-500"}`}
                          >
                            1x (à vista)
                          </button>
                          {[...parcelasConfig].sort((a, b) => a.parcelas - b.parcelas).map((opt) => {
                            const vp = (totalWithFee - totalWithFee * (opt.entrada_percent / 100)) / opt.parcelas;
                            return (
                              <button
                                key={opt.parcelas}
                                type="button"
                                onClick={() => setParcelas(opt.parcelas)}
                                className={`px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-all ${parcelas === opt.parcelas ? "border-slate-800 bg-slate-800/10 text-slate-800" : "border-slate-200 text-slate-500"}`}
                              >
                                {opt.parcelas}x
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Boleto breakdown */}
                    {paymentMethod === "boleto" && parcelas > 1 && selectedOpt && (
                      <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5 text-xs">
                        {selectedOpt.entrada_percent > 0 && (
                          <div className="flex justify-between">
                            <span className="text-slate-600">Entrada ({selectedOpt.entrada_percent}%) Pix</span>
                            <span className="font-bold text-slate-700">{formatPrice(entrada)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span className="text-slate-600">{parcelas}x de {formatPrice(valorParcela)}</span>
                          <span className="font-bold text-slate-700">{formatPrice(restante)}</span>
                        </div>
                      </div>
                    )}

                    {/* Receipt upload (multi) */}
                    {requiresReceipt && (
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-600 flex items-center gap-1">
                          <Paperclip className="h-3 w-3" />
                          Comprovantes <span className="text-red-500">*</span>
                          <span className="ml-auto text-[10px] text-slate-400 font-normal">
                            {comprovantes.length}/{MAX_COMPROVANTES}
                          </span>
                        </label>
                        <p className="text-[11px] text-slate-500 -mt-1">
                          Anexe um ou mais comprovantes (ex: pagamentos de bancos diferentes).
                        </p>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*,.pdf"
                          multiple
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        {comprovantes.length > 0 && (
                          <div className="space-y-1.5">
                            {comprovantes.map((file, idx) => (
                              <div
                                key={`${file.name}-${idx}`}
                                className="flex items-center gap-2 p-2.5 rounded-md border border-emerald-200 bg-emerald-50"
                              >
                                <FileText className="h-4 w-4 text-emerald-600 shrink-0" />
                                <p className="text-xs font-medium text-emerald-800 truncate flex-1">
                                  {file.name}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => removeComprovante(idx)}
                                  className="p-0.5 text-emerald-600 hover:text-emerald-800"
                                  aria-label={`Remover ${file.name}`}
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        {comprovantes.length < MAX_COMPROVANTES && (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full flex items-center justify-center gap-1.5 p-2.5 rounded-md border-2 border-dashed border-slate-300 hover:border-slate-400 text-slate-500 text-xs font-medium"
                          >
                            <Paperclip className="h-3.5 w-3.5" />
                            {comprovantes.length === 0 ? "Anexar comprovante" : "Adicionar outro comprovante"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Vendedor */}
                    {vendedores.length > 0 && (
                      <div>
                        <label className="text-xs font-medium text-slate-600 mb-1 flex items-center gap-1">
                          <UserCheck className="h-3 w-3" />
                          Vendedor <span className="text-red-500">*</span>
                        </label>
                        <Select value={vendedorId} onValueChange={setVendedorId}>
                          <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Selecione" /></SelectTrigger>
                          <SelectContent>
                            {vendedores.map((v: any) => (
                              <SelectItem key={v.id} value={v.id}>{v.nome}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}

                    {/* Shipping method */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 flex items-center gap-1">
                        <Truck className="h-3 w-3" />
                        Forma de Entrega
                      </label>
                      <Select value={formaEntrega} onValueChange={setFormaEntrega}>
                        <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="retirada">Retirada no local</SelectItem>
                          <SelectItem value="entrega">Entrega / Envio</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Observation */}
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">Observação (opcional)</label>
                      <Textarea
                        value={observation}
                        onChange={(e) => setObservation(e.target.value)}
                        placeholder="Alguma observação..."
                        rows={2}
                        maxLength={500}
                        className="text-sm"
                      />
                    </div>

                    {/* Submit */}
                    <button
                      onClick={handleCheckout}
                      disabled={loading || (requiresReceipt && comprovantes.length === 0)}
                      className="w-full flex items-center justify-center gap-2 py-3.5 rounded-lg text-white font-bold text-sm transition-all hover:brightness-110 disabled:opacity-50"
                      style={{ backgroundColor: primary }}
                    >
                      {loading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        "Continuar a compra"
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>
            )}
          </div>
        )}
      </div>

      {/* Login Dialog */}
      {store?.company_id && (
        <StoreLoginDialog
          open={showLoginDialog}
          onOpenChange={setShowLoginDialog}
          companyId={store.company_id}
          primary={primary}
          storeName={store.nome_loja}
          onLogin={setCustomerSession}
        />
      )}
    </div>
  );
};

export default LojaCarrinho;
