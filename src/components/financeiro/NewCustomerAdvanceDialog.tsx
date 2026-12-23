import { useId, useMemo, useState } from "react";
import { Loader2, Search, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useBankAccounts,
  useCreateCustomerAdvance,
  usePdvCustomers,
  type PdvCustomerOption,
} from "@/hooks/useCustomerAdvances";
import {
  PAYMENT_OPTIONS,
  buildCustomerKey,
  formatDoc,
  onlyDigits,
  parseMoneyInput,
  todayIso,
} from "@/lib/customer-advances";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyName?: string;
  /** Cliente já selecionado (ex.: aberto pela gaveta lateral do cliente). */
  initialCustomer?: PickedCustomer | null;
}

interface PickedCustomer {
  id: string | null;
  nome: string;
  doc: string;
}

const NO_ACCOUNT = "__none__";

export default function NewCustomerAdvanceDialog({
  open,
  onOpenChange,
  companyId,
  companyName,
  initialCustomer,
}: Props) {
  const uid = useId();
  const { data: customers = [], isLoading: loadingCustomers } = usePdvCustomers(companyId);
  const { data: accounts = [] } = useBankAccounts(companyId);
  const create = useCreateCustomerAdvance();

  const [picked, setPicked] = useState<PickedCustomer | null>(initialCustomer || null);
  const [search, setSearch] = useState(initialCustomer?.nome || "");
  const [docAvulso, setDocAvulso] = useState(initialCustomer?.doc || "");
  const [showList, setShowList] = useState(false);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(todayIso());
  const [forma, setForma] = useState("pix");
  const [contaId, setContaId] = useState(NO_ACCOUNT);
  const [observacao, setObservacao] = useState("");
  const [touched, setTouched] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = onlyDigits(search);
    const list = customers as PdvCustomerOption[];
    if (!q) return list.slice(0, 30);
    return list
      .filter((c) => {
        const nome = (c.nome || "").toLowerCase();
        const doc = (c.cpf_cnpj || "").toLowerCase();
        if (nome.includes(q) || doc.includes(q)) return true;
        return digits.length >= 3 && onlyDigits(c.cpf_cnpj).includes(digits);
      })
      .slice(0, 30);
  }, [customers, search]);

  const reset = () => {
    setPicked(initialCustomer || null);
    setSearch(initialCustomer?.nome || "");
    setDocAvulso(initialCustomer?.doc || "");
    setShowList(false);
    setValor("");
    setData(todayIso());
    setForma("pix");
    setContaId(NO_ACCOUNT);
    setObservacao("");
    setTouched(false);
  };

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const pickCustomer = (c: PdvCustomerOption) => {
    setPicked({ id: c.id, nome: c.nome, doc: c.cpf_cnpj || "" });
    setSearch(c.nome);
    setShowList(false);
  };

  const valorNumerico = parseMoneyInput(valor);
  const nomeFinal = (picked?.nome || search || "").trim();
  const docFinal = (picked?.doc || docAvulso || "").trim();
  const nomeError = !nomeFinal ? "Informe o cliente (nome ou selecione na lista)." : "";
  const valorError = valorNumerico <= 0 ? "Informe um valor maior que zero." : "";
  const dataError = !data ? "Informe a data do recebimento." : "";
  const hasError = !!nomeError || !!valorError || !!dataError;

  const handleSubmit = async () => {
    setTouched(true);
    if (hasError) return;
    try {
      await create.mutateAsync({
        company_id: companyId,
        customer_id: picked?.id || null,
        customer_key: buildCustomerKey(docFinal, nomeFinal),
        cliente_nome: nomeFinal,
        cliente_doc: docFinal || null,
        valor: valorNumerico,
        data_recebimento: data,
        forma_pagamento: forma || null,
        bank_account_id: contaId === NO_ACCOUNT ? null : contaId,
        observacao: observacao.trim() || null,
        status: "ativo",
      });
      toast.success("Adiantamento registrado com sucesso.");
      close(false);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível registrar o adiantamento.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo adiantamento de cliente</DialogTitle>
          <DialogDescription>
            Registre o valor recebido do cliente{companyName ? ` em ${companyName}` : ""}. O saldo fica disponível para
            abater títulos e vendas a prazo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Cliente */}
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-cliente`}>Cliente *</Label>
            {picked ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                    <UserCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    {picked.nome}
                  </p>
                  <p className="text-xs text-muted-foreground">{picked.doc ? formatDoc(picked.doc) : "Sem documento informado"}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => {
                    setPicked(null);
                    setSearch("");
                    setShowList(true);
                  }}
                  aria-label="Trocar cliente"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id={`${uid}-cliente`}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setShowList(true);
                  }}
                  onFocus={() => setShowList(true)}
                  placeholder="Buscar por nome ou CPF/CNPJ (ou digite um cliente avulso)"
                  className="pl-9"
                  autoComplete="off"
                />
                {showList && (
                  <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-lg">
                    {loadingCustomers ? (
                      <div className="flex items-center gap-2 px-2 py-3 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando clientes…
                      </div>
                    ) : filteredCustomers.length === 0 ? (
                      <div className="px-2 py-3 text-xs text-muted-foreground">
                        Nenhum cliente cadastrado encontrado. Continue digitando para usar um cliente avulso.
                      </div>
                    ) : (
                      filteredCustomers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => pickCustomer(c)}
                          className={cn(
                            "flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent",
                          )}
                        >
                          <span className="truncate text-sm text-foreground">{c.nome}</span>
                          {c.cpf_cnpj && <span className="text-xs text-muted-foreground">{formatDoc(c.cpf_cnpj)}</span>}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
            {!picked && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`${uid}-nome`} className="text-xs text-muted-foreground">
                    Nome do cliente avulso
                  </Label>
                  <Input
                    id={`${uid}-nome`}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Ex.: Agropecuária Silva Ltda"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${uid}-doc`} className="text-xs text-muted-foreground">
                    CPF/CNPJ (opcional)
                  </Label>
                  <Input
                    id={`${uid}-doc`}
                    value={docAvulso}
                    onChange={(e) => setDocAvulso(e.target.value)}
                    placeholder="00.000.000/0000-00"
                  />
                </div>
              </div>
            )}
            {touched && nomeError && <p className="text-xs text-destructive">{nomeError}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-valor`}>Valor do adiantamento (R$) *</Label>
              <Input
                id={`${uid}-valor`}
                inputMode="decimal"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                placeholder="0,00"
              />
              {touched && valorError && <p className="text-xs text-destructive">{valorError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-data`}>Data do recebimento *</Label>
              <Input id={`${uid}-data`} type="date" value={data} onChange={(e) => setData(e.target.value)} />
              {touched && dataError && <p className="text-xs text-destructive">{dataError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Forma de pagamento</Label>
              <Select value={forma} onValueChange={setForma}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_OPTIONS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Conta bancária</Label>
              <Select value={contaId} onValueChange={setContaId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a conta" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_ACCOUNT}>Não informar</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.banco} • {a.agencia ? `${a.agencia} / ` : ""}
                      {a.conta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-obs`}>Observações</Label>
            <Textarea
              id={`${uid}-obs`}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Detalhes comerciais, contrato, referência do pagamento…"
              rows={3}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => close(false)} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={create.isPending}>
            {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar adiantamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
