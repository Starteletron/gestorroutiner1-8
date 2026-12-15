import { useState, useEffect, useCallback, useRef } from "react";
import { ChevronLeft, ChevronRight, Package, Pause, Play } from "lucide-react";

interface CarouselItem {
  id: string;
  name: string;
  description?: string | null;
  fixed_discount_percentage?: number | null;
}

interface NubankCarouselSectionProps {
  title: string;
  subtitle: string;
  items: CarouselItem[];
  primary: string;
  canSeePrice: boolean;
  isLoggedIn: boolean;
  mostrarPreco: boolean;
  formatPrice: (v: number) => string;
  getProductPrice: (item: any) => number;
  onItemClick: (item: any) => void;
  getItemImage: (item: any) => string | null;
  ctaLabel: string;
  onCtaClick: () => void;
  badge?: string;
  bgClass?: string;
}

const NubankCarouselSection = ({
  title,
  subtitle,
  items,
  primary,
  canSeePrice,
  isLoggedIn,
  mostrarPreco,
  formatPrice,
  getProductPrice,
  onItemClick,
  getItemImage,
  ctaLabel,
  onCtaClick,
  badge,
  bgClass = "bg-white",
}: NubankCarouselSectionProps) => {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);

  const total = items.length;
  const isDark = bgClass === "bg-transparent" || bgClass.includes("dark") || bgClass.includes("black");

  const goTo = useCallback((idx: number) => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setCurrent(((idx % total) + total) % total);
    setTimeout(() => setIsTransitioning(false), 500);
  }, [total, isTransitioning]);

  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  useEffect(() => {
    if (isPaused || total <= 1) return;
    intervalRef.current = setInterval(next, 5000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPaused, next, total]);

  const handleTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchMove = (e: React.TouchEvent) => { touchEndX.current = e.touches[0].clientX; };
  const handleTouchEnd = () => {
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 50) { diff > 0 ? next() : prev(); }
  };

  if (total === 0) return null;

  // Get indices for visible cards (prev, current, next)
  const getIndex = (offset: number) => ((current + offset) % total + total) % total;

  const cardPositions = [
    { offset: -1, index: getIndex(-1) },
    { offset: 0, index: getIndex(0) },
    { offset: 1, index: getIndex(1) },
  ];

  const getCardStyle = (offset: number): React.CSSProperties => {
    const isCenter = offset === 0;
    const isLeft = offset === -1;

    return {
      transform: isCenter
        ? "translateX(0) scale(1)"
        : isLeft
        ? "translateX(-85%) scale(0.75)"
        : "translateX(85%) scale(0.75)",
      opacity: isCenter ? 1 : 0.5,
      zIndex: isCenter ? 30 : 10,
      filter: isCenter ? "none" : "brightness(0.65)",
      transition: "all 0.5s cubic-bezier(0.4, 0, 0.2, 1)",
      position: "absolute" as const,
      left: "50%",
      top: "50%",
      marginLeft: "-30%",
      marginTop: "-40%",
      width: "60%",
      maxWidth: "320px",
      cursor: isCenter ? "pointer" : "default",
    };
  };

  const renderCard = (item: CarouselItem, offset: number) => {
    const imgUrl = getItemImage(item);
    const price = getProductPrice(item);
    const isCenter = offset === 0;

    return (
      <div
        className="rounded-3xl overflow-hidden shadow-2xl"
        style={{ aspectRatio: "3/4" }}
        onClick={(e) => {
          if (isCenter) {
            onItemClick(item);
          } else {
            e.stopPropagation();
            goTo(current + offset);
          }
        }}
      >
        <div className="relative w-full h-full">
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={item.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{ background: `linear-gradient(135deg, ${primary}30, ${primary}60)` }}
            >
              <Package className="h-20 w-20 text-white/30" />
            </div>
          )}

          {/* Overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

          {/* Badge */}
          {badge && isCenter && (
            <div className="absolute top-4 right-4 text-white text-[10px] font-bold px-3 py-1.5 rounded-full backdrop-blur-md bg-white/20 border border-white/30 z-10">
              {badge}
            </div>
          )}

          {/* Discount Badge */}
          {item.fixed_discount_percentage && item.fixed_discount_percentage > 0 && isCenter && (
            <div className="absolute top-4 left-4 text-white text-[10px] font-bold px-3 py-1.5 rounded-full bg-emerald-500 shadow-lg z-10 animate-pulse">
              -{item.fixed_discount_percentage}% OFF
            </div>
          )}

          {/* Content at bottom */}
          <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-7">
            <h3 className="text-white text-lg sm:text-xl lg:text-2xl font-bold leading-snug line-clamp-2 drop-shadow-lg">
              {item.name}
            </h3>
            {item.description && isCenter && (
              <p className="text-white/70 text-xs sm:text-sm mt-1.5 line-clamp-2">{item.description}</p>
            )}
            {canSeePrice && price > 0 && isCenter && (
              <p className="text-white text-xl sm:text-2xl font-extrabold mt-2 drop-shadow-lg">
                {formatPrice(price)}
              </p>
            )}
            {!isLoggedIn && mostrarPreco && isCenter && (
              <p className="text-white/60 text-xs mt-2 font-medium">Faça login para ver o preço</p>
            )}
            {isCenter && (
              <button
                className="mt-3 px-5 py-2 rounded-full text-xs sm:text-sm font-semibold bg-white/20 backdrop-blur-md text-white border border-white/30 hover:bg-white/30 transition-all"
                onClick={(e) => { e.stopPropagation(); onItemClick(item); }}
              >
                Saiba mais
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`py-14 sm:py-20 ${bgClass}`}>
      {/* Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-10 sm:mb-14 text-center">
        <h2 className={`text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight ${isDark ? "text-white" : "text-slate-900"}`}>{title}</h2>
        <p className={`text-base sm:text-lg mt-4 max-w-xl mx-auto ${isDark ? "text-white/60" : "text-slate-500"}`}>{subtitle}</p>
      </div>

      {/* 3D Carousel */}
      <div
        className="max-w-3xl mx-auto px-4 sm:px-8 relative"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ perspective: "1200px" }}
      >
        <div className="relative w-full" style={{ paddingBottom: total === 1 ? "100%" : "85%", maxHeight: "420px" }}>
          {total === 1 ? (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-[60%] max-w-[280px]">
                {renderCard(items[0], 0)}
              </div>
            </div>
          ) : (
            cardPositions.map(({ offset, index }) => (
              <div key={`${offset}-${index}`} style={getCardStyle(offset)}>
                {renderCard(items[index], offset)}
              </div>
            ))
          )}
        </div>

        {/* Arrow navigation */}
        {total > 1 && (
          <>
            <button
              onClick={prev}
              className={`absolute left-0 sm:left-2 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-12 sm:h-12 rounded-full shadow-lg flex items-center justify-center hover:scale-110 transition-all ${isDark ? "bg-white/10 text-white/80 hover:bg-white/20" : "bg-white/90 text-slate-700 hover:bg-white"}`}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              onClick={next}
              className={`absolute right-0 sm:right-2 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-12 sm:h-12 rounded-full shadow-lg flex items-center justify-center hover:scale-110 transition-all ${isDark ? "bg-white/10 text-white/80 hover:bg-white/20" : "bg-white/90 text-slate-700 hover:bg-white"}`}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Dots + Pause */}
      {total > 1 && (
        <div className="flex items-center justify-center gap-3 mt-8">
          <div className="flex items-center gap-2">
            {items.map((_, idx) => (
              <button
                key={idx}
                onClick={() => goTo(idx)}
                className={`rounded-full transition-all duration-500 ${
                  idx === current
                    ? "w-8 h-2.5"
                    : "w-2.5 h-2.5 hover:opacity-80"
                }`}
                style={{
                  backgroundColor: idx === current ? primary : `${primary}30`,
                }}
                aria-label={`Ir para slide ${idx + 1}`}
              />
            ))}
          </div>
          <button
            onClick={() => setIsPaused(!isPaused)}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${isDark ? "text-white/40 hover:text-white/70 hover:bg-white/10" : "text-slate-400 hover:text-slate-600 hover:bg-slate-100"}`}
            aria-label={isPaused ? "Reproduzir" : "Pausar"}
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
        </div>
      )}

      {/* CTA */}
      <div className="text-center mt-10">
        <button
          onClick={onCtaClick}
          className={`text-sm font-semibold px-8 py-3 rounded-full border-2 transition-all hover:shadow-md ${isDark ? "hover:bg-white/10" : ""}`}
          style={{ borderColor: isDark ? "rgba(255,255,255,0.3)" : primary, color: isDark ? "white" : primary }}
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
};

export default NubankCarouselSection;
