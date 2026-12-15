import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListPlus, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  companyId: string;
}

export default function ConfiguracoesLancamentosTab({ companyId }: Props) {
  const queryClient = useQueryClient();
  const queryKey = ["company-financial-settings", companyId] as const;

  const { data: enabled = false, isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_settings")
        .select("include_app_expenses_in_transactions")
        .eq("company_id", companyId)
        .maybeSingle();

      if (error) throw error;
      return data?.include_app_expenses_in_transactions ?? false;
    },
    enabled: !!companyId,
  });

  const updateSetting = useMutation({
    mutationFn: async (checked: boolean) => {
      const { error } = await supabase
        .from("company_financial_settings")
        .upsert(
          {
            company_id: companyId,
            include_app_expenses_in_transactions: checked,
          },
          { onConflict: "company_id" },
        );

      if (error) throw error;
      return checked;
    },
    onSuccess: async (checked) => {
      queryClient.setQueryData(queryKey, checked);
      await queryClient.invalidateQueries({ queryKey: ["employee-expenses-for-transactions", companyId] });
      toast.success(checked ? "Lançamentos do aplicativo incluídos" : "Lançamentos do aplicativo ocultados");
    },
    onError: () => toast.error("Não foi possível salvar a configuração"),
  });

  return (
    <div className="rounded-md border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <ListPlus className="h-4 w-4" />
          </div>
          <div>
            <p className="font-medium text-foreground">Mostrar lançamentos feitos no aplicativo</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Inclui em Financeiro &gt; Lançamentos as despesas registradas na tela inicial pelos usuários.
            </p>
          </div>
        </div>

        {isLoading ? (
          <Loader2 className="mt-1 h-5 w-5 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Switch
            checked={enabled}
            disabled={updateSetting.isPending}
            onCheckedChange={(checked) => updateSetting.mutate(checked)}
            aria-label="Mostrar lançamentos feitos no aplicativo"
          />
        )}
      </div>
    </div>
  );
}