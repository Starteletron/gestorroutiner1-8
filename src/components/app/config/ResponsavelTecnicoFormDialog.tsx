import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  CRC_CATEGORIAS,
  CRC_SITUACOES,
  UFS,
  formatCep,
  formatCpf,
  formatPhone,
  isValidCpf,
  isValidCrc,
  normalizeCrc,
  onlyDigits,
  type ResponsavelTecnico,
  type ResponsavelTecnicoInput,
} from "@/lib/responsaveis-tecnicos";
import { useSaveResponsavelTecnico } from "@/hooks/useResponsaveisTecnicos";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  responsavel?: ResponsavelTecnico | null;
}

const emptyForm: ResponsavelTecnicoInput = {
  nome: "",
  cpf: "",
  data_nascimento: "",
  crc_numero: "",
  crc_uf: "",
  crc_categoria: "Contador",
  crc_situacao: "ativo",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  municipio: "",
  uf: "",
  email: "",
  telefone: "",
  celular: "",
  cargo: "Contador Responsável",
  observacoes: "",
  ativo: true,
};

export function ResponsavelTecnicoFormDialog({ open, onOpenChange, responsavel }: Props) {
  const [form, setForm] = useState<ResponsavelTecnicoInput>(emptyForm);
  const [tab, setTab] = useState("dados");
  const save = useSaveResponsavelTecnico();
  const isEdit = !!responsavel?.id;

  useEffect(() => {
    if (!open) return;
    setTab("dados");
    if (responsavel) {
      setForm({
        nome: responsavel.nome || "",
        cpf: formatCpf(responsavel.cpf),
        data_nascimento: responsavel.data_nascimento || "",
        crc_numero: responsavel.crc_numero || "",
        crc_uf: responsavel.crc_uf || "",
        crc_categoria: responsavel.crc_categoria || "Contador",
        crc_situacao: responsavel.crc_situacao || "ativo",
        cep: formatCep(responsavel.cep || ""),
        logradouro: responsavel.logradouro || "",
        numero: responsavel.numero || "",
        complemento: responsavel.complemento || "",
        bairro: responsavel.bairro || "",
        municipio: responsavel.municipio || "",
        uf: responsavel.uf || "",
        email: responsavel.email || "",
        telefone: formatPhone(responsavel.telefone || ""),
        celular: formatPhone(responsavel.celular || ""),
        cargo: responsavel.cargo || "",
        observacoes: responsavel.observacoes || "",
        ativo: responsavel.ativo,
      });
    } else {
      setForm(emptyForm);
    }
  }, [open, responsavel]);

  const set = <K extends keyof ResponsavelTecnicoInput>(key: K, value: ResponsavelTecnicoInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async () => {
    if (!form.nome.trim()) {
      setTab("dados");
      return toast.error("Informe o nome completo do responsável técnico.");
    }
    if (!isValidCpf(form.cpf)) {
      setTab("dados");
      return toast.error("CPF inválido. Confira os 11 dígitos.");
    }
    if (!form.crc_uf) {
      setTab("dados");
      return toast.error("Informe a UF do CRC.");
    }
    if (!isValidCrc(form.crc_numero, form.crc_uf)) {
      setTab("dados");
      return toast.error("Número do CRC inválido. Use apenas números (ex.: 12345) ou o formato 1SP123456.");
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setTab("contato");
      return toast.error("E-mail profissional inválido.");
    }

    const payload: ResponsavelTecnicoInput = {
      ...form,
      nome: form.nome.trim(),
      cpf: onlyDigits(form.cpf),
      crc_numero: normalizeCrc(form.crc_numero),
      crc_uf: form.crc_uf.toUpperCase(),
      data_nascimento: form.data_nascimento || null,
      cep: form.cep ? onlyDigits(form.cep) : null,
      telefone: form.telefone ? onlyDigits(form.telefone) : null,
      celular: form.celular ? onlyDigits(form.celular) : null,
      email: form.email?.trim() || null,
      uf: form.uf || null,
    };

    try {
      await save.mutateAsync({ id: responsavel?.id, input: payload });
      toast.success(isEdit ? "Responsável técnico atualizado!" : "Responsável técnico cadastrado!");
      onOpenChange(false);
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (msg.includes("uq_responsaveis_tecnicos_tenant_cpf")) {
        toast.error("Já existe um responsável técnico cadastrado com este CPF.");
      } else if (msg.includes("uq_responsaveis_tecnicos_tenant_crc")) {
        toast.error("Já existe um responsável técnico cadastrado com este CRC/UF.");
      } else {
        toast.error(msg || "Erro ao salvar responsável técnico.");
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar Responsável Técnico" : "Novo Responsável Técnico"}</DialogTitle>
          <DialogDescription>
            Dados profissionais do contador que poderá ser vinculado às empresas do escritório.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="dados">Dados</TabsTrigger>
            <TabsTrigger value="endereco">Endereço</TabsTrigger>
            <TabsTrigger value="contato">Contato</TabsTrigger>
            <TabsTrigger value="extras">Extras</TabsTrigger>
          </TabsList>

          <TabsContent value="dados" className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label>Nome completo *</Label>
                <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex.: Maria Aparecida dos Santos" />
              </div>
              <div className="space-y-2">
                <Label>CPF *</Label>
                <Input value={form.cpf} onChange={(e) => set("cpf", formatCpf(e.target.value))} placeholder="000.000.000-00" />
              </div>
              <div className="space-y-2">
                <Label>Data de nascimento</Label>
                <Input type="date" value={form.data_nascimento || ""} onChange={(e) => set("data_nascimento", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Número do CRC *</Label>
                <Input value={form.crc_numero} onChange={(e) => set("crc_numero", e.target.value.toUpperCase())} placeholder="Ex.: 12345 ou 1SP123456" />
              </div>
              <div className="space-y-2">
                <Label>UF do CRC *</Label>
                <Select value={form.crc_uf || ""} onValueChange={(v) => set("crc_uf", v)}>
                  <SelectTrigger><SelectValue placeholder="UF" /></SelectTrigger>
                  <SelectContent>
                    {UFS.map((uf) => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Categoria do registro</Label>
                <Select value={form.crc_categoria || ""} onValueChange={(v) => set("crc_categoria", v)}>
                  <SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger>
                  <SelectContent>
                    {CRC_CATEGORIAS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Situação do registro</Label>
                <Select value={form.crc_situacao || "ativo"} onValueChange={(v) => set("crc_situacao", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CRC_SITUACOES.map((s) => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="endereco" className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-6">
              <div className="space-y-2 md:col-span-2">
                <Label>CEP</Label>
                <Input value={form.cep || ""} onChange={(e) => set("cep", formatCep(e.target.value))} placeholder="00000-000" />
              </div>
              <div className="space-y-2 md:col-span-4">
                <Label>Logradouro</Label>
                <Input value={form.logradouro || ""} onChange={(e) => set("logradouro", e.target.value)} placeholder="Rua, Avenida..." />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Número</Label>
                <Input value={form.numero || ""} onChange={(e) => set("numero", e.target.value)} />
              </div>
              <div className="space-y-2 md:col-span-4">
                <Label>Complemento</Label>
                <Input value={form.complemento || ""} onChange={(e) => set("complemento", e.target.value)} placeholder="Sala, andar..." />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Bairro</Label>
                <Input value={form.bairro || ""} onChange={(e) => set("bairro", e.target.value)} />
              </div>
              <div className="space-y-2 md:col-span-3">
                <Label>Município</Label>
                <Input value={form.municipio || ""} onChange={(e) => set("municipio", e.target.value)} />
              </div>
              <div className="space-y-2 md:col-span-1">
                <Label>UF</Label>
                <Select value={form.uf || ""} onValueChange={(v) => set("uf", v)}>
                  <SelectTrigger><SelectValue placeholder="UF" /></SelectTrigger>
                  <SelectContent>
                    {UFS.map((uf) => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="contato" className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label>E-mail profissional</Label>
                <Input type="email" value={form.email || ""} onChange={(e) => set("email", e.target.value)} placeholder="contador@escritorio.com.br" />
              </div>
              <div className="space-y-2">
                <Label>Telefone</Label>
                <Input value={form.telefone || ""} onChange={(e) => set("telefone", formatPhone(e.target.value))} placeholder="(00) 0000-0000" />
              </div>
              <div className="space-y-2">
                <Label>Celular / WhatsApp</Label>
                <Input value={form.celular || ""} onChange={(e) => set("celular", formatPhone(e.target.value))} placeholder="(00) 00000-0000" />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="extras" className="mt-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Cargo ou função</Label>
                <Input value={form.cargo || ""} onChange={(e) => set("cargo", e.target.value)} placeholder="Contador Responsável" />
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label>Cadastro ativo</Label>
                  <p className="text-xs text-muted-foreground">Inativos não podem ser vinculados a novas empresas.</p>
                </div>
                <Switch checked={form.ativo !== false} onCheckedChange={(v) => set("ativo", v)} />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Observações</Label>
                <Textarea rows={3} value={form.observacoes || ""} onChange={(e) => set("observacoes", e.target.value)} />
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>Cancelar</Button>
          <Button className="btn-gold" onClick={handleSubmit} disabled={save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEdit ? "Salvar alterações" : "Cadastrar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
