import { useClientTheme } from "@/contexts/ClientThemeContext";

export const useClientThemeClasses = () => {
  const { isDark } = useClientTheme();

  // Dark Tech palette - exact match with Demandas (#050505, white/10 borders, no blue)
  const theme = {
    // Backgrounds - all #050505 like Demandas
    pageBg: isDark ? "bg-[#050505]" : "bg-[#e8eaed]",
    cardBg: isDark ? "bg-[#050505]" : "bg-[#f0f1f3]",
    cardBgAlt: isDark ? "bg-[#0a0a0a]" : "bg-[#e4e6e9]",
    mutedBg: isDark ? "bg-[#0a0a0a]" : "bg-[#e4e6e9]",
    inputBg: isDark ? "bg-[#050505]" : "bg-[#f0f1f3]",
    tableBg: isDark ? "bg-[#050505]" : "bg-[#f0f1f3]",
    tableHeaderBg: isDark ? "bg-[#0a0a0a]" : "bg-[#e4e6e9]",
    tableRowHover: isDark ? "hover:bg-white/5" : "hover:bg-[#e4e6e9]",
    
    // Borders
    border: isDark ? "border-white/10" : "border-slate-200",
    borderSubtle: isDark ? "border-white/5" : "border-slate-100",
    
    // Text - neutral whites/grays only
    textPrimary: isDark ? "text-white" : "text-slate-900",
    textSecondary: isDark ? "text-white/60" : "text-slate-500",
    textMuted: isDark ? "text-white/40" : "text-slate-400",
    
    // Accent - neutral white (no blue)
    accent: isDark ? "text-white" : "text-slate-900",
    accentBg: isDark ? "bg-white/10" : "bg-slate-900",
    accentBorder: isDark ? "border-white/20" : "border-slate-900",
    
    // Status colors
    successBg: isDark ? "bg-emerald-500/15" : "bg-emerald-50",
    successText: isDark ? "text-emerald-400" : "text-emerald-600",
    successBorder: isDark ? "border-emerald-500/30" : "border-emerald-200",
    
    warningBg: isDark ? "bg-amber-500/15" : "bg-amber-50",
    warningText: isDark ? "text-amber-400" : "text-amber-600",
    warningBorder: isDark ? "border-amber-500/30" : "border-amber-200",
    
    errorBg: isDark ? "bg-red-500/15" : "bg-red-50",
    errorText: isDark ? "text-red-400" : "text-red-600",
    errorBorder: isDark ? "border-red-500/30" : "border-red-200",
    
    // Combined card class - rounded-none like Demandas
    cardClass: `${isDark ? "bg-[#050505] border-white/10 rounded-none" : "bg-[#f0f1f3] border-slate-200 rounded-xl"} border`,
    
    // Combined table class
    tableClass: `${isDark ? "bg-[#050505]" : "bg-[#f0f1f3]"}`,
    
    // Select/Input styling
    selectClass: isDark 
      ? "bg-[#050505] border-white/10 text-white rounded-none" 
      : "bg-[#f0f1f3] border-slate-200",
    
    // Badge styling - neutral
    badgePending: isDark 
      ? "bg-white/10 text-white border-white/20" 
      : "bg-slate-900 text-white",
    badgePaid: isDark 
      ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" 
      : "bg-emerald-600 text-white",
  };

  return { isDark, theme };
};
