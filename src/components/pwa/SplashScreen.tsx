import { useEffect, useState } from "react";
import startcLogo from "@/assets/startc-logo.png";

interface SplashScreenProps {
  onComplete: () => void;
  minDisplayTime?: number;
}

const SplashScreen = ({ onComplete, minDisplayTime = 2000 }: SplashScreenProps) => {
  const [phase, setPhase] = useState<"enter" | "visible" | "exit">("enter");

  const isPWA = window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as any).standalone === true;

  useEffect(() => {
    // Enter animation
    const enterTimer = setTimeout(() => setPhase("visible"), 100);
    // Start exit
    const exitTimer = setTimeout(() => setPhase("exit"), minDisplayTime - 400);
    // Complete
    const completeTimer = setTimeout(() => onComplete(), minDisplayTime);

    return () => {
      clearTimeout(enterTimer);
      clearTimeout(exitTimer);
      clearTimeout(completeTimer);
    };
  }, [onComplete, minDisplayTime]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0a1628] transition-opacity duration-500"
      style={{ opacity: phase === "exit" ? 0 : 1 }}
    >
      {/* Ambient glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full"
          style={{
            background: "radial-gradient(circle, hsla(207, 70%, 35%, 0.3) 0%, transparent 70%)",
          }}
        />
      </div>

      {/* Logo + Title */}
      <div
        className="flex flex-col items-center gap-1 relative z-10 transition-all duration-700 ease-out"
        style={{
          opacity: phase === "enter" ? 0 : 1,
          transform: phase === "enter" ? "translateY(20px) scale(0.95)" : "translateY(0) scale(1)",
        }}
      >
        <img
          src={isPWA ? startcLogo : "/logo-transparent.png"}
          alt="Gestor Routiner"
          className="w-28 h-28 object-contain drop-shadow-[0_0_30px_hsla(207,70%,50%,0.4)]"
        />
        <h1 className="text-2xl font-bold text-white tracking-tight mt-2">
          Gestor <span className="text-sky-400">Routine</span>
        </h1>
        <p className="text-white/40 text-xs mt-1 tracking-widest uppercase">Gestão Contábil Inteligente</p>
      </div>

      {/* Loading bar */}
      <div
        className="mt-10 relative z-10 transition-all duration-700 delay-300"
        style={{
          opacity: phase === "enter" ? 0 : 1,
        }}
      >
        <div className="w-44 h-[3px] bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-sky-300"
            style={{
              animation: "splash-load 1.8s ease-in-out infinite",
            }}
          />
        </div>
      </div>

      <style>{`
        @keyframes splash-load {
          0% { width: 0%; margin-left: 0%; }
          50% { width: 60%; margin-left: 20%; }
          100% { width: 0%; margin-left: 100%; }
        }
      `}</style>
    </div>
  );
};

export default SplashScreen;
