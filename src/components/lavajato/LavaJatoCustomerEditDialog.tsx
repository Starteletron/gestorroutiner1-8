import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, UserRound, Car } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LavaJatoOrder, formatPlaca, normalizePlaca } from "@/hooks/useLavaJato";
import { TIPOS_VEICULO, isPlacaValida } from "@/components/cliente/CustomerVehiclesTab";

const db = supabase as any;

interface Props {
  order: LavaJatoOrder | null;
  open: boolean;
  onClose: () => void;
}

interface CustomerForm {
  nome: string;
  cpf_cnpj: string;
  telefone: string;
  email: string;
  endereco_cep: string;
  endereco_rua: string;
  endereco_numero: string;
  endereco_complemento: string;
  endereco_bairro: string;
  endereco_cidade: string;
  endereco_uf: string;
  observacoes: string;
}

interface VehicleForm {
  placa: string;
  marca: string;
  modelo: string;
  cor: string;
  ano: string;
  tipo: string;
}

const emptyCustomer: CustomerForm = {
  nome: "", cpf_cnpj: "", telefone: "", email: "", endereco_cep: "", endereco_rua: "",
  endereco_numero: "", endereco_complemento: "", endereco_bairro: "", endereco_cidade: "",
  endereco_uf: "", observacoes: "",
};

const emptyVehicle: VehicleForm = { placa: "", marca: "", modelo: "", cor: "", ano: "", tipo: "carro" };

/** Edita os dados do cliente e do veículo vinculados a uma lavagem em andamento. */
export default function LavaJatoCustomerEditDialog({ order, open, onClose }: Props) {
  const qc = useQueryClient();
  const companyId = order?.company_id;
  const customerId = order?.customer_id || null;
  const vehicleId = order?.vehicle_id || null;

  const [customer, setCustomer] = useState<CustomerForm>(emptyCustomer);
  const [vehicle, setVehicle] = useState<VehicleForm>(emptyVehicle);
  const [tab, setTab] = useState("cliente");

  const { data: customerRow, isLoading: loadingCustomer } = useQuery({
    queryKey: ["lavajato-order-customer", customerId],
    enabled: open && !!customerId,
    queryFn: async () => {
      const { data, error } = await db.from("pdv_customers").select("*").eq("id", customerId).maybeSingle();
      if (error) throw error;
      return data as any;
    },
  });

  const { data: vehicleRow, isLoading: loadingVehicle } = useQuery({
    queryKey: ["lavajato-order-vehicle", vehicleId],
    enabled: open && !!vehicleId,
    queryFn: async () => {
      const { data, error } = await db.from("lavajato_vehicles").select("*").eq("id", vehicleId).maybeSingle();
      if (error) throw error;
      return data as any;
    },
  });

  useEffect(() => {
    if (!open) return;
    setTab("cliente");
    if (customerRow) {
      setCustomer({
        nome: customerRow.nome || "",
        cpf_cnpj: customerRow.cpf_cnpj || "",
        telefone: customerRow.telefone || "",
        email: customerRow.email || "",
        endereco_cep: customerRow.endereco_cep || "",
        endereco_rua: customerRow.endereco_rua || "",
        endereco_numero: customerRow.endereco_numero || "",
        endereco_complemento: customerRow.endereco_complemento || "",
        endereco_bairro: customerRow.endereco_bairro || "",
        endereco_cidade: customerRow.endereco_cidade || "",
        endereco_uf: customerRow.endereco_uf || "",
        observacoes: customerRow.observacoes || "",
      });
    } else if (open && !customerId) {
      setCustomer({ ...emptyCustomer, nome: order?.cliente_nome || "" });
    }
  }, [open, customerRow, customerId, order?.cliente_nome]);

  useEffect(() => {
    if (!open) return;
    if (vehicleRow) {
      setVehicle({
        placa: vehicleRow.placa || "",
        marca: vehicleRow.marca || "",
        modelo: vehicleRow.modelo || "",
        cor: vehicleRow.cor || "",
        ano: vehicleRow.ano ? String(vehicleRow.ano) : "",
        tipo: vehicleRow.tipo || "carro",
      });
    } else if (open && !vehicleId) {
      setVehicle({ ...emptyVehicle, placa: order?.placa || "" });
    }
  }, [open, vehicleRow, vehicleId, order?.placa]);

  const save = useMutation({
    mutationFn: async () => {
      if (!order) throw new Error("Lavagem não encontrada");
      const nome = customer.nome.trim();
      if (!nome) throw new Error("Informe o nome do cliente.");

      const customerPayload = {
        nome,
        cpf_cnpj: customer.cpf_cnpj.trim() || null,
        telefone: customer.telefone.trim() || null,
        email: customer.email.trim() || null,
        endereco_cep: customer.endereco_cep.trim() || null,
        endereco_rua: customer.endereco_rua.trim() || null,
        endereco_numero: customer.endereco_numero.trim() || null,
        endereco_complemento: customer.endereco_complemento.trim() || null,
        endereco_bairro: customer.endereco_bairro.trim() || null,
        endereco_cidade: customer.endereco_cidade.trim() || null,
        endereco_uf: customer.endereco_uf.trim().toUpperCase() || null,
        observacoes: customer.observacoes.trim() || null,
      };

      let finalCustomerId = customerId;
      if (finalCustomerId) {
        const { error } = await db.from("pdv_customers").update(customerPayload).eq("id", finalCustomerId);
        if (error) throw error;
      } else {
        const { data: created, error } = await db
          .from("pdv_customers")
          .insert({ ...customerPayload, company_id: order.company_id, ativo: true })
          .select("id")
          .single();
        if (error) throw error;
        finalCustomerId = created?.id || null;
      }

      const placaRaw = normalizePlaca(vehicle.placa);
      let finalVehicleId = vehicleId;
      if (placaRaw) {
        if (!isPlacaValida(placaRaw)) throw new Error("Placa inválida. Use o formato ABC1234 ou ABC1D23.");
        const placaFormatada = formatPlaca(placaRaw);
        const { data: existing, error: checkError } = await db
          .from("lavajato_vehicles")
          .select("id")
          .eq("company_id", order.company_id)
          .ilike("placa", placaFormatada);
        if (checkError) throw checkError;
        const conflito = (existing || []).find((v: any) => v.id !== vehicleId);
        if (conflito) throw new Error("Já existe um veículo com esta placa nesta empresa.");

        const vehiclePayload = {
          company_id: order.company_id,
          customer_id: finalCustomerId,
          placa: placaFormatada,
          marca: vehicle.marca.trim() || null,
          modelo: vehicle.modelo.trim() || null,
          cor: vehicle.cor.trim() || null,
          ano: vehicle.ano ? Number(vehicle.ano) : null,
          tipo: vehicle.tipo || "carro",
        };
        if (finalVehicleId) {
          const { error } = await db.from("lavajato_vehicles").update(vehiclePayload).eq("id", finalVehicleId);
          if (error) throw error;
        } else {
          const { data: createdVehicle, error } = await db
            .from("lavajato_vehicles")
            .insert(vehiclePayload)
            .select("id")
            .single();
          if (error) throw error;
          finalVehicleId = createdVehicle?.id || null;
        }
      }

      const orderPatch: Record<string, any> = { cliente_nome: nome };
      if (finalCustomerId && finalCustomerId !== order.customer_id) orderPatch.customer_id = finalCustomerId;
      if (finalVehicleId && finalVehicleId !== order.vehicle_id) orderPatch.vehicle_id = finalVehicleId;
      if (placaRaw) orderPatch.placa = formatPlaca(placaRaw);
      const { error: orderError } = await db.from("lavajato_orders").update(orderPatch).eq("id", order.id);
      if (orderError) throw orderError;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lavajato-orders", companyId] });
      qc.invalidateQueries({ queryKey: ["lavajato-vehicles", companyId] });
      qc.invalidateQueries({ queryKey: ["lavajato-customers", companyId] });
      qc.invalidateQueries({ queryKey: ["lavajato-order-customer"] });
      qc.invalidateQueries({ queryKey: ["lavajato-order-vehicle"] });
      qc.invalidateQueries({ queryKey: ["customer-vehicles"] });
      toast.success("Dados do cliente atualizados!");
      onClose();
    },
    onError: (e: any) => toast.error(e?.message || "Não foi possível salvar os dados do cliente"),
  });

  const setC = (patch: Partial<CustomerForm>) => setCustomer((prev) => ({ ...prev, ...patch }));
  const setV = (patch: Partial<VehicleForm>) => setVehicle((prev) => ({ ...prev, ...patch }));
  const loading = loadingCustomer || loadingVehicle;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !save.isPending) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar dados do cliente</DialogTitle>
          <DialogDescription>
            {order ? `Lavagem ${order.placa || order.cliente_nome || ""} — altere os dados do cliente e do veículo sem sair da lavagem.` : ""}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando dados...
          </div>
        ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="cliente"><UserRound className="mr-1.5 h-4 w-4" />Cliente</TabsTrigger>
              <TabsTrigger value="veiculo"><Car className="mr-1.5 h-4 w-4" />Veículo</TabsTrigger>
            </TabsList>

            <TabsContent value="cliente" className="mt-3 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="lj-edit-nome">Nome do cliente *</Label>
                <Input id="lj-edit-nome" value={customer.nome} onChange={(e) => setC({ nome: e.target.value })} disabled={save.isPending} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-doc">CPF / CNPJ</Label>
                  <Input id="lj-edit-doc" value={customer.cpf_cnpj} onChange={(e) => setC({ cpf_cnpj: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-tel">Telefone</Label>
                  <Input id="lj-edit-tel" value={customer.telefone} onChange={(e) => setC({ telefone: e.target.value })} disabled={save.isPending} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lj-edit-email">E-mail</Label>
                <Input id="lj-edit-email" type="email" value={customer.email} onChange={(e) => setC({ email: e.target.value })} disabled={save.isPending} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-cep">CEP</Label>
                  <Input id="lj-edit-cep" value={customer.endereco_cep} onChange={(e) => setC({ endereco_cep: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="lj-edit-rua">Logradouro</Label>
                  <Input id="lj-edit-rua" value={customer.endereco_rua} onChange={(e) => setC({ endereco_rua: e.target.value })} disabled={save.isPending} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-num">Número</Label>
                  <Input id="lj-edit-num" value={customer.endereco_numero} onChange={(e) => setC({ endereco_numero: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-bairro">Bairro</Label>
                  <Input id="lj-edit-bairro" value={customer.endereco_bairro} onChange={(e) => setC({ endereco_bairro: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-comp">Complemento</Label>
                  <Input id="lj-edit-comp" value={customer.endereco_complemento} onChange={(e) => setC({ endereco_complemento: e.target.value })} disabled={save.isPending} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-[1fr_90px]">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-cidade">Cidade</Label>
                  <Input id="lj-edit-cidade" value={customer.endereco_cidade} onChange={(e) => setC({ endereco_cidade: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-uf">UF</Label>
                  <Input id="lj-edit-uf" maxLength={2} value={customer.endereco_uf} onChange={(e) => setC({ endereco_uf: e.target.value.toUpperCase() })} disabled={save.isPending} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lj-edit-obs">Observações</Label>
                <Textarea id="lj-edit-obs" rows={2} value={customer.observacoes} onChange={(e) => setC({ observacoes: e.target.value })} disabled={save.isPending} />
              </div>
            </TabsContent>

            <TabsContent value="veiculo" className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-placa">Placa</Label>
                  <Input id="lj-edit-placa" value={vehicle.placa} onChange={(e) => setV({ placa: e.target.value.toUpperCase() })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-tipo">Tipo</Label>
                  <Select value={vehicle.tipo} onValueChange={(v) => setV({ tipo: v })} disabled={save.isPending}>
                    <SelectTrigger id="lj-edit-tipo"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TIPOS_VEICULO.map((t) => <SelectItem key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-marca">Marca</Label>
                  <Input id="lj-edit-marca" value={vehicle.marca} onChange={(e) => setV({ marca: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-modelo">Modelo</Label>
                  <Input id="lj-edit-modelo" value={vehicle.modelo} onChange={(e) => setV({ modelo: e.target.value })} disabled={save.isPending} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-cor">Cor</Label>
                  <Input id="lj-edit-cor" value={vehicle.cor} onChange={(e) => setV({ cor: e.target.value })} disabled={save.isPending} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lj-edit-ano">Ano</Label>
                  <Input id="lj-edit-ano" type="number" inputMode="numeric" value={vehicle.ano} onChange={(e) => setV({ ano: e.target.value })} disabled={save.isPending} />
                </div>
              </div>
            </TabsContent>
          </Tabs>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={save.isPending} onClick={onClose}>Cancelar</Button>
          <Button disabled={save.isPending || loading} onClick={() => save.mutate()}>
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {save.isPending ? "Salvando..." : "Salvar alterações"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
