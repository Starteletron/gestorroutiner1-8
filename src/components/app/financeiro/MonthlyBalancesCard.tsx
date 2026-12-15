import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Wallet, PiggyBank, Pencil, Check, X } from "lucide-react";

interface MonthlyBalancesCardProps {
  companyId: string;
  competencia: string;
}

interface MonthlyBalance {
  id: string;
  company_id: string;
  competencia: string;
  capital_de_giro: number;
  caixa_empresa: number;
  observacao: string | null;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

const parseCurrencyInput = (value: string): number => {
  const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.');
  return parseFloat(cleaned) || 0;
};

export default function MonthlyBalancesCard({ companyId, competencia }: MonthlyBalancesCardProps) {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [capitalDeGiro, setCapitalDeGiro] = useState("");
  const [caixaEmpresa, setCaixaEmpresa] = useState("");

  // Buscar saldo do mês
  const { data: balance, isLoading } = useQuery({
    queryKey: ["monthly-balance", companyId, competencia],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_monthly_balances")
        .select("*")
        .eq("company_id", companyId)
        .eq("competencia", competencia)
        .maybeSingle();

      if (error) throw error;
      return data as MonthlyBalance | null;
    },
    enabled: !!companyId && !!competencia,
  });

  // Atualizar estado local quando os dados carregam
  useEffect(() => {
    if (balance) {
      setCapitalDeGiro(balance.capital_de_giro?.toString() || "0");
      setCaixaEmpresa(balance.caixa_empresa?.toString() || "0");
    } else {
      setCapitalDeGiro("0");
      setCaixaEmpresa("0");
    }
  }, [balance]);

  // Mutation para salvar
  const saveMutation = useMutation({
    mutationFn: async () => {
      const capitalValue = parseCurrencyInput(capitalDeGiro);
      const caixaValue = parseCurrencyInput(caixaEmpresa);

      if (balance?.id) {
        // Atualizar existente
        const { error } = await supabase
          .from("company_monthly_balances")
          .update({
            capital_de_giro: capitalValue,
            caixa_empresa: caixaValue,
          })
          .eq("id", balance.id);

        if (error) throw error;
      } else {
        // Criar novo
        const { error } = await supabase
          .from("company_monthly_balances")
          .insert({
            company_id: companyId,
            competencia: competencia,
            capital_de_giro: capitalValue,
            caixa_empresa: caixaValue,
          });

        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-balance", companyId, competencia] });
      toast.success("Valores salvos com sucesso!");
      setIsEditing(false);
    },
    onError: (error) => {
      console.error("Erro ao salvar:", error);
      toast.error("Erro ao salvar os valores");
    },
  });

  const handleSave = () => {
    saveMutation.mutate();
  };

  const handleCancel = () => {
    if (balance) {
      setCapitalDeGiro(balance.capital_de_giro?.toString() || "0");
      setCaixaEmpresa(balance.caixa_empresa?.toString() || "0");
    } else {
      setCapitalDeGiro("0");
      setCaixaEmpresa("0");
    }
    setIsEditing(false);
  };

  const capitalValue = parseCurrencyInput(capitalDeGiro);
  const caixaValue = parseCurrencyInput(caixaEmpresa);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="animate-pulse">
          <div className="pb-2">
            <div className="h-4 bg-muted rounded w-24"></div>
          </div>
          <div>
            <div className="h-8 bg-muted rounded w-32"></div>
          </div>
        </div>
        <div className="animate-pulse">
          <div className="pb-2">
            <div className="h-4 bg-muted rounded w-24"></div>
          </div>
          <div>
            <div className="h-8 bg-muted rounded w-32"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Capital de Giro */}
      <div>
        <div className="flex flex-row items-center justify-between pb-2">
          <span className="text-sm font-medium text-muted-foreground">
            Capital de Giro
          </span>
          <div className="flex items-center gap-2">
            {!isEditing && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setIsEditing(true)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            <div className="p-2 bg-chart-1/20 rounded-full">
              <Wallet className="h-4 w-4 text-chart-1" />
            </div>
          </div>
        </div>
        <div>
          {isEditing ? (
            <div className="space-y-2">
              <Input
                type="text"
                value={capitalDeGiro}
                onChange={(e) => setCapitalDeGiro(e.target.value)}
                placeholder="0,00"
                className="text-lg font-bold"
              />
            </div>
          ) : (
            <>
              <div className="text-2xl font-bold" style={{ color: 'hsl(var(--chart-1))' }}>
                {formatCurrency(capitalValue)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Recurso para operação mensal
              </p>
            </>
          )}
        </div>
      </div>

      {/* Caixa da Empresa */}
      <div>
        <div className="flex flex-row items-center justify-between pb-2">
          <span className="text-sm font-medium text-muted-foreground">
            Caixa da Empresa
          </span>
          <div className="flex items-center gap-2">
            {isEditing && (
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-primary hover:text-primary"
                  onClick={handleSave}
                  disabled={saveMutation.isPending}
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={handleCancel}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
            <div className="p-2 bg-chart-3/20 rounded-full">
              <PiggyBank className="h-4 w-4 text-chart-3" />
            </div>
          </div>
        </div>
        <div>
          {isEditing ? (
            <div className="space-y-2">
              <Input
                type="text"
                value={caixaEmpresa}
                onChange={(e) => setCaixaEmpresa(e.target.value)}
                placeholder="0,00"
                className="text-lg font-bold"
              />
            </div>
          ) : (
            <>
              <div className="text-2xl font-bold" style={{ color: 'hsl(var(--chart-3))' }}>
                {formatCurrency(caixaValue)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Reserva disponível da empresa
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}