import { expectedPaymentCode, contractServicePrice, contractDiscount, contractServices, ContractForOrder } from "@/lib/lavajato-rules";
import { toDbPaymentMethod } from "@/lib/payment-methods";
import LavaJatoContractSelect from "@/components/lavajato/LavaJatoContractSelect";
import { useLavaJatoPaymentMethods } from "@/hooks/useLavaJatoApp";
import { useId, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Search, Car, Plus, Check, UserPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  useLavaJatoVehicles, useLavaJatoDrivers, useLavaJatoServices, useLavaJatoAddons,
  useLavaJatoCustomers, useCreateOrder, useLavaJatoOrders, normalizePlaca, formatPlaca, formatOrderNumber,
} from "@/hooks/useLavaJato";
import { useQueryClient } from "@tanstack/react-query";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

interface Props { companyId: string }

export default function LavaJatoPDV({ companyId }: Props) {
  const qc = useQueryClient();
  const expectedPaymentId = useId();
  const [placa, setPlaca] = useState("");
  const [busca, setBusca] = useState("");
  const { data: vehicles = [] } = useLavaJatoVehicles(companyId);
  const { data: drivers = [] } = useLavaJatoDrivers(companyId);
  const { data: services = [] } = useLavaJatoServices(companyId);
  const { data: addons = [] } = useLavaJatoAddons(companyId);
  const { data: customers = [] } = useLavaJatoCustomers(companyId);
  const { data: orders = [] } = useLavaJatoOrders(companyId);
  const createOrder = useCreateOrder(companyId);

  const [selectedVehicle, setSelectedVehicle] = useState<any>(null);
  const [novoVeiculo, setNovoVeiculo] = useState({ placa: "", marca: "", modelo: "", cor: "", tipo: "carro", customer_id: "", responsavel: "", telefone: "" });
  const [novoCliente, setNovoCliente] = useState({ nome: "", telefone: "", cpf_cnpj: "" });
  const [mostrarNovoCliente, setMostrarNovoCliente] = useState(false);

  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [driverId, setDriverId] = useState("");
  const [descontoTipo, setDescontoTipo] = useState("valor");
  const [descontoValor, setDescontoValor] = useState("");
  const [km, setKm] = useState("");
  const [combustivel, setCombustivel] = useState("");
  const { data: formas = [] } = useLavaJatoPaymentMethods(companyId);
  const [expectedMethod, setExpectedMethod] = useState("");
  const [contract, setContract] = useState<ContractForOrder | null>(null);
  const fiadoOption = formas.find((f) => toDbPaymentMethod(f.value) === "fiado");
  const priceOf = (s: any) => contractServicePrice(contract, s.service_catalog_id, Number(s.preco || 0));
  const [obs, setObs] = useState("");

  const placaNorm = normalizePlaca(busca || placa);
  const encontrado = useMemo(
    () => vehicles.find((v: any) => normalizePlaca(v.placa) === placaNorm),
    [vehicles, placaNorm],
  );
  const veiculo = selectedVehicle || encontrado;

  const ultimaLavagem = useMemo(
    () => orders.find((o: any) => o.vehicle_id && veiculo && o.vehicle_id === veiculo.id),
    [orders, veiculo],
  );

  // Com contrato, só entram os serviços previstos nele (quando o contrato lista serviços).
  const fromContract = contractServices(contract, services);
  const offered = fromContract.length > 0 ? fromContract : services.filter((s: any) => s.ativo);
  const selectedServices = offered.filter((s: any) => serviceIds.includes(s.id));
  const selectedAddons = addons.filter((a: any) => addonIds.includes(a.id));
  const subtotal =
    selectedServices.reduce((s: number, x: any) => s + priceOf(x), 0) +
    selectedAddons.reduce((s: number, x: any) => s + Number(x.preco || 0), 0);
  const descNum = Number(String(descontoValor).replace(",", ".")) || 0;
  const contractDisc = contractDiscount(contract, subtotal);
  const desconto = Math.round(((descontoTipo === "percentual" ? (subtotal * descNum) / 100 : descNum) + contractDisc) * 100) / 100;
  const total = Math.max(0, subtotal - desconto);

  const cadastrarVeiculo = async () => {
    const p = normalizePlaca(novoVeiculo.placa || placa || busca);
    if (!p) return toast.error("Informe a placa");
    let customerId = novoVeiculo.customer_id || null;

    if (mostrarNovoCliente && novoCliente.nome.trim()) {
      const { data, error } = await (supabase as any)
        .from("pdv_customers")
        .insert({ company_id: companyId, nome: novoCliente.nome.trim(), telefone: novoCliente.telefone || null, cpf_cnpj: novoCliente.cpf_cnpj || null })
        .select("id")
        .single();
      if (error) return toast.error(error.message);
      customerId = data.id;
      qc.invalidateQueries({ queryKey: ["lavajato-customers", companyId] });
    }

    const { data, error } = await (supabase as any)
      .from("lavajato_vehicles")
      .insert({
        company_id: companyId,
        placa: formatPlaca(p),
        marca: novoVeiculo.marca || null,
        modelo: novoVeiculo.modelo || null,
        cor: novoVeiculo.cor || null,
        tipo: novoVeiculo.tipo,
        customer_id: customerId,
        responsavel: novoVeiculo.responsavel || null,
        telefone: novoVeiculo.telefone || null,
      })
      .select("*")
      .single();
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["lavajato-vehicles", companyId] });
    setSelectedVehicle(data);
    setBusca(formatPlaca(p));
    setMostrarNovoCliente(false);
    toast.success("Veículo cadastrado!");
  };

  const abrirOrdem = async () => {
    if (!veiculo) return toast.error("Selecione ou cadastre o veículo");
    if (!selectedServices.length) return toast.error("Selecione ao menos um serviço");
    const expected = formas.find((f) => f.value === expectedMethod);
    if (!expected) {
      const field = document.getElementById(expectedPaymentId);
      field?.scrollIntoView({ block: "center" });
      field?.focus({ preventScroll: true });
      return toast.error("Informe a forma de pagamento prevista.");
    }
    const cliente = customers.find((c: any) => c.id === veiculo.customer_id);
    await createOrder.mutateAsync({
      vehicle_id: veiculo.id,
      customer_id: veiculo.customer_id || null,
      cliente_nome: cliente?.nome || veiculo.responsavel || null,
      placa: veiculo.placa,
      driver_id: driverId || null,
      contract_id: contract?.id || null,
      forma_pagamento_prevista: expectedPaymentCode(expected.value),
      forma_pagamento_prevista_label: expected.label,
      revenue_generating: expected.gera_receita !== false,
      quilometragem: km ? Number(km) : null,
      combustivel: combustivel || null,
      observacoes: obs || null,
      // Com contrato, o desconto combinado entra somado em valor — é assim que o banco o recalcula na troca de serviço.
      desconto_tipo: contract ? "valor" : descontoTipo,
      desconto_valor: contract ? desconto : descNum,
      subtotal,
      total,
      items: [
        ...selectedServices.map((s: any) => ({
          tipo: "servico", service_id: s.id, product_id: s.product_id || null,
          nome: s.nome, quantidade: 1, preco_unitario: priceOf(s), total: priceOf(s),
        })),
        ...selectedAddons.map((a: any) => ({
          tipo: "adicional", addon_id: a.id, product_id: a.product_id || null,
          nome: a.nome, quantidade: 1, preco_unitario: Number(a.preco || 0), total: Number(a.preco || 0),
        })),
      ],
    });
    setExpectedMethod(""); setContract(null);
    setServiceIds([]); setAddonIds([]); setDescontoValor(""); setKm(""); setCombustivel(""); setObs("");
    setSelectedVehicle(null); setBusca(""); setPlaca("");
  };

  const toggle = (arr: string[], set: (v: string[]) => void, id: string) =>
    set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Car className="h-4 w-4" /> Identificação do veículo</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value.toUpperCase())}
                placeholder="DIGITE A PLACA"
                className="pl-11 h-16 text-2xl font-mono tracking-widest uppercase"
              />
            </div>

            {placaNorm.length >= 3 && veiculo && (
              <div className="rounded-lg border p-4 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-lg font-mono">{veiculo.placa}</p>
                  <Badge variant="secondary">{veiculo.tipo}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {[veiculo.marca, veiculo.modelo, veiculo.cor].filter(Boolean).join(" • ") || "Sem detalhes"}
                </p>
                <p className="text-sm">
                  Cliente: <strong>{customers.find((c: any) => c.id === veiculo.customer_id)?.nome || veiculo.responsavel || "—"}</strong>
                </p>
                {ultimaLavagem && (
                  <p className="text-xs text-muted-foreground">
                    Última lavagem: {formatOrderNumber(ultimaLavagem.numero)} em{" "}
                    {new Date(ultimaLavagem.entrada_at).toLocaleDateString("pt-BR")}
                  </p>
                )}
                {veiculo.observacoes && <p className="text-xs text-amber-600">Obs.: {veiculo.observacoes}</p>}
              </div>
            )}

            {placaNorm.length >= 3 && !veiculo && (
              <div className="rounded-lg border border-dashed p-4 space-y-3">
                <p className="text-sm text-muted-foreground">Veículo não encontrado. Cadastre agora:</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div><Label>Placa</Label><Input value={novoVeiculo.placa || busca} onChange={(e) => setNovoVeiculo({ ...novoVeiculo, placa: e.target.value.toUpperCase() })} className="font-mono" /></div>
                  <div><Label>Marca</Label><Input value={novoVeiculo.marca} onChange={(e) => setNovoVeiculo({ ...novoVeiculo, marca: e.target.value })} /></div>
                  <div><Label>Modelo</Label><Input value={novoVeiculo.modelo} onChange={(e) => setNovoVeiculo({ ...novoVeiculo, modelo: e.target.value })} /></div>
                  <div><Label>Cor</Label><Input value={novoVeiculo.cor} onChange={(e) => setNovoVeiculo({ ...novoVeiculo, cor: e.target.value })} /></div>
                  <div>
                    <Label>Tipo</Label>
                    <Select value={novoVeiculo.tipo} onValueChange={(v) => setNovoVeiculo({ ...novoVeiculo, tipo: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["carro", "moto", "caminhonete", "van", "caminhão", "ônibus"].map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div><Label>Telefone</Label><Input value={novoVeiculo.telefone} onChange={(e) => setNovoVeiculo({ ...novoVeiculo, telefone: e.target.value })} /></div>
                </div>

                {!mostrarNovoCliente ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Label>Cliente</Label>
                      <Select value={novoVeiculo.customer_id} onValueChange={(v) => setNovoVeiculo({ ...novoVeiculo, customer_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Selecione um cliente já cadastrado" /></SelectTrigger>
                        <SelectContent>
                          {customers.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button variant="outline" onClick={() => setMostrarNovoCliente(true)}>
                      <UserPlus className="h-4 w-4 mr-1" /> Novo cliente
                    </Button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div><Label>Nome do cliente</Label><Input value={novoCliente.nome} onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })} /></div>
                    <div><Label>Telefone</Label><Input value={novoCliente.telefone} onChange={(e) => setNovoCliente({ ...novoCliente, telefone: e.target.value })} /></div>
                    <div><Label>CPF/CNPJ</Label><Input value={novoCliente.cpf_cnpj} onChange={(e) => setNovoCliente({ ...novoCliente, cpf_cnpj: e.target.value })} /></div>
                  </div>
                )}

                <Button onClick={cadastrarVeiculo}><Plus className="h-4 w-4 mr-1" /> Cadastrar veículo</Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">{fromContract.length > 0 ? "Serviços do contrato" : "Serviços"}</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {offered.length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum serviço cadastrado. Cadastre em "Cadastros".</p>
            )}
            {offered.map((s: any) => (
              <button
                key={s.id}
                onClick={() => toggle(serviceIds, setServiceIds, s.id)}
                className={`rounded-lg border p-3 text-left transition ${serviceIds.includes(s.id) ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{s.nome}</span>
                  {serviceIds.includes(s.id) && <Check className="h-4 w-4 text-primary" />}
                </div>
                <div className="text-sm text-muted-foreground">
                  {brl(priceOf(s))}{s.tempo_estimado_min ? ` • ${s.tempo_estimado_min} min` : ""}
                </div>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">Adicionais</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2">
            {addons.filter((a: any) => a.ativo).length === 0 && (
              <p className="text-sm text-muted-foreground">Nenhum adicional cadastrado.</p>
            )}
            {addons.filter((a: any) => a.ativo).map((a: any) => (
              <button
                key={a.id}
                onClick={() => toggle(addonIds, setAddonIds, a.id)}
                className={`rounded-lg border p-3 text-left transition ${addonIds.includes(a.id) ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{a.nome}</span>
                  {addonIds.includes(a.id) && <Check className="h-4 w-4 text-primary" />}
                </div>
                <div className="text-sm text-muted-foreground">{brl(Number(a.preco || 0))}</div>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="lg:sticky lg:top-4">
          <CardHeader className="pb-3"><CardTitle className="text-base">Abertura da ordem</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor={expectedPaymentId}>Forma de pagamento prevista *</Label><Select value={expectedMethod} onValueChange={(v) => { setExpectedMethod(v); if (toDbPaymentMethod(v) !== "fiado") setContract(null); }}><SelectTrigger id={expectedPaymentId}><SelectValue placeholder="Selecione antes de abrir a lavagem" /></SelectTrigger><SelectContent>{formas.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent></Select><p className="text-xs text-muted-foreground">O lavador será informado ao iniciar a lavagem.</p></div>
            <div>
              <Label>Motorista / operador</Label>
              <Select value={driverId} onValueChange={setDriverId}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {drivers.filter((d: any) => d.ativo).map((d: any) => <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Quilometragem</Label><Input value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ""))} /></div>
              <div>
                <Label>Combustível</Label>
                <Select value={combustivel} onValueChange={setCombustivel}>
                  <SelectTrigger><SelectValue placeholder="—" /></SelectTrigger>
                  <SelectContent>
                    {["Reserva", "1/4", "1/2", "3/4", "Cheio"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Desconto</Label>
                <Select value={descontoTipo} onValueChange={setDescontoTipo}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="valor">R$</SelectItem>
                    <SelectItem value="percentual">%</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Valor</Label><Input value={descontoValor} onChange={(e) => setDescontoValor(e.target.value)} placeholder="0" /></div>
            </div>
            <div><Label>Observações</Label><Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={2} /></div>

            {fiadoOption && <LavaJatoContractSelect id="contract-pdv" companyId={companyId} customerId={veiculo?.customer_id} value={contract} onChange={(c) => { setContract(c); if (c) setExpectedMethod(fiadoOption.value); }} />}
            <Separator />
            <div className="space-y-1 text-sm">
              {selectedServices.map((i: any) => (
                <div key={i.id} className="flex justify-between">
                  <span className="truncate mr-2">{i.nome}</span>
                  <span>{brl(priceOf(i))}</span>
                </div>
              ))}
              {selectedAddons.map((i: any) => (
                <div key={i.id} className="flex justify-between">
                  <span className="truncate mr-2">{i.nome}</span>
                  <span>{brl(Number(i.preco || 0))}</span>
                </div>
              ))}
              <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{brl(subtotal)}</span></div>
              {desconto > 0 && <div className="flex justify-between text-muted-foreground"><span>{contractDisc > 0 ? "Desconto (inclui contrato)" : "Desconto"}</span><span>-{brl(desconto)}</span></div>}
              <div className="flex justify-between text-lg font-semibold"><span>Total</span><span>{brl(total)}</span></div>
            </div>

            <Button className="w-full h-11" onClick={abrirOrdem} disabled={createOrder.isPending}>
              Registrar entrada e abrir ordem
            </Button>
            {(serviceIds.length > 0 || addonIds.length > 0) && (
              <Button variant="ghost" className="w-full" onClick={() => { setServiceIds([]); setAddonIds([]); }}>
                <Trash2 className="h-4 w-4 mr-1" /> Limpar seleção
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
