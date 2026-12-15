import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, User, Briefcase } from "lucide-react";
import {
  useLavaJatoVehicles, useLavaJatoDrivers, useLavaJatoServices, useLavaJatoAddons,
  useLavaJatoCustomers, useLavaJatoOrders, useLavaJatoCrud, formatPlaca,
} from "@/hooks/useLavaJato";
import CustomerVehiclesTab from "@/components/cliente/CustomerVehiclesTab";
import ServicePicker from "@/components/shared/ServicePicker";


const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function LavaJatoCadastros({ companyId, section = "servicos" }: { companyId: string; section?: "servicos" | "adicionais" | "veiculos" | "clientes" }) {
  return (
    <Tabs value={section} className="space-y-4">
      <TabsList className="hidden">
        <TabsTrigger value="servicos">Serviços</TabsTrigger>
        <TabsTrigger value="adicionais">Adicionais</TabsTrigger>
        <TabsTrigger value="veiculos">Veículos</TabsTrigger>
        <TabsTrigger value="clientes">Clientes</TabsTrigger>
      </TabsList>
      <TabsContent value="servicos"><ServicosTab companyId={companyId} /></TabsContent>
      <TabsContent value="adicionais"><AdicionaisTab companyId={companyId} /></TabsContent>
      <TabsContent value="veiculos"><VeiculosTab companyId={companyId} /></TabsContent>
      <TabsContent value="clientes"><ClientesTab companyId={companyId} /></TabsContent>
    </Tabs>
  );
}

/* -------------------------------- Clientes ------------------------------- */
function ClientesTab({ companyId }: { companyId: string }) {
  const [search, setSearch] = useState("");
  const [openCustomerId, setOpenCustomerId] = useState<string | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<any | null>(null);
  const { data: customers = [] } = useLavaJatoCustomers(companyId);
  const { data: vehicles = [] } = useLavaJatoVehicles(companyId);
  const { data: orders = [] } = useLavaJatoOrders(companyId);
  const { save: customerSave } = useLavaJatoCrud("pdv_customers", companyId, "lavajato-customers");

  const deleteCustomer = async () => {
    if (!customerToDelete?.id) return;
    await customerSave.mutateAsync({ id: customerToDelete.id, ativo: false });
    setCustomerToDelete(null);
  };

  const term = search.trim().toLowerCase();
  const rows = (customers as any[])
    .map((c) => {
      const carros = (vehicles as any[]).filter((v) => v.customer_id === c.id);
      const lavagens = (orders as any[]).filter(
        (o) => o.customer_id === c.id || carros.some((v) => v.id === o.vehicle_id),
      ).length;
      return { ...c, carros, lavagens };
    })
    .filter((c) =>
      !term ||
      String(c.nome || "").toLowerCase().includes(term) ||
      String(c.telefone || "").includes(term) ||
      c.carros.some((v: any) => String(v.placa || "").toLowerCase().includes(term)),
    );

  return (
    <Card>
      <CardHeader className="space-y-3">
        <CardTitle className="text-base">Clientes do lava-jato</CardTitle>
        <Input placeholder="Buscar por nome, telefone ou placa..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhum cliente encontrado. Cadastre clientes no módulo Clientes.
          </p>
        )}
        {rows.map((c: any) => (
          <div key={c.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium truncate">{c.nome}</p>
                <p className="text-sm text-muted-foreground truncate">
                  {[c.telefone, c.cpf_cnpj].filter(Boolean).join(" • ") || "Sem contato"}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="secondary">{c.lavagens} lavagens</Badge>
                <Button size="sm" variant="outline" onClick={() => setOpenCustomerId(c.id)}>
                  <Plus className="h-4 w-4 mr-1" /> Carros
                </Button>
                 <Button
                   size="icon"
                   variant="ghost"
                   className="text-destructive"
                   onClick={() => setCustomerToDelete(c)}
                   aria-label={`Excluir ${c.nome}`}
                 >
                   <Trash2 className="h-4 w-4" />
                 </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.carros.length === 0 && <span className="text-xs text-muted-foreground">Nenhum carro cadastrado</span>}
              {c.carros.map((v: any) => (
                <Badge key={v.id} variant="outline" className="font-mono">
                  {formatPlaca(v.placa)}
                  {v.modelo ? ` · ${v.modelo}` : ""}
                </Badge>
              ))}
            </div>
          </div>
        ))}
      </CardContent>

      <Dialog open={!!openCustomerId} onOpenChange={(o) => !o && setOpenCustomerId(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Carros do cliente</DialogTitle>
          </DialogHeader>
          {openCustomerId && <CustomerVehiclesTab companyId={companyId} customerId={openCustomerId} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!customerToDelete} onOpenChange={(open) => !open && setCustomerToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              {customerToDelete?.nome} será removido da lista. As lavagens e os registros anteriores serão preservados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={customerSave.isPending}
              onClick={(event) => {
                event.preventDefault();
                void deleteCustomer();
              }}
            >
              {customerSave.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}


/* -------------------------------- Serviços ------------------------------- */
function ServicosTab({ companyId }: { companyId: string }) {
  const { data: items = [] } = useLavaJatoServices(companyId);
  const { save, remove } = useLavaJatoCrud("lavajato_services", companyId, "lavajato-services");
  const [open, setOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [form, setForm] = useState<any>({ nome: "", descricao: "", preco: "", tempo_estimado_min: "", ativo: true });

  const importFromCatalog = async (s: any) => {
    await save.mutateAsync({
      nome: s.name,
      descricao: s.default_description ?? null,
      preco: Number(s.default_price ?? s.suggested_amount ?? 0),
      tempo_estimado_min: s.estimated_minutes ?? null,
      service_catalog_id: s.id,
      ativo: true,
    } as any);
    setCatalogOpen(false);
  };

  const submit = async () => {
    await save.mutateAsync({
      ...form,
      preco: Number(String(form.preco).replace(",", ".")) || 0,
      tempo_estimado_min: form.tempo_estimado_min ? Number(form.tempo_estimado_min) : null,
    });
    setOpen(false);
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Serviços do lava-jato</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setCatalogOpen(true)}>
            <Briefcase className="h-4 w-4 mr-1" /> Do catálogo
          </Button>
          <Button size="sm" onClick={() => { setForm({ nome: "", descricao: "", preco: "", tempo_estimado_min: "", ativo: true }); setOpen(true); }}>
            <Plus className="h-4 w-4 mr-1" /> Novo
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Nenhum serviço cadastrado.</p>}
        {items.map((s: any) => (
          <div key={s.id} className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">{s.nome} {!s.ativo && <Badge variant="secondary" className="ml-2">Inativo</Badge>}</p>
              <p className="text-sm text-muted-foreground">
                {brl(s.preco)}{s.tempo_estimado_min ? ` • ${s.tempo_estimado_min} min` : ""}{s.descricao ? ` • ${s.descricao}` : ""}
              </p>
            </div>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" onClick={() => { setForm({ ...s }); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove.mutate(s.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
      </CardContent>

      <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Importar serviço do catálogo</DialogTitle></DialogHeader>
          <ServicePicker companyId={companyId} moduleKey="lavajato" onSelect={importFromCatalog} />
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form.id ? "Editar serviço" : "Novo serviço"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div><Label>Descrição</Label><Textarea rows={2} value={form.descricao || ""} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Preço (R$)</Label><Input value={form.preco} onChange={(e) => setForm({ ...form, preco: e.target.value })} /></div>
              <div><Label>Tempo estimado (min)</Label><Input value={form.tempo_estimado_min || ""} onChange={(e) => setForm({ ...form, tempo_estimado_min: e.target.value.replace(/\D/g, "") })} /></div>
            </div>
            <div className="flex items-center gap-2"><Switch checked={!!form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} /><Label>Ativo</Label></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={submit} disabled={!form.nome?.trim()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ------------------------------- Adicionais ------------------------------ */
function AdicionaisTab({ companyId }: { companyId: string }) {
  const { data: items = [] } = useLavaJatoAddons(companyId);
  const { save, remove } = useLavaJatoCrud("lavajato_addons", companyId, "lavajato-addons");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ nome: "", descricao: "", preco: "", ativo: true });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Adicionais</CardTitle>
        <Button size="sm" onClick={() => { setForm({ nome: "", descricao: "", preco: "", ativo: true }); setOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> Novo
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Nenhum adicional cadastrado.</p>}
        {items.map((a: any) => (
          <div key={a.id} className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">
                {a.nome}
                {a.service_catalog_id && <Badge variant="outline" className="ml-2">Do catálogo</Badge>}
                {!a.ativo && <Badge variant="secondary" className="ml-2">Inativo</Badge>}
              </p>
              <p className="text-sm text-muted-foreground">{brl(a.preco)}{a.descricao ? ` • ${a.descricao}` : ""}</p>
            </div>
            <div className="flex gap-1">
              {!a.service_catalog_id && (
                <>
                  <Button size="icon" variant="ghost" onClick={() => { setForm({ ...a }); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove.mutate(a.id)}><Trash2 className="h-4 w-4" /></Button>
                </>
              )}
            </div>
          </div>
        ))}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form.id ? "Editar adicional" : "Novo adicional"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div><Label>Descrição</Label><Textarea rows={2} value={form.descricao || ""} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
            <div><Label>Preço (R$)</Label><Input value={form.preco} onChange={(e) => setForm({ ...form, preco: e.target.value })} /></div>
            <div className="flex items-center gap-2"><Switch checked={!!form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} /><Label>Ativo</Label></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              onClick={async () => { await save.mutateAsync({ ...form, preco: Number(String(form.preco).replace(",", ".")) || 0 }); setOpen(false); }}
              disabled={!form.nome?.trim()}
            >Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* -------------------------------- Veículos ------------------------------- */
function VeiculosTab({ companyId }: { companyId: string }) {
  const { data: items = [] } = useLavaJatoVehicles(companyId);
  const { data: customers = [] } = useLavaJatoCustomers(companyId);
  const { data: orders = [] } = useLavaJatoOrders(companyId);
  const { save, remove } = useLavaJatoCrud("lavajato_vehicles", companyId, "lavajato-vehicles");
  const [open, setOpen] = useState(false);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<any>({ placa: "", marca: "", modelo: "", cor: "", ano: "", tipo: "carro", customer_id: "", responsavel: "", telefone: "", observacoes: "" });

  const rows = (items as any[]).map((v) => {
    const cliente = (customers as any[]).find((c) => c.id === v.customer_id) || null;
    const lavagens = (orders as any[]).filter((o) => o.vehicle_id === v.id).length;
    return { ...v, cliente, lavagens };
  });

  const term = busca.trim().toLowerCase();
  const filtered = rows.filter((v: any) =>
    !term ||
    [v.placa, v.marca, v.modelo, v.responsavel, v.cliente?.nome, v.cliente?.telefone, v.telefone]
      .filter(Boolean).join(" ").toLowerCase().includes(term),
  );

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Veículos <span className="text-muted-foreground font-normal">({items.length})</span></CardTitle>
        <Button size="sm" onClick={() => { setForm({ placa: "", marca: "", modelo: "", cor: "", ano: "", tipo: "carro", customer_id: "", responsavel: "", telefone: "", observacoes: "" }); setOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> Novo
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        <Input placeholder="Buscar por placa, modelo, cliente ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {filtered.length === 0 && <p className="text-sm text-muted-foreground">Nenhum veículo encontrado.</p>}
        {filtered.map((v: any) => (
          <div key={v.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-semibold tracking-wider">{formatPlaca(v.placa || "")}</span>
                <Badge variant="secondary">{v.tipo || "carro"}</Badge>
                <Badge variant="outline">{v.lavagens} lavagem(ns)</Badge>
              </div>
              <p className="text-sm text-muted-foreground truncate">
                {[v.marca, v.modelo, v.cor, v.ano].filter(Boolean).join(" • ") || "Sem dados do veículo"}
              </p>
              <div className="flex items-center gap-1.5 text-sm">
                <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                {v.cliente ? (
                  <span className="truncate">
                    <span className="font-medium">{v.cliente.nome}</span>
                    {(v.cliente.telefone || v.telefone) && (
                      <span className="text-muted-foreground"> · {v.cliente.telefone || v.telefone}</span>
                    )}
                  </span>
                ) : v.responsavel ? (
                  <span className="truncate">
                    <span className="font-medium">{v.responsavel}</span>
                    <span className="text-muted-foreground"> · não vinculado ao cadastro</span>
                  </span>
                ) : (
                  <Badge variant="outline" className="text-amber-600 border-amber-500/40">Sem cliente vinculado</Badge>
                )}
              </div>
            </div>
            <div className="flex gap-1 shrink-0">
              <Button size="icon" variant="ghost" onClick={() => { setForm({ ...v, cliente: undefined, lavagens: undefined, customer_id: v.customer_id || "" }); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove.mutate(v.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
      </CardContent>


      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{form.id ? "Editar veículo" : "Novo veículo"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Placa</Label><Input className="font-mono uppercase" value={form.placa} onChange={(e) => setForm({ ...form, placa: e.target.value.toUpperCase() })} /></div>
            <div>
              <Label>Tipo</Label>
              <Select value={form.tipo} onValueChange={(v) => setForm({ ...form, tipo: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["carro", "moto", "caminhonete", "van", "caminhão", "ônibus"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Marca</Label><Input value={form.marca || ""} onChange={(e) => setForm({ ...form, marca: e.target.value })} /></div>
            <div><Label>Modelo</Label><Input value={form.modelo || ""} onChange={(e) => setForm({ ...form, modelo: e.target.value })} /></div>
            <div><Label>Cor</Label><Input value={form.cor || ""} onChange={(e) => setForm({ ...form, cor: e.target.value })} /></div>
            <div><Label>Ano</Label><Input value={form.ano || ""} onChange={(e) => setForm({ ...form, ano: e.target.value.replace(/\D/g, "") })} /></div>
            <div className="sm:col-span-2">
              <Label>Cliente</Label>
              <Select value={form.customer_id} onValueChange={(v) => setForm({ ...form, customer_id: v })}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {customers.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Responsável</Label><Input value={form.responsavel || ""} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} /></div>
            <div><Label>Telefone</Label><Input value={form.telefone || ""} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Observações</Label><Textarea rows={2} value={form.observacoes || ""} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              disabled={!form.placa?.trim()}
              onClick={async () => {
                const { created_at, updated_at, company_id, contract_id, ...rest } = form;
                await save.mutateAsync({
                  ...rest,
                  placa: formatPlaca(form.placa),
                  ano: form.ano ? Number(form.ano) : null,
                  customer_id: form.customer_id || null,
                });
                setOpen(false);
              }}
            >Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ------------------------------- Motoristas ------------------------------ */
function MotoristasTab({ companyId }: { companyId: string }) {
  const { data: items = [] } = useLavaJatoDrivers(companyId);
  const { save, remove } = useLavaJatoCrud("lavajato_drivers", companyId, "lavajato-drivers");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ nome: "", cpf: "", telefone: "", cnh: "", categoria_cnh: "", validade_cnh: "", ativo: true });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Motoristas e operadores</CardTitle>
        <Button size="sm" onClick={() => { setForm({ nome: "", cpf: "", telefone: "", cnh: "", categoria_cnh: "", validade_cnh: "", ativo: true }); setOpen(true); }}>
          <Plus className="h-4 w-4 mr-1" /> Novo
        </Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && <p className="text-sm text-muted-foreground">Nenhum motorista cadastrado.</p>}
        {items.map((d: any) => (
          <div key={d.id} className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">{d.nome} {!d.ativo && <Badge variant="secondary" className="ml-2">Inativo</Badge>}</p>
              <p className="text-sm text-muted-foreground">
                {[d.telefone, d.cnh && `CNH ${d.cnh}${d.categoria_cnh ? ` (${d.categoria_cnh})` : ""}`].filter(Boolean).join(" • ") || "—"}
              </p>
            </div>
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" onClick={() => { setForm({ ...d, validade_cnh: d.validade_cnh || "" }); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove.mutate(d.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{form.id ? "Editar motorista" : "Novo motorista"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label>Nome</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></div>
            <div><Label>CPF</Label><Input value={form.cpf || ""} onChange={(e) => setForm({ ...form, cpf: e.target.value })} /></div>
            <div><Label>Telefone</Label><Input value={form.telefone || ""} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
            <div><Label>CNH</Label><Input value={form.cnh || ""} onChange={(e) => setForm({ ...form, cnh: e.target.value })} /></div>
            <div><Label>Categoria</Label><Input value={form.categoria_cnh || ""} onChange={(e) => setForm({ ...form, categoria_cnh: e.target.value.toUpperCase() })} /></div>
            <div><Label>Validade CNH</Label><Input type="date" value={form.validade_cnh || ""} onChange={(e) => setForm({ ...form, validade_cnh: e.target.value })} /></div>
            <div className="flex items-center gap-2 pt-6"><Switch checked={!!form.ativo} onCheckedChange={(v) => setForm({ ...form, ativo: v })} /><Label>Ativo</Label></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              disabled={!form.nome?.trim()}
              onClick={async () => {
                const { created_at, updated_at, company_id, ...rest } = form;
                await save.mutateAsync({ ...rest, validade_cnh: form.validade_cnh || null });
                setOpen(false);
              }}
            >Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
