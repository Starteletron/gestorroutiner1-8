import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import StoreLoginDialog, { StoreCustomerSession } from "@/components/loja/StoreLoginDialog";
import StoreOrderDialog from "@/components/loja/StoreOrderDialog";
import { useStoreCart } from "@/contexts/StoreCartContext";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Share2,
  ShoppingBag,
  ShoppingCart,
  MessageCircle,
  Store,
  Phone,
  Clock,
  Instagram,
  Facebook,
  Shield,
  Truck,
  CreditCard,
  LogIn,
  LogOut,
  Plus,
  Heart,
} from "lucide-react";

interface StoreConfig {
  id: string;
  company_id: string;
  slug: string;
  ativo: boolean;
  nome_loja: string;
  descricao: string;
  logo_url: string | null;
  banner_url: string | null;
  cor_primaria: string;
  cor_secundaria: string;
  whatsapp: string | null;
  telefone: string | null;
  instagram: string | null;
  facebook: string | null;
  horario_funcionamento: string | null;
  product_display_options: {
    mostrar_preco?: boolean;
    mostrar_preco_apenas_logado?: boolean;
    mostrar_parcelas?: boolean;
  } | null;
}

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  price_bronze: number | null;
  price_prata: number | null;
  price_ouro: number | null;
  cost: number | null;
  stock_quantity: number | null;
  sku: string | null;
  active: boolean | null;
  image_url: string | null;
  unit: string | null;
  category_id: string | null;
  fixed_discount_percentage?: number | null;
}

const LojaProdutoDetalhe = () => {
  const { slug, productId, kitId } = useParams<{ slug: string; productId?: string; kitId?: string }>();
  const navigate = useNavigate();
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [showOrderDialog, setShowOrderDialog] = useState(false);
  const [customerSession, setCustomerSession] = useState<StoreCustomerSession | null>(null);
  const cart = useStoreCart();

  const isKit = !!kitId;
  const itemId = kitId || productId;

  const { data: store, isLoading: storeLoading } = useQuery({
    queryKey: ["public-store", slug?.toLowerCase()],
    queryFn: async () => {
      const normalizedSlug = slug?.toLowerCase();
      const { data, error } = await supabase
        .from("company_store_config")
        .select("*")
        .eq("slug", normalizedSlug!)
        .eq("ativo", true)
        .maybeSingle();
      if (error) throw error;
      return data as StoreConfig | null;
    },
    enabled: !!slug,
  });

  // Favorites
  const [isFavorite, setIsFavorite] = useState(false);

  // Load session and favorites from localStorage
  useEffect(() => {
    if (!store?.company_id) return;
    const saved = localStorage.getItem(`store_session_${store.company_id}`);
    if (saved) {
      try { setCustomerSession(JSON.parse(saved)); } catch {}
    }
    // Check if this product is favorited
    if (itemId) {
      const savedFavs = localStorage.getItem(`store_favorites_${store.company_id}`);
      if (savedFavs) {
        try {
          const favs = JSON.parse(savedFavs) as string[];
          setIsFavorite(favs.includes(itemId));
        } catch {}
      }
    }
  }, [store?.company_id, itemId]);

  const toggleFavorite = () => {
    if (!store?.company_id || !itemId) return;
    const key = `store_favorites_${store.company_id}`;
    const savedFavs = localStorage.getItem(key);
    let favs: string[] = [];
    try { favs = savedFavs ? JSON.parse(savedFavs) : []; } catch {}
    
    if (favs.includes(itemId)) {
      favs = favs.filter(f => f !== itemId);
      setIsFavorite(false);
    } else {
      favs.push(itemId);
      setIsFavorite(true);
    }
    localStorage.setItem(key, JSON.stringify(favs));
  };

  const handleLogout = () => {
    if (store?.company_id) {
      localStorage.removeItem(`store_session_${store.company_id}`);
    }
    setCustomerSession(null);
  };

  // Fetch product (regular product)
  const { data: product, isLoading: productLoading } = useQuery({
    queryKey: ["public-product", itemId, store?.company_id],
    queryFn: async () => {
      if (isKit) {
        // Fetch kit data using RPC to get accurate mounted_count
        const { data: kits, error } = await supabase
          .rpc("get_public_kit_data", { p_company_id: store!.company_id });
        
        if (error) throw error;
        
        const kitData = (kits || []).find((k: any) => k.id === itemId);
        if (!kitData) return null;

        return {
          id: kitData.id,
          name: kitData.name,
          description: kitData.description,
          price: kitData.price,
          price_bronze: kitData.price_bronze,
          price_prata: kitData.price_prata,
          price_ouro: kitData.price_ouro,
          cost: null,
          stock_quantity: Number(kitData.mounted_count) || 0,
          sku: kitData.sku,
          active: true, // If it's in the RPC results, it's active
          image_url: kitData.image_url,
          unit: null,
          category_id: null,
          fixed_discount_percentage: kitData.fixed_discount_percentage,
        } as Product;
      }

      const { data, error } = await supabase
        .from("products")
        .select("id, name, description, price, price_bronze, price_prata, price_ouro, cost, stock_quantity, sku, active, image_url, unit, category_id, fixed_discount_percentage")
        .eq("id", itemId!)
        .eq("active", true)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;

      // Merge serial counts for accurate stock
      if (store?.company_id) {
        const { data: serialCounts } = await supabase
          .rpc("get_product_serial_counts", { p_company_id: store.company_id });
        const match = (serialCounts || []).find((r: any) => r.product_id === data.id);
        if (match) {
          // Only use 'available' serials for individual product stock.
          // Serials that are 'em_kit' belong to mounted kits and shouldn't be sold separately.
          data.stock_quantity = Number(match.available_count) || 0;
        }
      }

      return data as Product | null;
    },
    enabled: !!itemId && !!store?.company_id,
  });

  // Fetch kit components (only for kits)
  const { data: kitComponents = [] } = useQuery({
    queryKey: ["public-kit-components", itemId, store?.company_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("product_kit_items")
        .select("id, quantity, product_id")
        .eq("kit_id", itemId!);
      if (error) throw error;
      if (!data || data.length === 0) return [];

      // Fetch product details for each component
      const productIds = data.map((c: any) => c.product_id);
      const { data: products } = await supabase
        .from("products")
        .select("id, name, image_url, sku")
        .in("id", productIds);

      return data.map((c: any) => {
        const prod = (products || []).find((p: any) => p.id === c.product_id);
        return {
          id: c.id,
          quantity: c.quantity,
          product_id: c.product_id,
          name: prod?.name || "Produto",
          image_url: prod?.image_url || null,
          sku: prod?.sku || null,
        };
      });
    },
    enabled: isKit && !!itemId,
  });

  // Fetch extra images (product_images for products, kit_images for kits)
  const { data: extraImages } = useQuery({
    queryKey: ["public-item-images", itemId, isKit],
    queryFn: async () => {
      if (isKit) {
        const { data, error } = await supabase
          .from("kit_images")
          .select("id, image_url")
          .eq("kit_id", itemId!)
          .order("sort_order");
        if (error) throw error;
        return data || [];
      }
      const { data, error } = await supabase
        .from("product_images")
        .select("id, image_url")
        .eq("product_id", itemId!)
        .order("sort_order");
      if (error) throw error;
      return data || [];
    },
    enabled: !!itemId,
  });

  // Fetch customer benefits for hidden discount logic
  const { data: customerBenefits = [] } = useQuery({
    queryKey: ["customer-benefits-detail", customerSession?.customer_id, store?.company_id],
    queryFn: async () => {
      const { data, error } = await (supabase
        .from("customer_benefits" as any)
        .select("*")
        .eq("customer_id", customerSession!.customer_id)
        .eq("ativo", true) as any);
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!customerSession?.customer_id && !!store?.company_id,
  });

  // Build all images array: main + extras
  const allImages: string[] = [
    ...(product?.image_url ? [product.image_url] : []),
    ...(extraImages || []).map((img) => img.image_url),
  ];
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);

  const formatPrice = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  // Apply hidden benefit discount
  // IMPORTANT: For hidden benefits, calculate discount from ORIGINAL product.price
  // to avoid double discount (tier price already discounted + benefit discount)
  const getDisplayPrice = useCallback(() => {
    if (!product) return 0;
    const nivel = customerSession?.nivel_confianca;
    let tierPrice = product.price;
    if (nivel === "ouro" && product.price_ouro != null && product.price_ouro > 0) tierPrice = product.price_ouro;
    else if (nivel === "prata" && product.price_prata != null && product.price_prata > 0) tierPrice = product.price_prata;
    else if (nivel === "bronze" && product.price_bronze != null && product.price_bronze > 0) tierPrice = product.price_bronze;

    // Apply fixed discount if present
    if (product.fixed_discount_percentage && product.fixed_discount_percentage > 0) {
      tierPrice = tierPrice * (1 - product.fixed_discount_percentage / 100);
    }

    if (!customerSession || customerBenefits.length === 0) return tierPrice;

    const normalizeId = (v: unknown) => String(v ?? "").trim().toLowerCase();
    const normalizeIdList = (arr: unknown) => {
      if (!Array.isArray(arr)) return [];
      return arr.map((x) => normalizeId(x)).filter(Boolean);
    };

    let bestHiddenFinalPrice = Infinity;
    let hasHiddenBenefit = false;

    for (const b of customerBenefits) {
      if (b.tipo !== "desconto" && b.tipo !== "cupom") continue;
      if (!b.aplicar_no_preco) continue;

      const scope = String(b.escopo ?? "todos").trim().toLowerCase();
      const benefitProductIds = normalizeIdList(b.produtos_ids);
      const cIds = normalizeIdList(b.categorias_ids);

      if (scope === "produtos" || scope === "produto") {
        if (!benefitProductIds.includes(normalizeId(product.id))) continue;
      } else if (scope === "categorias" || scope === "categoria") {
        if (!product.category_id || cIds.length === 0 || !cIds.includes(normalizeId(product.category_id))) continue;
      }

      // Calculate discount from ORIGINAL price, not tier price
      const originalPrice = product.price;
      let disc = 0;
      if (b.tipo_valor === "percentual") {
        disc = originalPrice * (b.valor / 100);
      } else {
        disc = Math.min(b.valor, originalPrice);
      }
      const finalPrice = Math.max(0, originalPrice - disc);
      if (finalPrice < bestHiddenFinalPrice) {
        bestHiddenFinalPrice = finalPrice;
        hasHiddenBenefit = true;
      }
    }

    // Use the best between tier price and benefit price (no stacking)
    if (hasHiddenBenefit) {
      return Math.min(tierPrice, bestHiddenFinalPrice);
    }
    return tierPrice;
  }, [customerSession, product, customerBenefits]);

  const displayPrice = getDisplayPrice();

  const handleShare = async () => {
    const url = window.location.href;
    const text = product ? `Confira: ${product.name}${canSeePrice ? ` por ${formatPrice(displayPrice)}` : ""}` : "";
    if (navigator.share) {
      try { await navigator.share({ title: product?.name || "", text, url }); } catch {}
    } else {
      navigator.clipboard.writeText(`${text} - ${url}`);
    }
  };

  if (storeLoading || productLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="animate-pulse text-slate-400">Carregando...</div>
      </div>
    );
  }

  if (!store || !product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-slate-500 gap-4">
        <Store className="h-12 w-12 text-slate-300" />
        <h1 className="text-xl font-semibold">{isKit ? "Kit não encontrado" : "Produto não encontrado"}</h1>
        <button
          onClick={() => navigate(`/loja/${slug}`)}
          className="text-sm text-blue-600 hover:underline"
        >
          Voltar para a loja
        </button>
      </div>
    );
  }

  const primary = store.cor_primaria || "#0ea5e9";
  const secondary = store.cor_secundaria || "#0f172a";
  const opts = store.product_display_options || {};
  const isLoggedIn = !!customerSession;
  const canSeePrice = (opts.mostrar_preco !== false) && (!opts.mostrar_preco_apenas_logado || isLoggedIn);
  const showInstallments = opts.mostrar_parcelas !== false && canSeePrice;

  const whatsappLink = store.whatsapp
    ? `https://wa.me/${store.whatsapp.replace(/\D/g, "")}`
    : null;
  const whatsappBuyLink = whatsappLink
    ? `${whatsappLink}?text=${encodeURIComponent(
        `Olá! Tenho interesse no produto: ${product.name}${canSeePrice ? ` (${formatPrice(displayPrice)})` : ""}${product.sku ? ` - SKU: ${product.sku}` : ""}`
      )}`
    : null;


  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header
        className="sticky top-0 z-50 border-b shadow-sm"
        style={{ backgroundColor: secondary, borderColor: `${primary}33` }}
      >
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/loja/${slug}`)}
              className="text-white/60 hover:text-white transition-colors mr-1"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            {store.logo_url ? (
              <img
                src={store.logo_url}
                alt={store.nome_loja}
                className="h-8 w-8 rounded-lg object-cover"
              />
            ) : (
              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold text-sm"
                style={{ backgroundColor: primary }}
              >
                {store.nome_loja.charAt(0).toUpperCase()}
              </div>
            )}
            <h1
              className="text-base font-bold text-white cursor-pointer hover:opacity-80"
              onClick={() => navigate(`/loja/${slug}`)}
            >
              {store.nome_loja}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="text-white/60 hover:text-white transition-colors p-1.5"
            >
              <Share2 className="h-4 w-4" />
            </button>
            <button
              onClick={toggleFavorite}
              className="transition-colors p-1.5"
              title={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? "fill-red-400 text-red-400" : "text-white/60 hover:text-white"}`} />
            </button>
            {whatsappLink && (
              <a
                href={whatsappLink}
                target="_blank"
                rel="noopener"
                className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full text-white transition-colors"
                style={{ backgroundColor: "#25D366" }}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
            {/* Cart icon */}
            <button
              onClick={() => navigate(`/loja/${slug}/carrinho`)}
              className="relative text-white/80 hover:text-white transition-colors p-1"
              title="Carrinho"
            >
              <ShoppingCart className="h-5 w-5" />
              {cart.totalItems > 0 && (
                <span
                  className="absolute -top-1 -right-1 text-[10px] font-bold text-white w-4 h-4 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: "#ef4444" }}
                >
                  {cart.totalItems}
                </span>
              )}
            </button>
            {/* Login / User */}
            {customerSession ? (
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-white/60 hover:text-white text-xs transition-colors"
              >
                <span className="hidden sm:inline text-white/80 truncate max-w-[80px]">{customerSession.nome}</span>
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={() => setShowLoginDialog(true)}
                className="flex items-center gap-1.5 text-white/60 hover:text-white text-xs transition-colors"
              >
                <LogIn className="h-4 w-4" />
                <span className="hidden sm:inline">Entrar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 py-3">
        <nav className="text-xs text-slate-400 flex items-center gap-1">
          <button onClick={() => navigate(`/loja/${slug}`)} className="hover:text-slate-600 transition-colors">
            {store.nome_loja}
          </button>
          <span>/</span>
          <span className="text-slate-600 truncate max-w-[250px]">{product.name}</span>
        </nav>
      </div>

      {/* Main Product Layout - ML Style: 3 columns */}
      <div className="max-w-7xl mx-auto px-4 pb-10">
        <div className="flex flex-col lg:flex-row gap-5">
          {/* LEFT COLUMN: Images + Product Info */}
          <div className="flex-1 bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex flex-col lg:flex-row p-5 lg:p-8 gap-6">
              {/* Vertical Thumbnails */}
              {allImages.length > 1 && (
                <div className="hidden lg:flex flex-col gap-2 shrink-0">
                  {allImages.map((img, idx) => (
                    <button
                      key={idx}
                      onMouseEnter={() => setSelectedImageIdx(idx)}
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`w-12 h-12 rounded-md overflow-hidden border-2 transition-all ${
                        idx === selectedImageIdx ? "border-blue-500 shadow-sm" : "border-slate-200 hover:border-slate-400 opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              {/* Main Image */}
              <div className="flex-1 flex items-center justify-center">
                <div className="w-full max-w-lg aspect-square flex items-center justify-center relative">
                  {/* Favorite heart button */}
                  <button
                    onClick={toggleFavorite}
                    className="absolute top-2 right-2 z-10 w-9 h-9 flex items-center justify-center rounded-md border border-slate-200 bg-white hover:bg-slate-50 transition-colors shadow-sm"
                    title={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                  >
                    <Heart className={`h-5 w-5 transition-colors ${isFavorite ? "fill-red-500 text-red-500" : "text-slate-400"}`} />
                  </button>
                  {allImages.length > 0 ? (
                    <>
                      <img
                        src={allImages[selectedImageIdx] || allImages[0]}
                        alt={product.name}
                        className="max-w-full max-h-full object-contain"
                      />
                      {allImages.length > 1 && (
                        <>
                          <button
                            onClick={() => setSelectedImageIdx((prev) => (prev - 1 + allImages.length) % allImages.length)}
                            className="lg:hidden absolute left-1 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-1.5 shadow-md transition-colors"
                          >
                            <ChevronLeft className="h-4 w-4 text-slate-700" />
                          </button>
                          <button
                            onClick={() => setSelectedImageIdx((prev) => (prev + 1) % allImages.length)}
                            className="lg:hidden absolute right-1 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-1.5 shadow-md transition-colors"
                          >
                            <ChevronRight className="h-4 w-4 text-slate-700" />
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="flex flex-col items-center gap-3 text-slate-300">
                      <ShoppingBag className="h-20 w-20" />
                      <span className="text-sm">Sem imagem</span>
                    </div>
                  )}
                </div>
                {/* Mobile thumbnails */}
                {allImages.length > 1 && (
                  <div className="lg:hidden flex items-center gap-2 mt-3 justify-center absolute -bottom-8 left-1/2 -translate-x-1/2">
                    {allImages.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedImageIdx(idx)}
                        className={`rounded-full transition-all ${idx === selectedImageIdx ? "w-2.5 h-2.5 bg-slate-700" : "w-2 h-2 bg-slate-300"}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Product Name + Info below image on the same card */}
            <div className="border-t border-slate-100 p-5 lg:p-8 space-y-4">
              {/* Name */}
              <div className="flex items-start gap-2">
                {product.sku && (
                  <span className="text-[11px] text-slate-400 shrink-0 mt-1">
                    SKU: {product.sku}
                  </span>
                )}
              </div>
              <h1 className="text-xl lg:text-2xl font-semibold text-slate-900 leading-snug">
                {product.name}
                {isKit && (
                  <span className="ml-2 text-[10px] font-bold px-2.5 py-1 rounded-full text-white align-middle" style={{ backgroundColor: primary }}>
                    Kit
                  </span>
                )}
                {product.fixed_discount_percentage && product.fixed_discount_percentage > 0 && (
                  <span className="ml-2 text-[10px] font-bold px-2.5 py-1 rounded-full text-white align-middle bg-emerald-500">
                    -{product.fixed_discount_percentage}% OFF
                  </span>
                )}
              </h1>

              {/* Price (inside left card, ML style) */}
              {canSeePrice && (
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl lg:text-4xl font-light text-slate-900">
                      {formatPrice(displayPrice)}
                    </span>
                    {product.fixed_discount_percentage && product.fixed_discount_percentage > 0 && (
                      <span className="text-sm text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                        {product.fixed_discount_percentage}% OFF
                      </span>
                    )}
                  </div>
                  {showInstallments && displayPrice > 0 && (
                    <p className="text-sm" style={{ color: primary }}>
                      3x {formatPrice(displayPrice / 3)} sem juros
                    </p>
                  )}
                </div>
              )}
              {!isLoggedIn && opts.mostrar_preco !== false && (
                <button onClick={() => setShowLoginDialog(true)} className="text-sm font-semibold hover:underline" style={{ color: primary }}>
                  Faça login para ver o preço
                </button>
              )}

              {/* Description */}
              {product.description && (
                <div className="pt-4 border-t border-slate-100">
                  <h3 className="text-base font-semibold text-slate-900 mb-2">{isKit ? "Descrição do Kit" : "Descrição do Produto"}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                    {product.description}
                  </p>
                </div>
              )}

              {/* Kit Components */}
              {isKit && kitComponents.length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <h3 className="text-base font-semibold text-slate-900 mb-1">Produtos do Kit</h3>
                  <p className="text-xs text-slate-400 mb-4">{kitComponents.length} {kitComponents.length === 1 ? "produto" : "produtos"}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {kitComponents.map((comp: any) => (
                      <div key={comp.id} className="flex items-center gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/50">
                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0">
                          {comp.image_url ? (
                            <img src={comp.image_url} alt={comp.name} className="w-full h-full object-cover" />
                          ) : (
                            <ShoppingBag className="h-4 w-4 text-slate-300" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">{comp.name}</p>
                          {comp.sku && <p className="text-[10px] text-slate-400">SKU: {comp.sku}</p>}
                        </div>
                        <div className="text-xs font-bold px-2.5 py-1 rounded-full text-white shrink-0" style={{ backgroundColor: primary }}>
                          {comp.quantity}x
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Specs */}
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-base font-semibold text-slate-900 mb-3">{isKit ? "Informações do Kit" : "Informações do Produto"}</h3>
                <div className="divide-y divide-slate-100">
                  <div className="flex py-2.5">
                    <span className="text-sm text-slate-500 w-36 shrink-0">Nome</span>
                    <span className="text-sm text-slate-800 font-medium">{product.name}</span>
                  </div>
                  {product.sku && (
                    <div className="flex py-2.5">
                      <span className="text-sm text-slate-500 w-36 shrink-0">SKU / Código</span>
                      <span className="text-sm text-slate-800 font-medium">{product.sku}</span>
                    </div>
                  )}
                  {product.unit && (
                    <div className="flex py-2.5">
                      <span className="text-sm text-slate-500 w-36 shrink-0">Unidade</span>
                      <span className="text-sm text-slate-800 font-medium">{product.unit}</span>
                    </div>
                  )}
                  {product.stock_quantity != null && (
                    <div className="flex py-2.5">
                      <span className="text-sm text-slate-500 w-36 shrink-0">Disponibilidade</span>
                      <span className={`text-sm font-medium ${product.stock_quantity > 0 ? "text-emerald-600" : "text-red-500"}`}>
                        {product.stock_quantity > 0 ? "Em estoque" : "Indisponível"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Buy Card (ML sidebar style) */}
          <div className="lg:w-[320px] shrink-0">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 sticky top-20 space-y-4">
              {/* Stock status */}
              {product.stock_quantity != null && product.stock_quantity > 0 && (
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="text-sm font-semibold text-slate-800">Estoque disponível</span>
                </div>
              )}
              {product.stock_quantity != null && product.stock_quantity <= 0 && (
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-red-500" />
                  <span className="text-sm font-semibold text-red-600">Indisponível</span>
                </div>
              )}

              {/* Quantity info */}
              {product.stock_quantity != null && product.stock_quantity > 0 && (
                <p className="text-xs text-slate-400">
                  (+{product.stock_quantity} disponíve{product.stock_quantity === 1 ? "l" : "is"})
                </p>
              )}

              {/* CTA Buttons */}
              {isLoggedIn ? (
                <div className="space-y-2.5 pt-2">
                  <button
                    onClick={() => {
                      cart.addItem({
                        id: product.id,
                        type: isKit ? "kit" : "product",
                        name: product.name,
                        price: displayPrice,
                        image_url: product.image_url,
                        maxQuantity: product.stock_quantity,
                      });
                      toast.success(`${product.name} adicionado ao carrinho`);
                      navigate(`/loja/${slug}/carrinho`);
                    }}
                    className="flex items-center justify-center gap-2 w-full py-3.5 rounded-lg text-white font-bold text-sm transition-all hover:brightness-110"
                    style={{ backgroundColor: primary }}
                    disabled={product.stock_quantity != null && product.stock_quantity <= 0}
                  >
                    Comprar agora
                  </button>
                  <button
                    onClick={() => {
                      cart.addItem({
                        id: product.id,
                        type: isKit ? "kit" : "product",
                        name: product.name,
                        price: displayPrice,
                        image_url: product.image_url,
                        maxQuantity: product.stock_quantity,
                      });
                      toast.success(`${product.name} adicionado ao carrinho`);
                    }}
                    className="flex items-center justify-center gap-2 w-full py-3.5 rounded-lg font-semibold text-sm transition-all hover:bg-slate-50"
                    style={{ color: primary }}
                    disabled={product.stock_quantity != null && product.stock_quantity <= 0}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    Adicionar ao carrinho
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowLoginDialog(true)}
                  className="flex items-center justify-center gap-2 w-full py-3.5 rounded-lg text-white font-bold text-sm transition-all hover:brightness-110"
                  style={{ backgroundColor: primary }}
                >
                  <LogIn className="h-5 w-5" />
                  Entrar para Comprar
                </button>
              )}

              {/* Store info */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center gap-2.5">
                  {store.logo_url ? (
                    <img src={store.logo_url} alt="" className="h-5 w-5 rounded object-cover" />
                  ) : (
                    <div className="h-5 w-5 rounded flex items-center justify-center text-white text-[9px] font-bold" style={{ backgroundColor: primary }}>
                      {store.nome_loja.charAt(0)}
                    </div>
                  )}
                  <span className="text-xs text-slate-500">
                    Vendido por <span className="font-semibold" style={{ color: primary }}>{store.nome_loja}</span>
                  </span>
                </div>
                {whatsappBuyLink && (
                  <a
                    href={whatsappBuyLink}
                    target="_blank"
                    rel="noopener"
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Falar via WhatsApp
                  </a>
                )}
              </div>

              {/* Trust badges */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-start gap-2">
                  <Truck className="h-4 w-4 mt-0.5 shrink-0" style={{ color: primary }} />
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Entrega garantida</p>
                    <p className="text-[11px] text-slate-400">Receba no prazo combinado</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Shield className="h-4 w-4 mt-0.5 shrink-0" style={{ color: primary }} />
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Compra Garantida</p>
                    <p className="text-[11px] text-slate-400">Receba o produto que está esperando</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile fixed bottom CTA */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-3 z-50 safe-area-pb">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            {canSeePrice && (
              <p className="text-lg font-extrabold" style={{ color: primary }}>
                {formatPrice(displayPrice)}
              </p>
            )}
            {!isLoggedIn && opts.mostrar_preco !== false && (
              <button onClick={() => setShowLoginDialog(true)} className="text-[10px] font-medium" style={{ color: primary }}>Login para preço</button>
            )}
          </div>
          {isLoggedIn ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate(`/loja/${slug}/carrinho`)}
                className="relative flex items-center gap-1 px-3 py-3 rounded-xl font-bold text-sm border-2"
                style={{ borderColor: primary, color: primary }}
              >
                <ShoppingBag className="h-4 w-4" />
                {cart.totalItems > 0 && (
                  <span className="text-xs">{cart.totalItems}</span>
                )}
              </button>
              <button
                onClick={() => {
                  cart.addItem({
                    id: product.id,
                    type: isKit ? "kit" : "product",
                    name: product.name,
                    price: displayPrice,
                    image_url: product.image_url,
                    maxQuantity: product.stock_quantity,
                  });
                  toast.success("Adicionado ao carrinho!");
                }}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-white font-bold text-sm"
                style={{ backgroundColor: primary }}
                disabled={product.stock_quantity != null && product.stock_quantity <= 0}
              >
                <ShoppingCart className="h-4 w-4" />
                Adicionar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowLoginDialog(true)}
              className="flex items-center gap-2 px-6 py-3 rounded-xl text-white font-bold text-sm"
              style={{ backgroundColor: primary }}
            >
              <LogIn className="h-4 w-4" />
              Entrar
            </button>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer
        className="border-t py-6 text-center text-xs"
        style={{ backgroundColor: secondary, borderColor: `${primary}22`, color: "rgba(255,255,255,0.4)" }}
      >
        <p>{store.nome_loja} &copy; {new Date().getFullYear()}</p>
        {store.horario_funcionamento && (
          <p className="mt-1">{store.horario_funcionamento}</p>
        )}
      </footer>

      {/* Store Login Dialog */}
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

      {/* Store Order Dialog */}
      {store?.company_id && customerSession && (
        <StoreOrderDialog
          open={showOrderDialog}
          onOpenChange={setShowOrderDialog}
          companyId={store.company_id}
          customerSession={customerSession}
          productId={isKit ? undefined : product?.id}
          kitId={isKit ? product?.id : undefined}
          productName={product?.name || ""}
          unitPrice={displayPrice}
          primary={primary}
          maxQuantity={product?.stock_quantity}
        />
      )}
    </div>
  );
};

export default LojaProdutoDetalhe;
