import LavaJatoConfig from "@/pages/lavajato/LavaJatoConfig";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { cn } from "@/lib/utils";

const LavaJatoPanel = () => {
  const { isDark } = useClientThemeClasses();

  return (
    <div className={cn("min-h-full bg-background text-foreground", isDark && "dark")}>
      <LavaJatoConfig />
    </div>
  );
};

export default LavaJatoPanel;
