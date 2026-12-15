import { useRef, useState, useCallback, useEffect } from "react";
import motoristaEsperando from "@/assets/motorista-esperando.png";

interface Props {
  pendingDeliveries: number;
  onClick: () => void;
}

const STORAGE_KEY = "delivery-icon-pos";

const DraggableDeliveryIcon = ({ pendingDeliveries, onClick }: Props) => {
  const ref = useRef<HTMLButtonElement>(null);
  const dragging = useRef(false);
  const hasMoved = useRef(false);
  const offset = useRef({ x: 0, y: 0 });

  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const clamp = useCallback((x: number, y: number) => {
    const w = ref.current?.offsetWidth || 64;
    const h = ref.current?.offsetHeight || 64;
    return {
      x: Math.max(0, Math.min(window.innerWidth - w, x)),
      y: Math.max(0, Math.min(window.innerHeight - h, y)),
    };
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    dragging.current = true;
    hasMoved.current = false;
    const rect = ref.current!.getBoundingClientRect();
    offset.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    ref.current!.setPointerCapture(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return;
    hasMoved.current = true;
    const newPos = clamp(e.clientX - offset.current.x, e.clientY - offset.current.y);
    setPos(newPos);
  }, [clamp]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return;
    dragging.current = false;
    ref.current?.releasePointerCapture(e.pointerId);
    if (hasMoved.current && pos) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    }
    if (!hasMoved.current) {
      onClick();
    }
  }, [onClick, pos]);

  // Recalculate on resize
  useEffect(() => {
    const onResize = () => {
      setPos(prev => prev ? clamp(prev.x, prev.y) : null);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clamp]);

  const style: React.CSSProperties = pos
    ? { position: "fixed", left: pos.x, top: pos.y, right: "auto", bottom: "auto" }
    : { position: "fixed", bottom: "6rem", right: "1rem" };

  return (
    <button
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="z-40 group touch-none cursor-grab active:cursor-grabbing"
      style={style}
      title={`${pendingDeliveries} entrega${pendingDeliveries !== 1 ? "s" : ""} aguardando saída`}
    >
      <div className="relative">
        <img
          src={motoristaEsperando}
          alt="Entregas pendentes"
          className="w-16 h-16 rounded-2xl shadow-lg group-hover:scale-110 transition-transform duration-200"
          draggable={false}
        />
        <div className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full h-6 w-6 flex items-center justify-center shadow-md animate-pulse">
          {pendingDeliveries}
        </div>
      </div>
    </button>
  );
};

export default DraggableDeliveryIcon;
