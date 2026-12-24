import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { RhPageHeader } from "@/components/cliente/rh/RhPageHeader";
import { PayrollTab } from "@/components/app/dp/PayrollTab";
import { RhWeeklyPayrollTab } from "@/components/cliente/RhWeeklyPayrollTab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CalendarDays, Wallet } from "lucide-react";

export default function RhSalarios() {
  const { selectedCompany } = useClient();
  const [tab, setTab] = useState("mensal");
  if (!selectedCompany) return null;

  return (
    <div className="space-y-5">
      <RhPageHeader
        companyId={selectedCompany.id}
        section="Salários"
        description="Folha mensal, diárias e comissões"
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="mensal" className="gap-2">
            <Wallet className="h-4 w-4" />
            Folha mensal
          </TabsTrigger>
          <TabsTrigger value="semanal" className="gap-2">
            <CalendarDays className="h-4 w-4" />
            Diárias e comissões semanais
          </TabsTrigger>
        </TabsList>
        <TabsContent value="mensal" className="mt-4">
          <PayrollTab companyId={selectedCompany.id} />
        </TabsContent>
        <TabsContent value="semanal" className="mt-4">
          <RhWeeklyPayrollTab companyId={selectedCompany.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
