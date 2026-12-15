import { useState, useEffect, useRef } from "react";
import { ShoppingBag } from "lucide-react";

interface ProductCardCarouselProps {
  images: string[];
  alt: string;
  interval?: number;
}

const ProductCardCarousel = ({ images, alt, interval = 3000 }: ProductCardCarouselProps) => {
  const [current, setCurrent] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (images.length <= 1) return;
    timerRef.current = setInterval(() => {
      setCurrent((prev) => (prev + 1) % images.length);
    }, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [images.length, interval]);

  if (images.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <ShoppingBag className="h-10 w-10 text-slate-200" />
      </div>
    );
  }

  if (images.length === 1) {
    return (
      <img
        src={images[0]}
        alt={alt}
        className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-500"
        loading="lazy"
      />
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {images.map((img, idx) => (
        <img
          key={idx}
          src={img}
          alt={`${alt} ${idx + 1}`}
          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-700 ${
            idx === current ? "opacity-100" : "opacity-0"
          }`}
          loading="lazy"
        />
      ))}
      {/* Dots indicator */}
      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1">
        {images.map((_, idx) => (
          <div
            key={idx}
            className={`rounded-full transition-all ${
              idx === current ? "w-1.5 h-1.5 bg-slate-600" : "w-1 h-1 bg-slate-300"
            }`}
          />
        ))}
      </div>
    </div>
  );
};

export default ProductCardCarousel;
