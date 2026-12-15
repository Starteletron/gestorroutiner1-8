import { usePersistentFilter } from "@/hooks/usePersistentFilter";
import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import ProductCardCarousel from "@/components/loja/ProductCardCarousel";
import NubankCarouselSection from "@/components/loja/NubankCarouselSection";
import StoreLoginDialog, { StoreCustomerSession } from "@/components/loja/StoreLoginDialog";
import CustomerLevelBadge from "@/components/loja/CustomerLevelBadge";
import StoreOrderDialog from "@/components/loja/StoreOrderDialog";
import { useStoreCart } from "@/contexts/StoreCartContext";
import { extractTrustConfig, TrustLevelConfig } from "@/lib/trust-levels";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  Search,
  Phone,
  Clock,
  Instagram,
  Facebook,
  MessageCircle,
  Store,
  ShoppingBag,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Heart,
  Star,
  Truck,
  Shield,
  CreditCard,
  Menu,
  User,
  MapPin,
  Package,
  LogIn,
  Mail,
  LogOut,
  Users,
  CheckCircle2,
} from "lucide-react";
import StoreROICalculator from "@/components/loja/StoreROICalculator";
import InstagramFeedSection from "@/components/loja/InstagramFeedSection";
import LojaMeusPedidos from "@/pages/loja/LojaMeusPedidos";

interface ProductDisplayOptions {
  mostrar_preco: boolean;
  mostrar_preco_apenas_logado?: boolean;
  mostrar_descricao: boolean;
  mostrar_estoque: boolean;
  mostrar_sku: boolean;
  mostrar_parcelas: boolean;
  mostrar_botao_comprar: boolean;
  mostrar_badge_esgotado: boolean;
  mostrar_aba_kits: boolean;
}

const defaultDisplayOptions: ProductDisplayOptions = {
  mostrar_preco: true,
  mostrar_descricao: true,
  mostrar_estoque: true,
  mostrar_sku: false,
  mostrar_parcelas: true,
  mostrar_botao_comprar: true,
  mostrar_badge_esgotado: true,
  mostrar_aba_kits: true,
};

interface StoreConfig {
  id: string;
  company_id: string;
  slug: string;
  ativo: boolean;
  nome_loja: string;
  descricao: string;
  logo_url: string | null;
  banner_url: string | null;
  banner_images: string[] | null;
  cor_primaria: string;
  cor_secundaria: string;
  whatsapp: string | null;
  telefone: string | null;
  instagram: string | null;
  facebook: string | null;
  horario_funcionamento: string | null;
  categorias_visiveis: string[] | null;
  product_display_options: ProductDisplayOptions | null;
  sobre_nos: string | null;
  produtos_destaque_ids: string[] | null;
  produtos_visiveis_ids: string[] | null;
  kits_destaque_ids: string[] | null;
  kits_visiveis_ids: string[] | null;
}

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  price_bronze: number | null;
  price_prata: number | null;
  price_ouro: number | null;
  fixed_discount_percentage?: number | null;
  stock_quantity: number | null;
  sku: string | null;
  active: boolean | null;
  image_url: string | null;
  category_id: string | null;
  company_id?: string | null;
}

interface ProductCategory {
  id: string;
  name: string;
  color: string | null;
}

/* ===== Helper: detect if URL is a video ===== */
const isVideoUrl = (url: string) => /\.(mp4|webm|ogg|mov)(\?|$)/i.test(url) || url.includes("video");

/* ===== Banner Carousel Component ===== */
const BannerCarousel = ({ store, primary, secondary }: { store: StoreConfig; primary: string; secondary: string }) => {
  const bannerMedia: string[] = (store as any).banner_images?.length > 0
    ? (store as any).banner_images
    : store.banner_url
      ? [store.banner_url]
      : [];

  const [current, setCurrent] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const count = bannerMedia.length;

  const stopAutoPlay = useCallback(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  const startAutoPlay = useCallback(() => {
    stopAutoPlay();
    if (count <= 1) return;
    timerRef.current = setInterval(() => {
      setCurrent((prev) => (prev + 1) % count);
    }, 5000);
  }, [count, stopAutoPlay]);

  useEffect(() => {
    startAutoPlay();
    return stopAutoPlay;
  }, [startAutoPlay, stopAutoPlay]);

  const goTo = (index: number) => {
    setCurrent(index);
    startAutoPlay();
  };
  const goNext = () => goTo((current + 1) % count);
  const goPrev = () => goTo((current - 1 + count) % count);

  if (count === 0) {
    return (
      <div className="w-full py-12 sm:py-16 relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}>
        <div className="max-w-7xl mx-auto px-4 relative z-10">
          <h2 className="text-white text-2xl sm:text-4xl font-extrabold leading-tight mb-3">{store.nome_loja}</h2>
          {store.descricao && <p className="text-white/80 text-sm sm:text-base max-w-xl leading-relaxed">{store.descricao}</p>}
        </div>
        <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full opacity-10" style={{ backgroundColor: "white" }} />
        <div className="absolute -left-10 -bottom-10 w-40 h-40 rounded-full opacity-10" style={{ backgroundColor: "white" }} />
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden" style={{ backgroundColor: "#0a0a0a" }}>
      <div className="flex transition-transform duration-700 ease-in-out" style={{ transform: `translateX(-${current * 100}%)` }}>
        {bannerMedia.map((url, i) => (
          <div key={i} className="w-full shrink-0">
            {isVideoUrl(url) ? (
              <video
                src={url}
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-[300px] sm:h-[450px] lg:h-[600px] object-cover"
              />
            ) : (
              <img src={url} alt={`Banner ${i + 1}`} className="w-full h-[300px] sm:h-[450px] lg:h-[600px] object-contain" />
            )}
          </div>
        ))}
      </div>
      {count > 1 && (
        <>
          <button onClick={goPrev} className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-slate-700 rounded-full p-2 shadow-lg transition-all">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button onClick={goNext} className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-slate-700 rounded-full p-2 shadow-lg transition-all">
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
      {count > 1 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
          {bannerMedia.map((_, i) => (
            <button key={i} onClick={() => goTo(i)} className={`rounded-full transition-all ${i === current ? "w-3 h-3 bg-white shadow-md" : "w-2 h-2 bg-white/50 hover:bg-white/70"}`} />
          ))}
        </div>
      )}
    </div>
  );
};

/* ===== Hero Banner Carousel - fullscreen background with autoplay ===== */
const HeroBannerCarousel = ({ media }: { media: string[] }) => {
  const [current, setCurrent] = useState(0);
  const count = media.length;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (count <= 1) return;
    timerRef.current = setInterval(() => {
      setCurrent((prev) => (prev + 1) % count);
    }, 6000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [count]);

  return (
    <div className="absolute inset-0">
      {media.map((url, i) => {
        const isVideo = isVideoUrl(url);
        return (
          <div
            key={i}
            className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
            style={{ opacity: i === current ? 1 : 0 }}
          >
            {isVideo ? (
              <video
                src={url}
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <img src={url} alt="" className="w-full h-full object-cover" />
            )}
          </div>
        );
      })}
    </div>
  );
};

/* ===== Scroll Reveal Wrapper - DJI-style lighting effect ===== */
const ScrollRevealWrapper = ({ children, primary }: { children: React.ReactNode; primary: string }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const windowH = window.innerHeight;
      const totalScroll = containerRef.current.scrollHeight - windowH;
      const scrolled = -rect.top;
      const progress = Math.max(0, Math.min(1, scrolled / Math.max(totalScroll, 1)));
      setScrollProgress(progress);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const glowIntensity = Math.min(scrollProgress * 2.5, 1);

  return (
    <div ref={containerRef} className="relative" style={{ backgroundColor: "#050505" }}>
      {/* Ambient glow orbs that follow scroll */}
      <div className="pointer-events-none fixed inset-0 z-[1]" style={{ opacity: glowIntensity * 0.8 }}>
        {/* Top beam - wide elliptical glow */}
        <div
          className="absolute left-1/2 w-[1000px] h-[700px]"
          style={{
            background: `radial-gradient(ellipse at center, ${primary}30 0%, ${primary}15 25%, ${primary}05 50%, transparent 75%)`,
            filter: "blur(40px)",
            top: `${15 + scrollProgress * 30}%`,
            transform: "translateX(-50%)",
            transition: "top 0.8s ease-out",
          }}
        />
        {/* Left accent beam */}
        <div
          className="absolute -left-32 w-[600px] h-[600px] rounded-full"
          style={{
            background: `radial-gradient(circle, ${primary}20 0%, ${primary}08 40%, transparent 70%)`,
            filter: "blur(60px)",
            top: `${25 + scrollProgress * 40}%`,
            opacity: Math.max(0, (scrollProgress - 0.1) * 1.8),
            transition: "top 1s ease-out, opacity 0.6s ease-out",
          }}
        />
        {/* Right accent beam */}
        <div
          className="absolute -right-32 w-[600px] h-[600px] rounded-full"
          style={{
            background: `radial-gradient(circle, ${primary}18 0%, ${primary}06 40%, transparent 70%)`,
            filter: "blur(60px)",
            top: `${50 + scrollProgress * 30}%`,
            opacity: Math.max(0, (scrollProgress - 0.3) * 1.5),
            transition: "top 1s ease-out, opacity 0.6s ease-out",
          }}
        />
        {/* Bottom center subtle glow */}
        <div
          className="absolute left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full"
          style={{
            background: `radial-gradient(ellipse, ${primary}12 0%, transparent 70%)`,
            filter: "blur(80px)",
            bottom: "5%",
            opacity: Math.max(0, (scrollProgress - 0.5) * 2),
            transition: "opacity 0.8s ease-out",
          }}
        />
      </div>

      {/* Subtle noise texture */}
      <div
        className="pointer-events-none fixed inset-0 z-[2] mix-blend-soft-light opacity-[0.02]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* Content */}
      <div className="relative z-10">
        {children}
      </div>
    </div>
  );
};

const LojaPublica = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [search, setSearch] = usePersistentFilter("LojaPublica:search", "");
  const [activeCategory, setActiveCategory] = useState<string | null>(null); // Now stores category NAME
  const [activeTab, setActiveTab] = useState<"inicio" | "produtos" | "kits" | "sobre" | "contato" | "pedidos" | "ferramentas">("inicio");
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLoginDialog, setShowLoginDialog] = useState(false);
  const [productPage, setProductPage] = useState(1);
  const PRODUCTS_PER_PAGE = 40;
  const [showOrderDialog, setShowOrderDialog] = useState(false);
  const [orderProduct, setOrderProduct] = useState<{ id?: string; kitId?: string; name: string; price: number; stock?: number | null } | null>(null);
  const [customerSession, setCustomerSession] = useState<any | null>(() => {
    const saved = localStorage.getItem(`customer_session_${slug}`);
    return saved ? JSON.parse(saved) : null;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);

  const cart = useStoreCart();

  const normalizedSlug = useMemo(() => slug?.toLowerCase(), [slug]);

  const { data: store, isLoading: storeLoading, error: storeError } = useQuery({
    queryKey: ["public-store", normalizedSlug],
    queryFn: async () => {
      try {
        console.log("Fetching store for slug:", normalizedSlug);
        const { data, error } = await supabase
          .from("company_store_config")
          .select("*")
          .eq("slug", normalizedSlug!)
          .eq("ativo", true)
          .maybeSingle();
        
        if (error) {
          console.error("Supabase error fetching store:", error);
          throw error;
        }
        console.log("Store fetch result:", data);
        return data as unknown as StoreConfig | null;
      } catch (err) {
        console.error("Unexpected error fetching store:", err);
        throw err;
      }
    },
    enabled: !!slug,
    retry: 1,
  });

  const { data: trustConfig } = useQuery({
    queryKey: ["store-trust-config", store?.company_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("configuracoes")
        .eq("id", store!.company_id)
        .single();
      return extractTrustConfig(data?.configuracoes);
    },
    enabled: !!store?.company_id,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["public-store-products", store?.company_id, customerSession?.id],
    queryFn: async () => {
      // Get visible branch IDs from store config
      const filiaisVisiveis = (store as any)?.filiais_visiveis_ids || [];
      
      // If user is logged in, use their allowed units.
      const allowedUnits = customerSession?.unidades_visiveis || [];
      
      // Final IDs: 
      // 1. Always include the main company
      // 2. If user is logged in and has allowed units, use them.
      // 3. Otherwise, use the visible branches from config.
      const companyIds = [store!.company_id];
      if (allowedUnits.length > 0) {
        allowedUnits.forEach((id: string) => {
          if (!companyIds.includes(id)) companyIds.push(id);
        });
      } else if (filiaisVisiveis.length > 0) {
        filiaisVisiveis.forEach((id: string) => {
          if (!companyIds.includes(id)) companyIds.push(id);
        });
      }
      
      const finalCompanyIds = companyIds;

      // Fetch ALL products from all related companies
      let allProds: any[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data: batch, error } = await supabase
          .from("products")
          .select("id, name, description, price, price_bronze, price_prata, price_ouro, fixed_discount_percentage, stock_quantity, sku, active, image_url, category_id, company_id")
          .in("company_id", finalCompanyIds)
          .eq("active", true)
          .order("name")
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!batch || batch.length === 0) break;
        allProds = allProds.concat(batch);
        if (batch.length < pageSize) break;
        from += pageSize;
      }
      const prods = allProds;

      const warehouseIds = customerSession?.estoques_visiveis || null;
      
      const { data: serialCounts } = await supabase
        .rpc("get_filtered_product_serial_counts_multi", { 
          p_company_ids: finalCompanyIds
        });

      const serialCountMap = new Map<string, { available: number; in_kit: number }>();
      (serialCounts || []).forEach((row: any) => {
        serialCountMap.set(row.product_id, {
          available: Number(row.available_count) || 0,
          in_kit: Number(row.in_kit_count) || 0,
        });
      });

      // Merge: for products with serial numbers, use serial count as real stock
      const mergedProducts = (prods || []).map((p: any) => {
        const counts = serialCountMap.get(p.id);
        if (counts) {
          // Only use 'available' serials for individual product stock.
          // Serials that are 'em_kit' belong to mounted kits and shouldn't be sold separately.
          return { ...p, stock_quantity: counts.available };
        }
        // Se o usuário tem restrição de unidade e o produto não tem seriais nas unidades permitidas
        if (warehouseIds && warehouseIds.length > 0) {
          return { ...p, stock_quantity: 0 };
        }
        return p;
      }) as Product[];

      return mergedProducts;
    },
    enabled: !!store?.company_id,
  });
  // Fetch kits separately for the Kits tab
  const { data: kits = [] } = useQuery({
    queryKey: ["public-store-kits", store?.company_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc("get_public_kit_data", { p_company_id: store!.company_id });

      if (error) {
        console.error("Error fetching public kit data:", error);
        return [] as Product[];
      }

      return (data || []).map((k: any) => ({
        id: k.id,
        name: k.name,
        description: k.description,
        price: k.price || 0,
        price_bronze: k.price_bronze || null,
        price_prata: k.price_prata || null,
        price_ouro: k.price_ouro || null,
        stock_quantity: k.mounted_count || 0,
        sku: k.sku,
        image_url: k.image_url || null,
        fixed_discount_percentage: k.fixed_discount_percentage || null,
      })) as Product[];
    },
    enabled: !!store?.company_id,
  });

  // Fetch extra images for all products
  const { data: allExtraImages = [] } = useQuery({
    queryKey: ["public-store-extra-images", store?.company_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("product_images")
        .select("product_id, image_url")
        .eq("company_id", store!.company_id)
        .order("sort_order");
      return data || [];
    },
    enabled: !!store?.company_id,
  });

  // Fetch extra images for kits
  const { data: allKitExtraImages = [] } = useQuery({
    queryKey: ["public-store-kit-extra-images", store?.company_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("kit_images")
        .select("kit_id, image_url")
        .eq("company_id", store!.company_id)
        .order("sort_order");
      return data || [];
    },
    enabled: !!store?.company_id,
  });

  // Build maps: product/kit id -> all images array
  const productImagesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    products.forEach((p) => {
      const imgs: string[] = [];
      if (p.image_url) imgs.push(p.image_url);
      allExtraImages.filter((e) => e.product_id === p.id).forEach((e) => imgs.push(e.image_url));
      if (imgs.length > 0) map.set(p.id, imgs);
    });
    return map;
  }, [products, allExtraImages]);

  const kitImagesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    kits.forEach((k) => {
      const imgs: string[] = [];
      if (k.image_url) imgs.push(k.image_url);
      allKitExtraImages.filter((e) => e.kit_id === k.id).forEach((e) => imgs.push(e.image_url));
      if (imgs.length > 0) map.set(k.id, imgs);
    });
    return map;
  }, [kits, allKitExtraImages]);

  // Load session from localStorage when store is ready
  useEffect(() => {
    if (!store?.company_id) return;
    const saved = localStorage.getItem(`store_session_${store.company_id}`);
    if (saved) {
      try { setCustomerSession(JSON.parse(saved)); } catch {}
    }
  }, [store?.company_id]);

  const handleLogout = () => {
    if (store?.company_id) {
      localStorage.removeItem(`store_session_${store.company_id}`);
    }
    setCustomerSession(null);
  };

  const handleSwitchCustomer = (customerId: string) => {
    if (!customerSession?.is_salesperson || !customerSession.represented_customers) return;
    
    const target = customerSession.represented_customers.find(c => c.id === customerId);
    if (!target) return;

    const updatedSession = {
      ...customerSession,
      customer_id: target.id,
      nome: customerSession.nome, // Keep salesperson name or maybe target name?
      nivel_confianca: target.nivel_confianca,
      status_financeiro: target.status_financeiro,
      categorias_produto_visiveis: target.categorias_produto_visiveis,
    };

    setCustomerSession(updatedSession);
    if (store?.company_id) {
      localStorage.setItem(`store_session_${store.company_id}`, JSON.stringify(updatedSession));
    }
    toast.success(`Representando agora: ${target.nome}`);
  };

  // Fetch customer benefits for hidden discount logic
  const { data: customerBenefits = [] } = useQuery({
    queryKey: ["customer-benefits-store", customerSession?.customer_id, store?.company_id],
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

  // Get base price based on customer level
  const getBasePrice = useCallback((product: Product) => {
    let basePrice = product.price;
    const nivel = customerSession?.nivel_confianca;
    
    if (nivel === "ouro" && product.price_ouro != null && product.price_ouro > 0) basePrice = product.price_ouro;
    else if (nivel === "prata" && product.price_prata != null && product.price_prata > 0) basePrice = product.price_prata;
    else if (nivel === "bronze" && product.price_bronze != null && product.price_bronze > 0) basePrice = product.price_bronze;

    // Apply fixed discount if present
    if (product.fixed_discount_percentage && product.fixed_discount_percentage > 0) {
      basePrice = basePrice * (1 - product.fixed_discount_percentage / 100);
    }

    return basePrice;
  }, [customerSession]);

  // Apply hidden benefit discount (aplicar_no_preco) to displayed price
  // IMPORTANT: For hidden benefits, calculate discount from ORIGINAL product.price
  // to avoid double discount (tier price already discounted + benefit discount)
  const getProductPrice = useCallback((product: Product) => {
    const tierPrice = getBasePrice(product);
    if (customerBenefits.length === 0) return tierPrice;

    const normalizeId = (v: unknown) => String(v ?? "").trim().toLowerCase();
    const normalizeIdList = (arr: unknown) => {
      if (!Array.isArray(arr)) return [];
      return arr.map((x) => normalizeId(x)).filter(Boolean);
    };

    let bestHiddenFinalPrice = Infinity;
    let hasHiddenBenefit = false;

    for (const b of customerBenefits) {
      if (b.tipo !== "desconto" && b.tipo !== "cupom") continue;
      if (!b.aplicar_no_preco) continue; // Only apply hidden discounts here

      const scope = String(b.escopo ?? "todos").trim().toLowerCase();
      const benefitProductIds = normalizeIdList(b.produtos_ids);
      const cIds = normalizeIdList(b.categorias_ids);

      if (scope === "produtos" || scope === "produto") {
        if (!benefitProductIds.includes(normalizeId(product.id))) continue;
      } else if (scope === "categorias" || scope === "categoria") {
        if (!product.category_id || cIds.length === 0 || !cIds.includes(normalizeId(product.category_id))) continue;
      }
      // scope "todos" matches all

      // Calculate discount from ORIGINAL price (product.price), not tier price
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

    // If hidden benefit exists, use the best between tier price and benefit price
    // (whichever is lower, but never stack both)
    if (hasHiddenBenefit) {
      return Math.min(tierPrice, bestHiddenFinalPrice);
    }
    return tierPrice;
  }, [getBasePrice, customerBenefits]);

  const addToCart = useCallback((product: Product, type: "product" | "kit" = "product") => {
    if (!customerSession) {
      setShowLoginDialog(true);
      return;
    }
    cart.addItem({
      id: product.id,
      type,
      name: product.name,
      price: getProductPrice(product),
      image_url: product.image_url,
      maxQuantity: product.stock_quantity,
    });
    toast.success(`${product.name} adicionado ao carrinho`);
  }, [cart, customerSession, getProductPrice]);

  const visibleProducts = useMemo(() => {
    let filtered = [...products];
    const visIds = store?.produtos_visiveis_ids;

    // Filter by store visibility configuration
    if (visIds && visIds.length > 0) {
      filtered = filtered.filter((p) => visIds.includes(p.id) || p.company_id !== store?.company_id);
    }

    // Filter by customer specific access settings
    if (customerSession) {
      // 1. Categories
      const customerCats = customerSession.categorias_produto_visiveis;
      if (customerCats && customerCats.length > 0) {
        filtered = filtered.filter((p) => p.category_id && customerCats.includes(p.category_id));
      }

      // 2. Pre-sales / Post-sales logic
      const showPreSales = customerSession.produtos_pre_vendas ?? true;
      const showPostSales = customerSession.produtos_pos_vendas ?? true;

      filtered = filtered.filter((p) => {
        const isPostSale = p.name?.toLowerCase().includes("pós-venda") || p.description?.toLowerCase().includes("pós-venda");
        if (isPostSale && !showPostSales) return false;
        if (!isPostSale && !showPreSales) return false;
        return true;
      });
    }

    return filtered;
  }, [products, store, customerSession]);

  const visibleKits = useMemo(() => {
    const visIds = store?.kits_visiveis_ids;
    if (!visIds || visIds.length === 0) return kits;
    return kits.filter((k) => visIds.includes(k.id));
  }, [kits, store]);

  // Fetch product categories for the store (Main + Branches)
  const { data: productCategories = [] } = useQuery({
    queryKey: ["public-store-categories", store?.company_id, products.length],
    queryFn: async () => {
      // Use the same company set the products belong to so every product's
      // category_id is guaranteed to be resolvable.
      const productCompanyIds = Array.from(
        new Set((products || []).map((p: any) => p.company_id).filter(Boolean))
      );
      const companyIds = productCompanyIds.length > 0
        ? productCompanyIds
        : [store!.company_id];

      const { data, error } = await supabase
        .from("product_categories")
        .select("id, name, color")
        .in("company_id", companyIds)
        .order("name");
      if (error) throw error;
      return (data || []) as ProductCategory[];
    },
    enabled: !!store?.company_id,
  });

  // Use real product categories from DB
  const categories = useMemo(() => {
    // Only show categories that have at least one visible product OR categories explicitly allowed
    // For SKYLINK specifically, we want to ensure "Produtos pós-vendas" appears
    const usedCategoryIds = new Set(visibleProducts.map((p) => p.category_id).filter(Boolean));
    const filteredCats = productCategories.filter((c) => {
      // Show category if it has products OR if it's the specific one the user is looking for
      return usedCategoryIds.has(c.id) || c.name.toLowerCase().includes("pós-venda");
    });

    // Group by name to avoid duplicates across branches
    const grouped: ProductCategory[] = [];
    const seenNames = new Set<string>();
    
    filteredCats.forEach(cat => {
      const normalizedName = cat.name.trim();
      if (!seenNames.has(normalizedName)) {
        grouped.push({
          ...cat,
          name: normalizedName
        });
        seenNames.add(normalizedName);
      }
    });

    return grouped;
  }, [visibleProducts, productCategories]);

  const filtered = useMemo(() => {
    const normalizedSearch = search.toLowerCase();
    
    // Create a map for quick category name lookup
    const catNameMap = new Map<string, string>();
    productCategories.forEach(c => catNameMap.set(c.id, c.name.trim()));

    return [...visibleProducts]
      .filter((p) => {
        const matchesSearch = !search || p.name.toLowerCase().includes(normalizedSearch) || (p.sku && p.sku.toLowerCase().includes(normalizedSearch));
        
        const productCatName = p.category_id ? catNameMap.get(p.category_id) : null;
        const matchesCategory = !activeCategory || productCatName === activeCategory;
        
        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => {
        // In-stock products first, out-of-stock last
        const aInStock = (a.stock_quantity === null || a.stock_quantity > 0) ? 1 : 0;
        const bInStock = (b.stock_quantity === null || b.stock_quantity > 0) ? 1 : 0;
        if (bInStock !== aInStock) return bInStock - aInStock;
        // Then prioritize products with images
        const imagePriority = Number(Boolean(b.image_url)) - Number(Boolean(a.image_url));
        if (imagePriority !== 0) return imagePriority;
        return a.name.localeCompare(b.name, "pt-BR");
      });
  }, [visibleProducts, search, activeCategory, productCategories]);

  // Reset page when filters change
  useEffect(() => { setProductPage(1); }, [search, activeCategory]);

  const totalProductPages = Math.ceil(filtered.length / PRODUCTS_PER_PAGE);
  const paginatedProducts = useMemo(
    () => filtered.slice((productPage - 1) * PRODUCTS_PER_PAGE, productPage * PRODUCTS_PER_PAGE),
    [filtered, productPage, PRODUCTS_PER_PAGE]
  );

  const featuredProducts = useMemo(
    () => visibleProducts.filter((p) => p.image_url).slice(0, 10),
    [visibleProducts]
  );

  const formatPrice = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const scrollFeatured = (dir: "left" | "right") => {
    if (!scrollRef.current) return;
    const amount = 280;
    scrollRef.current.scrollBy({ left: dir === "left" ? -amount : amount, behavior: "smooth" });
  };

  if (storeLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin h-10 w-10 border-4 border-blue-500 border-t-transparent rounded-full" />
          <div className="text-slate-400 font-medium">Carregando loja...</div>
        </div>
      </div>
    );
  }

  if (storeError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-slate-500 gap-4 p-4 text-center">
        <Shield className="h-12 w-12 text-red-300" />
        <h1 className="text-xl font-semibold text-slate-800">Erro de conexão</h1>
        <p className="text-sm max-w-xs">Ocorreu um problema ao carregar os dados. Verifique sua conexão ou tente atualizar a página.</p>
        <button 
          onClick={() => window.location.reload()}
          className="px-6 py-2 bg-blue-500 text-white rounded-full font-medium hover:bg-blue-600 transition-colors"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-slate-500 gap-4 p-4 text-center">
        <Store className="h-12 w-12 text-slate-300" />
        <h1 className="text-xl font-semibold text-slate-800">Loja não encontrada</h1>
        <p className="text-sm max-w-xs">O endereço "<strong>{slug}</strong>" não corresponde a nenhuma loja ativa.</p>
        <button 
          onClick={() => navigate("/")}
          className="mt-2 text-sm font-medium text-blue-500 hover:underline"
        >
          Ir para a página inicial
        </button>
      </div>
    );
  }

  const primary = store.cor_primaria || "#0ea5e9";
  const secondary = store.cor_secundaria || "#0f172a";
  const opts: ProductDisplayOptions = { ...defaultDisplayOptions, ...(store.product_display_options || {}) };
  const isLoggedIn = !!customerSession;
  // Determine if price should be visible based on settings and login status
  const canSeePrice = opts.mostrar_preco && (!opts.mostrar_preco_apenas_logado || isLoggedIn);
  const canSeeInstallments = canSeePrice && opts.mostrar_parcelas;
  const whatsappLink = store.whatsapp
    ? `https://wa.me/${store.whatsapp.replace(/\D/g, "")}`
    : null;




  return (
    <div className={`loja-no-scrollbar min-h-screen overflow-x-hidden ${activeTab === "inicio" ? "bg-[#0a0a0a]" : "bg-[#f5f5f5]"}`}>
      <style>{`
        .loja-no-scrollbar::-webkit-scrollbar, .loja-no-scrollbar *::-webkit-scrollbar { display: none; }
        .loja-no-scrollbar, .loja-no-scrollbar * { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>


      {/* ===== MAIN HEADER - DJI/Apple Premium Dark ===== */}
      <header
        className="sticky top-0 z-50"
        style={{
          background: `linear-gradient(180deg, #111111 0%, #0d0d0d 100%)`,
          boxShadow: `0 1px 0 rgba(255,255,255,0.04), 0 4px 30px rgba(0,0,0,0.5)`,
          backdropFilter: 'blur(20px)',
        }}
      >
        {/* Row 1: Logo + Search + Icons */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center gap-4 sm:gap-6">
            {/* Mobile hamburger */}
            <button
              className="lg:hidden text-white/60 hover:text-white transition-colors duration-300 p-1.5"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} />
            </button>

            {/* Logo */}
            <div className="flex items-center gap-3 shrink-0 cursor-pointer" onClick={() => { setActiveTab("inicio"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
              {store.logo_url ? (
                <img src={store.logo_url} alt={store.nome_loja} className="h-8 sm:h-10 w-auto max-w-[130px] sm:max-w-[160px] object-contain brightness-110" />
              ) : (
                <span className="text-white font-light text-lg sm:text-xl tracking-[0.15em] uppercase">{store.nome_loja}</span>
              )}
            </div>

            {/* Search bar - premium glass style */}
            <div className="flex-1 max-w-xl hidden sm:block">
              <div className="relative group">
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setActiveCategory(null);
                    if (e.target.value && activeTab !== "produtos") setActiveTab("produtos");
                  }}
                  placeholder="O que você está procurando?"
                  className="w-full h-10 pl-11 pr-4 rounded-full border border-white/10 bg-white/5 text-white/90 placeholder:text-white/25 text-sm tracking-wide focus-visible:ring-1 focus-visible:border-white/20 transition-all duration-300"
                />
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30 group-focus-within:text-white/50 transition-colors" strokeWidth={1.5} />
              </div>
            </div>

            {/* Right icons - minimalist */}
            <div className="flex items-center gap-1 sm:gap-3 shrink-0 ml-auto sm:ml-0">
              {/* Account */}
              {customerSession ? (
                <div className="relative group">
                  <button className="flex items-center gap-2.5 text-white/60 hover:text-white transition-colors duration-300 px-2 py-1.5 rounded-lg">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-medium uppercase" style={{ background: customerSession.is_salesperson ? `linear-gradient(135deg, #f59e0b, #d97706)` : `linear-gradient(135deg, ${primary}90, ${primary}50)` }}>
                      {customerSession.nome?.charAt(0) || "U"}
                    </div>
                    <div className="hidden lg:flex flex-col items-start text-left">
                      <span className="text-[10px] text-white/30 leading-none tracking-wide">
                        {customerSession.is_salesperson ? "Vendedor" : `Olá, ${customerSession.nome?.split(' ')[0]}`}
                      </span>
                      <span className="text-[11px] font-medium leading-tight flex items-center gap-1 text-white/70">
                        {customerSession.is_salesperson ? "Modo Representante" : "Minha Conta"} <ChevronDown className="h-3 w-3 text-white/30" />
                      </span>
                    </div>
                  </button>
                  <div className="absolute right-0 top-full mt-2 w-64 bg-[#1a1a1a] rounded-xl border border-white/10 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 z-50" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
                    <div className="p-4 border-b border-white/5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-medium text-sm uppercase shrink-0" style={{ background: `linear-gradient(135deg, ${primary}, ${primary}80)` }}>
                          {customerSession.nome?.charAt(0) || "U"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{customerSession.nome}</p>
                          <CustomerLevelBadge nivel={customerSession.nivel_confianca} config={trustConfig} />
                        </div>
                      </div>
                    </div>
                    <div className="p-1.5">
                      {customerSession.is_salesperson && customerSession.represented_customers && customerSession.represented_customers.length > 0 && (
                        <div className="mb-2 p-1.5 bg-white/5 rounded-lg border border-white/5">
                          <p className="text-[9px] uppercase tracking-wider text-white/30 mb-1.5 px-1.5">Representar Cliente</p>
                          <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar pr-1">
                            {customerSession.represented_customers.map((c) => (
                              <button
                                key={c.id}
                                onClick={() => handleSwitchCustomer(c.id)}
                                className={cn(
                                  "w-full flex items-center justify-between px-2 py-1.5 text-[11px] rounded-md transition-all",
                                  customerSession.customer_id === c.id 
                                    ? "bg-white/10 text-white font-medium shadow-inner" 
                                    : "text-white/50 hover:text-white/80 hover:bg-white/5"
                                )}
                              >
                                <span className="truncate max-w-[140px]">{c.nome}</span>
                                {customerSession.customer_id === c.id && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <button onClick={() => { setActiveTab("pedidos"); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-all duration-200">
                        <Package className="h-4 w-4 text-white/30" strokeWidth={1.5} />
                        {customerSession.is_salesperson ? "Pedidos do Cliente" : "Meus Pedidos"}
                      </button>
                      <button onClick={() => navigate(`/loja/${slug}/carrinho`)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-all duration-200">
                        <Heart className="h-4 w-4 text-white/30" strokeWidth={1.5} />
                        Meus Favoritos
                      </button>
                    </div>
                    <div className="p-1.5 border-t border-white/5">
                      <button onClick={handleLogout} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm text-red-400/80 hover:text-red-400 hover:bg-red-500/5 rounded-lg transition-all duration-200">
                        <LogOut className="h-4 w-4" strokeWidth={1.5} />
                        Sair
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowLoginDialog(true)}
                  className="flex items-center gap-2 text-white/50 hover:text-white text-xs transition-colors duration-300 px-2 py-1.5 rounded-lg"
                >
                  <User className="h-[18px] w-[18px]" strokeWidth={1.5} />
                  <div className="hidden lg:flex flex-col items-start text-left">
                    <span className="text-[10px] text-white/25 leading-none tracking-wide">Faça login</span>
                    <span className="text-[11px] font-medium leading-tight text-white/60">Entrar</span>
                  </div>
                </button>
              )}

              <div className="hidden sm:block w-px h-6 bg-white/[0.06]" />

              {/* Favorites */}
              <div className="relative group/fav">
                <button
                  onClick={() => navigate(`/loja/${slug}/carrinho`)}
                  className="relative text-white/40 hover:text-white transition-colors duration-300 p-2"
                  title="Favoritos"
                >
                  <Heart className="h-[18px] w-[18px]" strokeWidth={1.5} />
                </button>
                {(() => {
                  let favIds: string[] = [];
                  try {
                    const saved = localStorage.getItem(`store_favorites_${store.company_id}`);
                    if (saved) favIds = JSON.parse(saved);
                  } catch {}
                  const favProducts = products.filter(p => favIds.includes(p.id)).slice(0, 3);
                  if (favProducts.length === 0) return null;
                  return (
                    <div className="absolute right-0 top-full mt-2 w-72 bg-[#1a1a1a] rounded-xl border border-white/10 opacity-0 invisible group-hover/fav:opacity-100 group-hover/fav:visible transition-all duration-300 z-50" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
                      <div className="p-3 border-b border-white/5">
                        <p className="text-sm font-medium text-white/80 tracking-wide">Favoritos</p>
                      </div>
                      <div className="p-2 space-y-1 max-h-60 overflow-y-auto">
                        {favProducts.map(fp => (
                          <div key={fp.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 cursor-pointer transition-colors duration-200" onClick={() => navigate(`/loja/${slug}/${fp.id}`)}>
                            <div className="w-12 h-12 rounded-lg bg-white/5 overflow-hidden shrink-0 flex items-center justify-center">
                              {fp.image_url ? <img src={fp.image_url} alt={fp.name} className="w-full h-full object-contain" /> : <ShoppingBag className="h-4 w-4 text-white/20" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-white/80 font-medium truncate">{fp.name}</p>
                              {canSeePrice && <p className="text-sm font-semibold text-white">{formatPrice(getProductPrice(fp))}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Cart */}
              <button
                onClick={() => navigate(`/loja/${slug}/carrinho`)}
                className="relative text-white/40 hover:text-white transition-colors duration-300 p-2"
                title="Carrinho"
              >
                <ShoppingCart className="h-[18px] w-[18px]" strokeWidth={1.5} />
                {cart.totalItems > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 text-[9px] font-bold text-white w-[18px] h-[18px] rounded-full flex items-center justify-center"
                    style={{ backgroundColor: primary, boxShadow: `0 0 10px ${primary}60` }}
                  >
                    {cart.totalItems}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile search bar */}
          <div className="sm:hidden mt-3">
            <div className="relative">
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setActiveCategory(null);
                  if (e.target.value && activeTab !== "produtos") setActiveTab("produtos");
                }}
                placeholder="Buscar produtos..."
                className="w-full h-10 pl-10 pr-4 rounded-full border border-white/10 bg-white/5 text-white/90 placeholder:text-white/25 text-sm"
              />
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-white/25" strokeWidth={1.5} />
            </div>
          </div>
        </div>

        {/* Row 2: Navigation - subtle elegant bar */}
        <div className="hidden sm:block border-t border-white/[0.04]" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.02) 0%, transparent 100%)' }}>
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex items-center gap-0 overflow-x-auto overflow-y-visible scrollbar-hide" style={{ overflow: 'visible' }}>
              {[
                { key: "inicio" as const, label: "Início" },
                { key: "produtos" as const, label: "Produtos" },
                ...(opts.mostrar_aba_kits ? [{ key: "kits" as const, label: "Kits" }] : []),
                { key: "pedidos" as const, label: "Meus Pedidos" },
                { key: "sobre" as const, label: "Sobre Nós" },
                { key: "contato" as const, label: "Contato" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`shrink-0 px-5 py-3.5 text-[11px] font-medium tracking-[0.08em] uppercase transition-all duration-300 border-b-[2px] ${
                    activeTab === tab.key
                      ? "border-current"
                      : "text-white/35 border-transparent hover:text-white/70"
                  }`}
                  style={activeTab === tab.key ? { color: primary, borderColor: primary } : undefined}
                >
                  {tab.label}
                </button>
              ))}

              {categories.length > 0 && (
                <div className="relative ml-auto">
                  <button
                    onClick={() => setCatMenuOpen(!catMenuOpen)}
                    className="shrink-0 px-5 py-3.5 text-[11px] font-medium tracking-[0.08em] uppercase text-white/35 hover:text-white/70 transition-all duration-300 flex items-center gap-1.5"
                  >
                    Categorias <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${catMenuOpen ? 'rotate-180' : ''}`} strokeWidth={1.5} />
                  </button>
                  {catMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setCatMenuOpen(false)} />
                      <div className="absolute right-0 top-full w-56 bg-[#1a1a1a] rounded-xl border border-white/10 z-50 animate-fade-in" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
                        <div className="p-1.5">
                          <button
                            onClick={() => { setActiveCategory(null); setActiveTab("produtos"); setCatMenuOpen(false); }}
                            className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-all duration-200 flex items-center gap-2.5 ${!activeCategory ? 'text-white bg-white/10' : 'text-white/60 hover:text-white hover:bg-white/5'}`}
                          >
                            Todas
                          </button>
                          {categories.map((cat) => (
                            <button
                              key={cat.id}
                              onClick={() => { setActiveCategory(cat.name); setActiveTab("produtos"); setCatMenuOpen(false); }}
                              className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-all duration-200 flex items-center gap-2.5 ${activeCategory === cat.name ? 'text-white bg-white/10' : 'text-white/60 hover:text-white hover:bg-white/5'}`}
                            >
                              {cat.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color, boxShadow: `0 0 6px ${cat.color}60` }} />}
                              {cat.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile menu overlay - dark */}
        {mobileMenuOpen && (
          <div className="lg:hidden absolute top-full left-0 right-0 bg-[#111111] border-t border-white/5 z-50 animate-fade-in" style={{ boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
            <div className="p-4 space-y-1">
              {[
                { key: "inicio" as const, label: "Início", icon: Store },
                { key: "produtos" as const, label: "Produtos", icon: ShoppingBag },
                ...(opts.mostrar_aba_kits ? [{ key: "kits" as const, label: "Kits", icon: Package }] : []),
                { key: "pedidos" as const, label: "Meus Pedidos", icon: Package },
                { key: "sobre" as const, label: "Sobre Nós", icon: Store },
                { key: "contato" as const, label: "Contato", icon: Phone },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium tracking-wide transition-all duration-200 ${
                    activeTab === tab.key
                      ? "text-white bg-white/5"
                      : "text-white/40 hover:text-white/70 hover:bg-white/[0.03]"
                  }`}
                  style={activeTab === tab.key ? { color: primary } : undefined}
                >
                  <tab.icon className="h-4 w-4" strokeWidth={1.5} />
                  {tab.label}
                </button>
              ))}

              {categories.length > 0 && (
                <div className="pt-3 border-t border-white/5 mt-3">
                  <p className="px-4 py-2 text-[10px] font-medium text-white/20 uppercase tracking-[0.15em]">Categorias</p>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        setActiveCategory(cat.name);
                        setActiveTab("produtos");
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-white/40 hover:text-white/70 hover:bg-white/[0.03] rounded-lg transition-all duration-200"
                    >
                      {cat.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color, boxShadow: `0 0 6px ${cat.color}60` }} />}
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ===== INÍCIO TAB ===== */}
      {activeTab === "inicio" && (
        <ScrollRevealWrapper primary={primary}>
          {/* Nubank-style Hero */}
          <div className="relative min-h-[70vh] sm:min-h-[75vh] flex items-center overflow-hidden">
            {/* Background - Banner Carousel with autoplay */}
            {(() => {
              const bannerMedia: string[] = (store as any).banner_images?.length > 0
                ? (store as any).banner_images
                : store.banner_url ? [store.banner_url] : [];
              if (bannerMedia.length > 0) {
                return <HeroBannerCarousel media={bannerMedia} />;
              }
              return <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }} />;
            })()}
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-black/10 z-[1]" />
            {/* Bottom fade on banner */}
            <div className="absolute bottom-0 left-0 right-0 h-40 z-[2] pointer-events-none" style={{ background: 'linear-gradient(to bottom, transparent, #050505)' }} />

            <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center">
              {/* Left side – headline */}
              <div className="space-y-5">
                {store.logo_url && (
                  <img src={store.logo_url} alt={store.nome_loja} className="h-12 sm:h-16 object-contain drop-shadow-lg" />
                )}
                <h1 className="text-white text-3xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.1] drop-shadow-lg">
                  {store.nome_loja}
                </h1>
                {store.descricao && (
                  <p className="text-white/85 text-base sm:text-lg max-w-lg leading-relaxed drop-shadow-sm">
                    {store.descricao}
                  </p>
                )}
                <div className="flex flex-wrap gap-4 pt-2">
                  <button
                    onClick={() => setActiveTab("produtos")}
                    className="px-6 py-3 rounded-full text-sm font-bold text-white shadow-lg transition-transform hover:scale-105"
                    style={{ backgroundColor: primary }}
                  >
                    Ver Produtos
                  </button>
                  {whatsappLink && (
                    <a
                      href={whatsappLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-3 rounded-full text-sm font-bold bg-white/20 backdrop-blur-md text-white border border-white/30 hover:bg-white/30 transition-all flex items-center gap-2"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Fale Conosco
                    </a>
                  )}
                </div>
              </div>

              {/* Right side – info card (dark glass) */}
              <div className="bg-white/10 backdrop-blur-xl rounded-2xl shadow-2xl p-6 sm:p-8 space-y-5 max-w-md lg:ml-auto border border-white/10">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  {store.sobre_nos ? "Sobre nós" : "Bem-vindo"}
                </h2>
                <p className="text-sm text-white/70 leading-relaxed line-clamp-4">
                  {store.sobre_nos || store.descricao || `Conheça os produtos da ${store.nome_loja} e faça seu pedido online.`}
                </p>
                {!isLoggedIn ? (
                  <button
                    onClick={() => setShowLoginDialog(true)}
                    className="w-full py-3 rounded-xl text-sm font-bold text-white transition-transform hover:scale-[1.02] shadow-md"
                    style={{ backgroundColor: primary }}
                  >
                    Entrar na minha conta
                  </button>
                ) : (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold" style={{ backgroundColor: primary }}>
                      {customerSession?.nome?.charAt(0)?.toUpperCase() || "C"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{customerSession?.nome}</p>
                      <p className="text-[10px] text-white/40">Cliente conectado</p>
                    </div>
                  </div>
                )}
                {store.horario_funcionamento && (
                  <div className="flex items-center gap-2 text-xs text-white/50">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{store.horario_funcionamento}</span>
                  </div>
                )}
              </div>
            </div>
          </div>


          {/* Gradient transition overlay */}
          <div className="relative h-32 -mb-16 z-10 pointer-events-none" style={{ background: `linear-gradient(to bottom, transparent 0%, #050505 100%)` }} />

          {/* Featured Products - Nubank-style Carousel */}
          {(() => {
            const destaqueIds = store.produtos_destaque_ids || [];
            const destaqueProducts = destaqueIds.length > 0
              ? destaqueIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as typeof products
              : featuredProducts;
            if (destaqueProducts.length === 0) return null;

            return (
              <NubankCarouselSection
                title="Principais Produtos"
                subtitle="Conheça nossos destaques selecionados especialmente para você"
                items={destaqueProducts}
                primary={primary}
                canSeePrice={canSeePrice}
                isLoggedIn={isLoggedIn}
                mostrarPreco={opts.mostrar_preco}
                formatPrice={formatPrice}
                getProductPrice={getProductPrice}
                onItemClick={(item) => navigate(`/loja/${slug}/produto/${item.id}`)}
                getItemImage={(item) => (productImagesMap.get(item.id) || [])[0] || null}
                ctaLabel="Ver todos os produtos"
                onCtaClick={() => setActiveTab("produtos")}
                bgClass="bg-transparent"
              />
            );
          })()}

          {/* Gradient fade between products and video */}
          <div className="h-24 pointer-events-none" style={{ background: 'linear-gradient(to bottom, transparent, #050505)' }} />

          {/* Video Destaque Section */}
          {(store as any).video_destaque_url && (
            <div>
              <div className="text-center py-10 sm:py-14 px-4">
                <h2 className="text-2xl sm:text-3xl lg:text-5xl font-extrabold text-white tracking-tight">Conheça Nossa Marca</h2>
                <p className="text-white/50 text-sm sm:text-base mt-3 max-w-lg mx-auto">Assista e descubra o que nos torna especiais</p>
              </div>
              <div className="relative w-full overflow-hidden aspect-video">
                <video
                  src={(store as any).video_destaque_url}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                  style={{ pointerEvents: 'none' }}
                />
                {/* Bottom fade on video */}
                <div className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none" style={{ background: 'linear-gradient(to bottom, transparent, #050505)' }} />
              </div>
            </div>
          )}

          {/* Gradient fade into kits */}
          {!(store as any).video_destaque_url && (
            <div className="h-24 pointer-events-none" style={{ background: 'linear-gradient(to bottom, transparent, #050505)' }} />
          )}

          {/* Featured Kits - Nubank-style Carousel */}
          {opts.mostrar_aba_kits && (() => {
            const destaqueKitIds = store.kits_destaque_ids || [];
            if (destaqueKitIds.length === 0) return null;
            const destaqueKits = destaqueKitIds.map((id) => kits.find((k) => k.id === id)).filter(Boolean) as typeof kits;
            if (destaqueKits.length === 0) return null;
            return (
              <NubankCarouselSection
                title="Principais Kits"
                subtitle="Kits montados com os melhores produtos"
                items={destaqueKits}
                primary={primary}
                canSeePrice={canSeePrice}
                isLoggedIn={isLoggedIn}
                mostrarPreco={opts.mostrar_preco}
                formatPrice={formatPrice}
                getProductPrice={getProductPrice}
                onItemClick={(item) => navigate(`/loja/${slug}/kit/${item.id}`)}
                getItemImage={(item) => (kitImagesMap.get(item.id) || [])[0] || null}
                ctaLabel="Ver todos os kits"
                onCtaClick={() => setActiveTab("kits")}
                badge="Kit"
                bgClass="bg-transparent"
              />
            );
          })()}
        </ScrollRevealWrapper>
      )}

      {/* ===== PRODUCTS TAB ===== */}
      {activeTab === "produtos" && (
      <>

      {/* Categories are in the header dropdown menu */}

      {/* ===== FEATURED PRODUCTS CAROUSEL ===== */}
      {featuredProducts.length > 0 && !search && !activeCategory && (
        <div className="max-w-7xl mx-auto px-4 pt-8 pb-2">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-1 h-6 rounded-full" style={{ backgroundColor: primary }} />
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800">Destaques</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => scrollFeatured("left")}
                className="p-2 rounded-full bg-white border border-slate-200 hover:bg-slate-50 hover:shadow-sm transition-all"
              >
                <ChevronLeft className="h-4 w-4 text-slate-600" />
              </button>
              <button
                onClick={() => scrollFeatured("right")}
                className="p-2 rounded-full bg-white border border-slate-200 hover:bg-slate-50 hover:shadow-sm transition-all"
              >
                <ChevronRight className="h-4 w-4 text-slate-600" />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="flex gap-4 overflow-x-auto scrollbar-hide pb-3 -mx-1 px-1"
          >
            {featuredProducts.map((product) => (
              <div
                key={product.id}
                className="shrink-0 w-[220px] sm:w-[240px] bg-white rounded-2xl border border-slate-100 overflow-hidden hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer group"
                onClick={() => navigate(`/loja/${slug}/produto/${product.id}`)}
              >
                <div className="aspect-[4/3] bg-gradient-to-b from-slate-50 to-white relative overflow-hidden p-4">
                  <ProductCardCarousel images={productImagesMap.get(product.id) || []} alt={product.name} />
                  {product.fixed_discount_percentage && product.fixed_discount_percentage > 0 && (
                    <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm z-10">
                      -{product.fixed_discount_percentage}%
                    </div>
                  )}
                </div>
                <div className="p-4 border-t border-slate-50">
                  <h3 className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug min-h-[40px]">
                    {product.name}
                  </h3>
                  {opts.mostrar_sku && product.sku && (
                    <p className="text-[10px] text-slate-400 mt-1">SKU: {product.sku}</p>
                  )}
                  {canSeePrice && (
                    <p className="text-xl font-extrabold mt-2" style={{ color: primary }}>
                      {formatPrice(getProductPrice(product))}
                    </p>
                  )}
                  {!isLoggedIn && opts.mostrar_preco && (
                    <button onClick={() => setShowLoginDialog(true)} className="text-[11px] mt-2 font-medium hover:underline" style={{ color: primary }}>Faça login para ver o preço</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== ALL PRODUCTS GRID ===== */}
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-1 h-6 rounded-full" style={{ backgroundColor: primary }} />
            <h2 className="text-xl sm:text-2xl font-bold text-slate-800">
              {search ? `Resultados para "${search}"` : activeCategory ? activeCategory : "Todos os Produtos"}
            </h2>
          </div>
          <span className="text-sm text-slate-400 font-medium">
            {filtered.length} produto{filtered.length !== 1 ? "s" : ""}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-24 bg-white rounded-2xl border border-slate-100">
            <ShoppingBag className="h-16 w-16 mx-auto mb-4 text-slate-200" />
            <p className="text-base text-slate-400 font-medium">Nenhum produto encontrado.</p>
            {(search || activeCategory) && (
              <button
                onClick={() => { setSearch(""); setActiveCategory(null); }}
                className="mt-4 text-sm font-semibold hover:underline"
                style={{ color: primary }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {paginatedProducts.map((product) => (
              <div
                key={product.id}
                className="bg-white rounded-2xl border border-slate-100 overflow-hidden hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group cursor-pointer flex flex-col"
                onClick={() => navigate(`/loja/${slug}/produto/${product.id}`)}
              >
                <div className="aspect-[4/3] bg-gradient-to-b from-slate-50 to-white relative overflow-hidden p-3 sm:p-4">
                  <ProductCardCarousel images={productImagesMap.get(product.id) || []} alt={product.name} />
                  {product.fixed_discount_percentage && product.fixed_discount_percentage > 0 && (
                    <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm z-10">
                      -{product.fixed_discount_percentage}%
                    </div>
                  )}
                  {opts.mostrar_badge_esgotado && product.stock_quantity !== null && product.stock_quantity <= 0 && (
                    <div className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">
                      Esgotado
                    </div>
                  )}
                </div>
                <div className="p-4 flex flex-col flex-1 border-t border-slate-50">
                  <h3 className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug mb-auto min-h-[40px]">
                    {product.name}
                  </h3>
                  {opts.mostrar_sku && product.sku && (
                    <p className="text-[10px] text-slate-400 mt-1.5 font-medium tracking-wide">SKU: {product.sku}</p>
                  )}
                  <div className="mt-3 space-y-1">
                    {canSeePrice && (
                      <p className="text-xl font-extrabold leading-none" style={{ color: primary }}>
                        {formatPrice(getProductPrice(product))}
                      </p>
                    )}
                    {!isLoggedIn && opts.mostrar_preco && (
                      <button onClick={() => setShowLoginDialog(true)} className="text-[11px] font-medium hover:underline" style={{ color: primary }}>Faça login para ver o preço</button>
                    )}
                  </div>
                  {opts.mostrar_botao_comprar && (
                  <div className="mt-4">
                    {(product.stock_quantity === null || product.stock_quantity > 0) ? (
                      isLoggedIn ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); addToCart(product, "product"); }}
                          className="w-full flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl text-white transition-all hover:brightness-110 hover:shadow-md"
                          style={{ backgroundColor: primary }}
                        >
                          <ShoppingCart className="h-4 w-4" />
                          Adicionar ao Carrinho
                        </button>
                      ) : (
                        <button
                          onClick={(e) => { e.stopPropagation(); setShowLoginDialog(true); }}
                          className="w-full flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl text-white transition-all hover:brightness-110 hover:shadow-md"
                          style={{ backgroundColor: primary }}
                        >
                          <LogIn className="h-4 w-4" />
                          Entrar
                        </button>
                      )
                    ) : product.stock_quantity !== null && product.stock_quantity <= 0 ? (
                      <span className="block text-center text-xs font-semibold px-4 py-2.5 rounded-xl bg-slate-100 text-slate-400">
                        Indisponível
                      </span>
                    ) : null}
                  </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Controls */}
          {totalProductPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8 pb-4">
              <button
                disabled={productPage <= 1}
                onClick={() => { setProductPage((p) => p - 1); window.scrollTo({ top: 300, behavior: "smooth" }); }}
                className="px-4 py-2 text-sm font-semibold rounded-full border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                style={{ color: primary }}
              >
                ← Anterior
              </button>

              {(() => {
                const pages: (number | "...")[] = [];
                const maxVisible = 5;
                if (totalProductPages <= maxVisible + 2) {
                  for (let i = 1; i <= totalProductPages; i++) pages.push(i);
                } else {
                  pages.push(1);
                  const start = Math.max(2, productPage - 1);
                  const end = Math.min(totalProductPages - 1, productPage + 1);
                  if (start > 2) pages.push("...");
                  for (let i = start; i <= end; i++) pages.push(i);
                  if (end < totalProductPages - 1) pages.push("...");
                  pages.push(totalProductPages);
                }
                return pages.map((pg, idx) =>
                  pg === "..." ? (
                    <span key={`e${idx}`} className="px-2 text-slate-400">…</span>
                  ) : (
                    <button
                      key={pg}
                      onClick={() => { setProductPage(pg as number); window.scrollTo({ top: 300, behavior: "smooth" }); }}
                      className={`w-9 h-9 rounded-full text-sm font-bold transition-all ${
                        pg === productPage
                          ? "text-white shadow-md"
                          : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                      style={pg === productPage ? { backgroundColor: primary } : {}}
                    >
                      {pg}
                    </button>
                  )
                );
              })()}

              <button
                disabled={productPage >= totalProductPages}
                onClick={() => { setProductPage((p) => p + 1); window.scrollTo({ top: 300, behavior: "smooth" }); }}
                className="px-4 py-2 text-sm font-semibold rounded-full border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                style={{ color: primary }}
              >
                Próxima →
              </button>
            </div>
          )}
          </>
        )}
      </div>

      </>
      )}

      {/* ===== KITS TAB ===== */}
      {activeTab === "kits" && (
        <div className="max-w-7xl mx-auto px-4 py-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-1 h-6 rounded-full" style={{ backgroundColor: primary }} />
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800">Kits Disponíveis</h2>
            </div>
            <span className="text-sm text-slate-400 font-medium">
              {visibleKits.length} kit{visibleKits.length !== 1 ? "s" : ""}
            </span>
          </div>

          {visibleKits.length === 0 ? (
            <div className="text-center py-24 bg-white rounded-2xl border border-slate-100">
              <Package className="h-16 w-16 mx-auto mb-4 text-slate-200" />
              <p className="text-base text-slate-400 font-medium">Nenhum kit disponível no momento.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
              {visibleKits.map((kit) => (
                <div
                  key={kit.id}
                  className="bg-white rounded-2xl border border-slate-100 overflow-hidden hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group cursor-pointer flex flex-col"
                  onClick={() => navigate(`/loja/${slug}/kit/${kit.id}`)}
                >
                  {/* Image */}
                  <div className="aspect-[4/3] bg-gradient-to-b from-slate-50 to-white relative overflow-hidden p-3 sm:p-4">
                    <ProductCardCarousel images={kitImagesMap.get(kit.id) || []} alt={kit.name} />
                    {/* Kit badge */}
                    <div className="absolute top-2 right-2 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm" style={{ backgroundColor: primary }}>
                      Kit
                    </div>
                    {kit.fixed_discount_percentage && kit.fixed_discount_percentage > 0 && (
                      <div className="absolute top-8 right-2 bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm z-10">
                        -{kit.fixed_discount_percentage}%
                      </div>
                    )}
                    {opts.mostrar_badge_esgotado && kit.stock_quantity !== null && kit.stock_quantity <= 0 && (
                      <div className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">
                        Esgotado
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="p-4 flex flex-col flex-1 border-t border-slate-50">
                    <h3 className="text-sm font-semibold text-slate-800 line-clamp-2 leading-snug mb-auto min-h-[40px]">
                      {kit.name}
                    </h3>

                    {kit.description && opts.mostrar_descricao && (
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{kit.description}</p>
                    )}
                    {opts.mostrar_estoque && kit.stock_quantity !== null && kit.stock_quantity > 0 && (
                      <p className="text-[10px] text-emerald-600 font-medium mt-1.5">
                        {kit.stock_quantity} disponíve{kit.stock_quantity === 1 ? "l" : "is"}
                      </p>
                    )}

                    <div className="mt-3 space-y-1">
                      {canSeePrice && getProductPrice(kit) > 0 && (
                        <p className="text-xl font-extrabold leading-none" style={{ color: primary }}>
                          {formatPrice(getProductPrice(kit))}
                        </p>
                      )}
                      {!isLoggedIn && opts.mostrar_preco && (
                        <button onClick={() => setShowLoginDialog(true)} className="text-[11px] font-medium hover:underline" style={{ color: primary }}>Faça login para ver o preço</button>
                      )}
                    </div>

                    {/* CTA */}
                    {opts.mostrar_botao_comprar && (
                      <div className="mt-4">
                        {kit.stock_quantity !== null && kit.stock_quantity > 0 ? (
                          isLoggedIn ? (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(kit, "kit");
                              }}
                              className="w-full flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl text-white transition-all hover:brightness-110 hover:shadow-md"
                              style={{ backgroundColor: primary }}
                            >
                              <ShoppingCart className="h-4 w-4" />
                              Adicionar ao Carrinho
                            </button>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowLoginDialog(true);
                              }}
                              className="w-full flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl text-white transition-all hover:brightness-110 hover:shadow-md"
                              style={{ backgroundColor: primary }}
                            >
                              <LogIn className="h-4 w-4" />
                              Entrar
                            </button>
                          )
                        ) : kit.stock_quantity !== null && kit.stock_quantity <= 0 ? (
                          <span className="block text-center text-xs font-semibold px-4 py-2.5 rounded-xl bg-slate-100 text-slate-400">
                            Indisponível
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Instagram Feed (visible on produtos tab) ===== */}
      {activeTab === "produtos" && store?.company_id && (
        <InstagramFeedSection
          companyId={store.company_id}
          primary={primary}
          instagramHandle={store.instagram}
        />
      )}

      {/* ===== FERRAMENTAS TAB ===== */}
      {activeTab === "ferramentas" && (
        <StoreROICalculator primary={primary} secondary={secondary} storeName={store.nome_loja} />
      )}

      {/* ===== MEUS PEDIDOS TAB (embedded) ===== */}
      {activeTab === "pedidos" && (
        <LojaMeusPedidos embedded />
      )}

      {/* ===== SOBRE NÓS TAB ===== */}
      {activeTab === "sobre" && (
        <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
          {/* About text */}
          {(store.sobre_nos || store.descricao) && (
            <div className="bg-white rounded-2xl border border-slate-100 p-8 sm:p-12">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-1.5 h-8 rounded-full" style={{ backgroundColor: primary }} />
                <h2 className="text-2xl font-bold text-slate-800">Sobre {store.nome_loja}</h2>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                {store.sobre_nos || store.descricao}
              </p>
            </div>
          )}

          {/* CEOs / Diretores */}
          {(() => {
            const ceos = ((store as any).sobre_nos_ceos || []) as { nome: string; cargo: string; foto_url: string; descricao: string }[];
            if (ceos.length === 0) return null;
            return (
              <div className="bg-white rounded-2xl border border-slate-100 p-8 sm:p-12">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-1.5 h-8 rounded-full" style={{ backgroundColor: primary }} />
                  <h2 className="text-2xl font-bold text-slate-800">Liderança</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {ceos.map((ceo, i) => (
                    <div key={i} className="flex items-start gap-4 p-5 rounded-xl border border-slate-100 bg-slate-50/50">
                      {ceo.foto_url ? (
                        <img src={ceo.foto_url} alt={ceo.nome} className="w-20 h-20 rounded-full object-cover shrink-0 border-2 shadow-sm" style={{ borderColor: primary }} />
                      ) : (
                        <div className="w-20 h-20 rounded-full flex items-center justify-center text-white text-xl font-bold shrink-0" style={{ backgroundColor: primary }}>
                          {ceo.nome?.charAt(0)?.toUpperCase() || "?"}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-800">{ceo.nome}</h3>
                        <p className="text-xs font-semibold mt-0.5" style={{ color: primary }}>{ceo.cargo}</p>
                        {ceo.descricao && <p className="text-xs text-slate-500 mt-2 leading-relaxed">{ceo.descricao}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Equipe */}
          {(() => {
            const equipe = ((store as any).sobre_nos_equipe || []) as { nome: string; cargo: string; foto_url: string }[];
            if (equipe.length === 0) return null;
            return (
              <div className="bg-white rounded-2xl border border-slate-100 p-8 sm:p-12">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-1.5 h-8 rounded-full" style={{ backgroundColor: primary }} />
                  <h2 className="text-2xl font-bold text-slate-800">Nossa Equipe</h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
                  {equipe.map((m, i) => (
                    <div key={i} className="text-center">
                      {m.foto_url ? (
                        <img src={m.foto_url} alt={m.nome} className="w-24 h-24 rounded-full object-cover mx-auto border-2 shadow-sm" style={{ borderColor: primary }} />
                      ) : (
                        <div className="w-24 h-24 rounded-full flex items-center justify-center text-white text-2xl font-bold mx-auto" style={{ backgroundColor: primary }}>
                          {m.nome?.charAt(0)?.toUpperCase() || "?"}
                        </div>
                      )}
                      <h3 className="text-sm font-semibold text-slate-800 mt-3">{m.nome}</h3>
                      {m.cargo && <p className="text-xs text-slate-500 mt-0.5">{m.cargo}</p>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Localização */}
          {(() => {
            const loc = ((store as any).sobre_nos_localizacao || {}) as { endereco?: string; cidade?: string; uf?: string; cep?: string; mapa_url?: string; foto_url?: string };
            if (!loc.endereco && !loc.cidade) return null;
            return (
              <div className="bg-white rounded-2xl border border-slate-100 p-8 sm:p-12">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-1.5 h-8 rounded-full" style={{ backgroundColor: primary }} />
                  <h2 className="text-2xl font-bold text-slate-800">Onde Estamos</h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <MapPin className="h-5 w-5 mt-0.5 shrink-0" style={{ color: primary }} />
                      <div>
                        {loc.endereco && <p className="text-sm font-medium text-slate-700">{loc.endereco}</p>}
                        {(loc.cidade || loc.uf) && <p className="text-sm text-slate-500">{[loc.cidade, loc.uf].filter(Boolean).join(" - ")}</p>}
                        {loc.cep && <p className="text-xs text-slate-400 mt-1">CEP: {loc.cep}</p>}
                      </div>
                    </div>
                  </div>
                  {loc.foto_url && (
                    <div className="rounded-xl overflow-hidden border border-slate-100">
                      <img src={loc.foto_url} alt="Localização" className="w-full h-48 object-cover" />
                    </div>
                  )}
                </div>
                {loc.mapa_url && (
                  <div className="mt-6 rounded-xl overflow-hidden border border-slate-100">
                    {loc.mapa_url.includes("embed") ? (
                      <iframe src={loc.mapa_url} className="w-full h-[300px] border-0" allowFullScreen loading="lazy" />
                    ) : (
                      <a href={loc.mapa_url} target="_blank" rel="noopener" className="flex items-center justify-center gap-2 py-4 text-sm font-semibold hover:bg-slate-50 transition-colors" style={{ color: primary }}>
                        <MapPin className="h-4 w-4" />Ver no Google Maps
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {!store.sobre_nos && !store.descricao && ((store as any).sobre_nos_ceos || []).length === 0 && ((store as any).sobre_nos_equipe || []).length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center">
              <p className="text-sm text-slate-400">Informações sobre a loja em breve.</p>
            </div>
          )}
        </div>
      )}

      {/* ===== CONTATO TAB ===== */}
      {activeTab === "contato" && (
        <div className="max-w-4xl mx-auto px-4 py-10">
          <div className="bg-white rounded-2xl border border-slate-100 p-8 sm:p-12">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-1.5 h-8 rounded-full" style={{ backgroundColor: primary }} />
              <h2 className="text-2xl font-bold text-slate-800">Entre em Contato</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {store.whatsapp && (
                <a
                  href={`https://wa.me/${store.whatsapp.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noopener"
                  className="flex items-center gap-4 p-5 rounded-xl border border-slate-100 hover:shadow-md hover:border-slate-200 transition-all"
                >
                  <div className="w-12 h-12 rounded-full bg-[#25D366]/10 flex items-center justify-center shrink-0">
                    <MessageCircle className="h-6 w-6 text-[#25D366]" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">WhatsApp</p>
                    <p className="text-xs text-slate-500">{store.whatsapp}</p>
                  </div>
                </a>
              )}
              {store.telefone && (
                <a
                  href={`tel:${store.telefone}`}
                  className="flex items-center gap-4 p-5 rounded-xl border border-slate-100 hover:shadow-md hover:border-slate-200 transition-all"
                >
                  <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${primary}15` }}>
                    <Phone className="h-6 w-6" style={{ color: primary }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Telefone</p>
                    <p className="text-xs text-slate-500">{store.telefone}</p>
                  </div>
                </a>
              )}
              {store.instagram && (
                <a
                  href={store.instagram.startsWith("http") ? store.instagram : `https://instagram.com/${store.instagram.replace("@", "")}`}
                  target="_blank"
                  rel="noopener"
                  className="flex items-center gap-4 p-5 rounded-xl border border-slate-100 hover:shadow-md hover:border-slate-200 transition-all"
                >
                  <div className="w-12 h-12 rounded-full bg-pink-50 flex items-center justify-center shrink-0">
                    <Instagram className="h-6 w-6 text-pink-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Instagram</p>
                    <p className="text-xs text-slate-500">{store.instagram}</p>
                  </div>
                </a>
              )}
              {store.facebook && (
                <a
                  href={store.facebook}
                  target="_blank"
                  rel="noopener"
                  className="flex items-center gap-4 p-5 rounded-xl border border-slate-100 hover:shadow-md hover:border-slate-200 transition-all"
                >
                  <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center shrink-0">
                    <Facebook className="h-6 w-6 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Facebook</p>
                    <p className="text-xs text-slate-500">Acesse nossa página</p>
                  </div>
                </a>
              )}
            </div>
            {store.horario_funcionamento && (
              <div className="mt-8 p-5 rounded-xl bg-slate-50 border border-slate-100">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-4 w-4 text-slate-500" />
                  <p className="text-sm font-semibold text-slate-700">Horário de Funcionamento</p>
                </div>
                <p className="text-sm text-slate-500">{store.horario_funcionamento}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== FOOTER ===== */}
      <footer className="relative overflow-hidden">
        {/* Gradient transition from content above */}
        <div className="h-24" style={{ background: `linear-gradient(to bottom, transparent, #050505)` }} />

        {/* Main footer body */}
        <div className="relative" style={{ background: 'linear-gradient(180deg, #050505 0%, #0a0a0a 40%, #080808 100%)' }}>
          {/* Ambient light orbs */}
          <div className="absolute top-0 left-[15%] w-[500px] h-[500px] rounded-full pointer-events-none" style={{ background: `radial-gradient(circle, ${primary}08 0%, transparent 70%)` }} />
          <div className="absolute top-[80px] right-[10%] w-[400px] h-[400px] rounded-full pointer-events-none" style={{ background: `radial-gradient(circle, ${primary}05 0%, transparent 70%)` }} />

          {/* Top accent line */}
          <div className="relative h-px">
            <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" />
            <div className="absolute left-1/2 -translate-x-1/2 w-32 h-[2px] blur-[1px]" style={{ background: `linear-gradient(to right, transparent, ${primary}60, transparent)` }} />
          </div>

          <div className="max-w-7xl mx-auto px-6 lg:px-8 pt-16 pb-8 relative z-10">
            {/* Main Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">

              {/* Brand Column */}
              <div className="space-y-5">
                <div className="flex items-center gap-3">
                  {store.logo_url ? (
                    <div className="relative">
                      <img src={store.logo_url} alt={store.nome_loja} className="h-12 w-12 rounded-xl object-cover" />
                      <div className="absolute inset-0 rounded-xl blur-xl opacity-30" style={{ backgroundColor: primary }} />
                    </div>
                  ) : (
                    <div className="relative">
                      <div className="h-12 w-12 rounded-xl flex items-center justify-center text-white font-bold text-lg" style={{ backgroundColor: primary }}>
                        {store.nome_loja.charAt(0).toUpperCase()}
                      </div>
                      <div className="absolute inset-0 rounded-xl blur-xl opacity-30" style={{ backgroundColor: primary }} />
                    </div>
                  )}
                  <div>
                    <span className="text-white font-bold text-base block leading-none">{store.nome_loja}</span>
                    <span className="text-[10px] text-white/20 uppercase tracking-[0.2em] mt-1 block">Loja Online</span>
                  </div>
                </div>
                <p className="text-white/25 text-xs leading-relaxed max-w-xs">
                  {store.descricao || 'Sua loja online com os melhores produtos, qualidade garantida e entrega segura.'}
                </p>

                {/* Social Icons */}
                <div className="flex gap-2.5">
                  {store.instagram && (
                    <a
                      href={store.instagram.startsWith("http") ? store.instagram : `https://instagram.com/${store.instagram.replace("@", "")}`}
                      target="_blank"
                      rel="noopener"
                      className="group p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/20 transition-all duration-300"
                    >
                      <Instagram className="h-4 w-4 text-white/30 group-hover:text-white transition-colors" />
                    </a>
                  )}
                  {store.facebook && (
                    <a href={store.facebook} target="_blank" rel="noopener" className="group p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/20 transition-all duration-300">
                      <Facebook className="h-4 w-4 text-white/30 group-hover:text-white transition-colors" />
                    </a>
                  )}
                  {whatsappLink && (
                    <a href={whatsappLink} target="_blank" rel="noopener" className="group p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-white/20 transition-all duration-300">
                      <MessageCircle className="h-4 w-4 text-white/30 group-hover:text-white transition-colors" />
                    </a>
                  )}
                </div>
              </div>

              {/* Links Column */}
              <div>
                <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.25em] mb-6 flex items-center gap-2">
                  <span className="w-4 h-px" style={{ backgroundColor: `${primary}60` }} />
                  Navegação
                </h4>
                <ul className="space-y-3">
                  {['Início', 'Produtos', 'Kits'].map((item) => (
                    <li key={item}>
                      <button
                        onClick={() => {
                          if (item === 'Início') setActiveTab('inicio');
                          else if (item === 'Produtos') setActiveTab('produtos');
                          else if (item === 'Kits') setActiveTab('produtos');
                        }}
                        className="text-white/30 hover:text-white text-xs transition-all duration-300 inline-flex items-center gap-2 group hover:translate-x-1"
                      >
                        <span className="w-1 h-1 rounded-full bg-white/10 group-hover:shadow-[0_0_6px] transition-all duration-300" style={{ ['--tw-shadow-color' as string]: primary }} />
                        {item}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Contact Column */}
              <div>
                <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.25em] mb-6 flex items-center gap-2">
                  <span className="w-4 h-px" style={{ backgroundColor: `${primary}60` }} />
                  Contato
                </h4>
                <ul className="space-y-3">
                  {store.telefone && (
                    <li>
                      <a href={whatsappLink || '#'} target="_blank" rel="noopener" className="flex items-center gap-3 group">
                        <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] group-hover:border-white/20 transition-all duration-300">
                          <Phone className="h-3.5 w-3.5 text-white/25 group-hover:text-white transition-colors" />
                        </div>
                        <span className="text-xs text-white/35 group-hover:text-white/70 transition-colors">{store.telefone}</span>
                      </a>
                    </li>
                  )}
                  {(store as any).email_contato && (
                    <li>
                      <a href={`mailto:${(store as any).email_contato}`} className="flex items-center gap-3 group">
                        <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] group-hover:border-white/20 transition-all duration-300">
                          <Mail className="h-3.5 w-3.5 text-white/25 group-hover:text-white transition-colors" />
                        </div>
                        <span className="text-xs text-white/35 group-hover:text-white/70 transition-colors">{(store as any).email_contato}</span>
                      </a>
                    </li>
                  )}
                </ul>
              </div>

              {/* Hours Column */}
              <div>
                <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.25em] mb-6 flex items-center gap-2">
                  <span className="w-4 h-px" style={{ backgroundColor: `${primary}60` }} />
                  Informações
                </h4>
                {store.horario_funcionamento && (
                  <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/60" />
                      <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.15em]">Horário</p>
                    </div>
                    <p className="text-xs text-white/25">{store.horario_funcionamento}</p>
                  </div>
                )}
                {(store as any).endereco && (
                  <div className="mt-3 flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.06] shrink-0 mt-0.5">
                      <MapPin className="h-3.5 w-3.5 text-white/25" />
                    </div>
                    <p className="text-xs text-white/25 leading-relaxed">{(store as any).endereco}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom bar */}
            <div className="mt-14">
              <div className="relative h-px mb-8">
                <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-white/[0.06] to-transparent" />
              </div>
              <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <p className="text-[11px] text-white/20">
                  &copy; {new Date().getFullYear()} <span className="text-white/30">{store.nome_loja}</span> — Todos os direitos reservados.
                </p>
                <div className="flex items-center gap-1 text-[10px] text-white/15">
                  <span>Desenvolvido por</span>
                  <a href="https://startctecnologias.com" target="_blank" rel="noopener" className="font-semibold text-white/30 hover:text-white/60 transition-colors ml-1">
                    StarC Tecnologias
                  </a>
                  <span className="mx-1.5">•</span>
                  <a href="https://wa.me/5598981895761" target="_blank" rel="noopener" className="text-white/30 hover:text-white/60 transition-colors">
                    (98) 98189-5761
                  </a>
                  <span className="hidden sm:inline mx-1.5">•</span>
                  <a href="https://instagram.com/startc_tecnologias" target="_blank" rel="noopener" className="hidden sm:inline text-white/30 hover:text-white/60 transition-colors">
                    @startc_tecnologias
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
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
      {store?.company_id && customerSession && orderProduct && (
        <StoreOrderDialog
          open={showOrderDialog}
          onOpenChange={(open) => {
            setShowOrderDialog(open);
            if (!open) setOrderProduct(null);
          }}
          companyId={store.company_id}
          customerSession={customerSession}
          productId={orderProduct.id}
          kitId={orderProduct.kitId}
          productName={orderProduct.name}
          unitPrice={orderProduct.price}
          primary={primary}
          maxQuantity={orderProduct.stock}
        />
      )}
    </div>
  );
};

export default LojaPublica;
