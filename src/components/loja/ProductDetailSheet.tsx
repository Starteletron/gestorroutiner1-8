import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ShoppingCart, ShoppingBag, ChevronLeft, ChevronRight, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock_quantity: number | null;
  sku: string | null;
  image_url: string | null;
}

interface ProductDetailSheetProps {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  primaryColor: string;
  whatsappLink: string | null;
  storeName: string;
  showPrice?: boolean;
  showInstallments?: boolean;
}

const ProductDetailSheet = ({
  product,
  open,
  onOpenChange,
  primaryColor,
  whatsappLink,
  storeName,
  showPrice = true,
  showInstallments = true,
}: ProductDetailSheetProps) => {
  const [selectedIdx, setSelectedIdx] = useState(0);

  const { data: extraImages } = useQuery({
    queryKey: ["product-sheet-images", product?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("product_images")
        .select("id, image_url")
        .eq("product_id", product!.id)
        .order("sort_order");
      return data || [];
    },
    enabled: !!product?.id && open,
  });

  if (!product) return null;

  const allImages: string[] = [
    ...(product.image_url ? [product.image_url] : []),
    ...(extraImages || []).map((img) => img.image_url),
  ];

  const formatPrice = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const installment10x = product.price / 10;

  const handleShare = async () => {
    const url = window.location.href;
    const text = `Confira: ${product.name} por ${formatPrice(product.price)} na ${storeName}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text, url });
      } catch {}
    } else {
      navigator.clipboard.writeText(`${text} - ${url}`);
    }
  };

  const whatsappBuyLink = whatsappLink
    ? `${whatsappLink}?text=${encodeURIComponent(
        `Olá! Tenho interesse no produto: ${product.name} (${formatPrice(product.price)})${product.sku ? ` - SKU: ${product.sku}` : ""}`
      )}`
    : null;

  return (
    <Sheet open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSelectedIdx(0); }}>
      <SheetContent
        side="bottom"
        className="h-[95vh] sm:h-[90vh] rounded-t-2xl p-0 overflow-hidden border-0"
      >
        <div className="h-full overflow-y-auto">
          {/* Top bar */}
          <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <button
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Voltar
            </button>
            <button
              onClick={handleShare}
              className="text-slate-400 hover:text-slate-700 transition-colors"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>

          {/* Product Image Gallery */}
          <div className="w-full bg-slate-50">
            <div className="aspect-square max-h-[400px] w-full flex items-center justify-center overflow-hidden relative">
              {allImages.length > 0 ? (
                <>
                  <img
                    src={allImages[selectedIdx] || allImages[0]}
                    alt={product.name}
                    className="w-full h-full object-contain"
                  />
                  {allImages.length > 1 && (
                    <>
                      <button
                        onClick={() => setSelectedIdx((p) => (p - 1 + allImages.length) % allImages.length)}
                        className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full p-1.5 shadow-md"
                      >
                        <ChevronLeft className="h-4 w-4 text-slate-700" />
                      </button>
                      <button
                        onClick={() => setSelectedIdx((p) => (p + 1) % allImages.length)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full p-1.5 shadow-md"
                      >
                        <ChevronRight className="h-4 w-4 text-slate-700" />
                      </button>
                    </>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-300">
                  <ShoppingBag className="h-16 w-16" />
                </div>
              )}
            </div>
            {/* Thumbnails */}
            {allImages.length > 1 && (
              <div className="flex items-center gap-2 justify-center py-3">
                {allImages.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedIdx(idx)}
                    className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition-all ${
                      idx === selectedIdx ? "border-slate-800 shadow-md" : "border-slate-200 opacity-60 hover:opacity-100"
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="px-5 py-5 space-y-5">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-900 leading-tight">
              {product.name}
            </h2>

            {showPrice && (
            <div className="space-y-1">
              <div className="flex items-baseline gap-2">
                <span
                  className="text-3xl font-extrabold"
                  style={{ color: primaryColor }}
                >
                  {formatPrice(product.price)}
                </span>
              </div>
              {showInstallments && product.price >= 10 && (
                <p className="text-xs text-slate-400">
                  ou <span className="font-medium text-slate-600">10x de {formatPrice(installment10x)} sem juros</span>
                </p>
              )}
            </div>
            )}

            <div className="flex items-center gap-3 text-xs text-slate-400">
              {product.sku && <span>SKU: {product.sku}</span>}
              {(product.stock_quantity === null || product.stock_quantity > 0) && (
                <span className="text-emerald-600 font-medium">Em estoque</span>
              )}
              {product.stock_quantity !== null && product.stock_quantity <= 0 && (
                <span className="text-red-500 font-medium">Esgotado</span>
              )}
            </div>

            {product.description && (
              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Descrição</h3>
                <p className="text-sm text-slate-500 leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>
            )}

            <div className="border border-slate-100 rounded-lg px-4 py-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Vendido e entregue por <span className="font-semibold text-slate-700">{storeName}</span>
              </span>
            </div>
          </div>

          {/* Bottom CTA */}
          <div className="sticky bottom-0 bg-white border-t border-slate-100 p-4 space-y-2">
            {whatsappBuyLink && (
              <a
                href={whatsappBuyLink}
                target="_blank"
                rel="noopener"
                className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl text-white font-semibold text-sm transition-opacity hover:opacity-90"
                style={{ backgroundColor: primaryColor }}
              >
                <ShoppingCart className="h-5 w-5" />
                Comprar
              </a>
            )}
            {whatsappBuyLink && (
              <a
                href={whatsappBuyLink}
                target="_blank"
                rel="noopener"
                className="flex items-center justify-center gap-2 w-full py-3 rounded-xl font-semibold text-sm border-2 transition-colors hover:bg-slate-50"
                style={{ borderColor: primaryColor, color: primaryColor }}
              >
                Tenho interesse
              </a>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default ProductDetailSheet;
