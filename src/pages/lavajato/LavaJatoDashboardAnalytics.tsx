import { useClient } from "@/contexts/ClientContext";
import LavaJatoDashboardAnalyticsView from "@/components/lavajato/LavaJatoDashboardAnalytics";

/** Página do Dashboard Analítico (BI) do Lava-Jato para a empresa selecionada. */
export default function LavaJatoDashboardAnalytics() {
  const { selectedCompany } = useClient();
  return (
    <div className="mx-auto w-full max-w-[1400px] p-3 sm:p-5">
      <LavaJatoDashboardAnalyticsView companyId={selectedCompany?.id} />
    </div>
  );
}
