import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Link2, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";

type FinancialTransaction = {
  id: string;
  descricao: string;
  valor: number;
  data_pagamento: string | null;
  data_vencimento: string;
  codigo_extrato: string | null;
};

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value || 0);

const formatDate = (value: string | null) => {
  if (!value) return "Sem data";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : value;
};

export function FinancialTransactionLinkField({
  companyId,
  value,
  onChange,
}: {
  companyId: string;
  value: string | null;
  onChange: (transactionId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ["tax-payment-financial-transactions", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select("id, descricao, valor, data_pagamento, data_vencimento, codigo_extrato")
        .eq("company_id", companyId)
        .eq("tipo", "despesa")
        .eq("status", "pago")
        .order("data_pagamento", { ascending: false, nullsFirst: false })
        .limit(200);
      if (error) throw error;
      return (data || []) as FinancialTransaction[];
    },
    enabled: !!companyId && open,
  });

  const selected = transactions.find((transaction) => transaction.id === value);

  return (
    <div className="space-y-1.5">
      <Label>Lançamento no Financeiro</Label>
      <div className="flex gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" role="combobox" className="min-w-0 flex-1 justify-between font-normal">
              <span className="flex min-w-0 items-center gap-2 truncate">
                <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                {selected
                  ? `${selected.descricao} · ${formatCurrency(Number(selected.valor))}`
                  : value
                    ? "Lançamento vinculado"
                    : "Selecionar lançamento pago"}
              </span>
              {isLoading ? (
                <Loader2 className="ml-2 h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder="Buscar por descrição, código ou valor..." />
              <CommandList>
                <CommandEmpty>Nenhum lançamento pago encontrado.</CommandEmpty>
                <CommandGroup>
                  {transactions.map((transaction) => (
                    <CommandItem
                      key={transaction.id}
                      value={`${transaction.descricao} ${transaction.codigo_extrato || ""} ${transaction.valor} ${formatDate(transaction.data_pagamento || transaction.data_vencimento)}`}
                      onSelect={() => {
                        onChange(transaction.id);
                        setOpen(false);
                      }}
                    >
                      <Check className={cn("mr-2 h-4 w-4 shrink-0", value === transaction.id ? "opacity-100" : "opacity-0")} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{transaction.descricao}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(transaction.data_pagamento || transaction.data_vencimento)} · {formatCurrency(Number(transaction.valor))}
                          {transaction.codigo_extrato ? ` · ${transaction.codigo_extrato}` : ""}
                        </p>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {value && (
          <Button type="button" variant="outline" size="icon" onClick={() => onChange(null)} aria-label="Remover vínculo">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Opcional. Use quando este pagamento já estiver lançado no Financeiro.</p>
    </div>
  );
}