import { useEffect } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLavaJatoCustomerContracts } from "@/hooks/useLavaJatoContracts";
import { ContractForOrder } from "@/lib/lavajato-rules";

interface Props {
  id: string;
  companyId: string;
  customerId?: string | null;
  value: ContractForOrder | null;
  onChange: (contract: ContractForOrder | null) => void;
  triggerClassName?: string;
  labelClassName?: string;
}

/** Contract picker shown when opening a wash; renders nothing when the customer has no usable contract. */
export default function LavaJatoContractSelect({ id, companyId, customerId, value, onChange, triggerClassName, labelClassName }: Props) {
  const { data: contracts = [], isSuccess } = useLavaJatoCustomerContracts(companyId, customerId);

  useEffect(() => {
    // Trocar de cliente/veículo não pode levar o contrato do cliente anterior.
    if (value && (!customerId || (isSuccess && !contracts.some((c) => c.id === value.id)))) onChange(null);
  }, [value, customerId, isSuccess, contracts, onChange]);

  if (!customerId || contracts.length === 0) return null;
  const discount = Number(value?.service_discount_value) || 0;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={labelClassName}>Contrato / convênio</Label>
      <Select value={value?.id || "sem_contrato"} onValueChange={(v) => onChange(contracts.find((c) => c.id === v) || null)}>
        <SelectTrigger id={id} className={triggerClassName}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="sem_contrato">Sem contrato</SelectItem>
          {contracts.map((c) => <SelectItem key={c.id} value={c.id}>{c.contract_number} · {c.title}</SelectItem>)}
        </SelectContent>
      </Select>
      {value && (
        <p className="text-xs text-muted-foreground">
          Lavagem A Prazo pelo contrato · recebimento em {Number(value.payment_term_days) || 0} dia(s)
          {value.service_discount_type === "percentual" && discount > 0 ? ` · desconto de ${discount}%` : ""}
          {value.service_discount_type === "valor" && discount > 0 ? ` · desconto de ${discount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : ""}
        </p>
      )}
    </div>
  );
}
