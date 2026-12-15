import { TrustLevelConfig, getTrustLevelDisplay } from "@/lib/trust-levels";

interface CustomerLevelBadgeProps {
  nivel: string;
  config?: TrustLevelConfig | null;
}

const CustomerLevelBadge = ({ nivel, config }: CustomerLevelBadgeProps) => {
  const display = getTrustLevelDisplay(nivel, config);
  return (
    <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${display.bgDark} ${display.textDark}`}>
      {display.emoji} {display.label}
    </span>
  );
};

export default CustomerLevelBadge;
