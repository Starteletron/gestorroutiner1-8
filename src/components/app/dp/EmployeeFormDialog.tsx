import { useState, useEffect } from "react";
import { CLIENT_CARGOS } from "@/lib/client-modules";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Building2, User, Briefcase, FileText } from "lucide-react";

interface Employee {
  id: string;
  company_id: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  data_nascimento: string | null;
  email: string | null;
  telefone: string | null;
  cargo: string | null;
  departamento: string | null;
  data_admissao: string;
  data_demissao: string | null;
  tipo_contrato: string | null;
  salario_base: number | null;
  ctps_numero: string | null;
  ctps_serie: string | null;
  pis_pasep: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  endereco_cep: string | null;
  endereco_complemento: string | null;
  banco_codigo: string | null;
  banco_agencia: string | null;
  banco_conta: string | null;
  banco_tipo_conta: string | null;
  banco_pix: string | null;
  status: string | null;
  observacoes: string | null;
  // New fields
  tipo_colaborador: string | null;
  prestador_tipo: string | null;
  cnpj: string | null;
  razao_social: string | null;
  nome_fantasia: string | null;
  inscricao_municipal: string | null;
  data_inicio_contrato: string | null;
  data_fim_contrato: string | null;
  valor_contrato: number | null;
  estado_civil: string | null;
  nacionalidade: string | null;
  naturalidade: string | null;
  nome_mae: string | null;
  nome_pai: string | null;
  titulo_eleitor: string | null;
  titulo_zona: string | null;
  titulo_secao: string | null;
  reservista: string | null;
  reservista_categoria: string | null;
  cnh_numero: string | null;
  cnh_categoria: string | null;
  cnh_validade: string | null;
  escolaridade: string | null;
  rg_orgao_emissor: string | null;
  rg_uf: string | null;
  rg_data_emissao: string | null;
  ctps_uf: string | null;
  ctps_data_emissao: string | null;
  cbo: string | null;
  jornada_trabalho: string | null;
  horario_trabalho: string | null;
  tipo_salario: string | null;
  vale_transporte: boolean | null;
  dependentes: number | null;
  sexo: string | null;
  is_seller?: boolean | null;
  commission_percent?: number | null;
  tem_diaria?: boolean | null;
  valor_diaria?: number | null;
  transport_allowance?: number | null;
  food_allowance?: number | null;
  kpi_meta_percent?: number | null;
}

interface EmployeeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  companyId: string;
}

const UF_OPTIONS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO"
];

const ESTADO_CIVIL_OPTIONS = [
  { value: "solteiro", label: "Solteiro(a)" },
  { value: "casado", label: "Casado(a)" },
  { value: "divorciado", label: "Divorciado(a)" },
  { value: "viuvo", label: "Viúvo(a)" },
  { value: "uniao_estavel", label: "União Estável" },
];

const ESCOLARIDADE_OPTIONS = [
  { value: "fundamental_incompleto", label: "Fundamental Incompleto" },
  { value: "fundamental_completo", label: "Fundamental Completo" },
  { value: "medio_incompleto", label: "Médio Incompleto" },
  { value: "medio_completo", label: "Médio Completo" },
  { value: "superior_incompleto", label: "Superior Incompleto" },
  { value: "superior_completo", label: "Superior Completo" },
  { value: "pos_graduacao", label: "Pós-Graduação" },
  { value: "mestrado", label: "Mestrado" },
  { value: "doutorado", label: "Doutorado" },
];

const CNH_CATEGORIA_OPTIONS = ["A", "B", "AB", "C", "D", "E", "ACC"];

const TIPO_SALARIO_OPTIONS = [
  { value: "mensal", label: "Mensal" },
  { value: "quinzenal", label: "Quinzenal" },
  { value: "semanal", label: "Semanal" },
  { value: "diario", label: "Diário" },
  { value: "horista", label: "Horista" },
  { value: "comissao", label: "Comissão" },
];

const getInitialFormData = () => ({
  codigo_folha: "",
  nome: "",
  cpf: "",
  rg: "",
  rg_orgao_emissor: "",
  rg_uf: "",
  rg_data_emissao: "",
  data_nascimento: "",
  sexo: "",
  email: "",
  telefone: "",
  cargo: "",
  departamento: "",
  data_admissao: new Date().toISOString().split("T")[0],
  tipo_contrato: "CLT",
  salario_base: "",
  ctps_numero: "",
  ctps_serie: "",
  ctps_uf: "",
  ctps_data_emissao: "",
  pis_pasep: "",
  endereco_rua: "",
  endereco_numero: "",
  endereco_complemento: "",
  endereco_bairro: "",
  endereco_cidade: "",
  endereco_uf: "",
  endereco_cep: "",
  banco_codigo: "",
  banco_agencia: "",
  banco_conta: "",
  banco_tipo_conta: "corrente",
  banco_pix: "",
  observacoes: "",
  // New fields
  tipo_colaborador: "clt",
  prestador_tipo: "",
  cnpj: "",
  razao_social: "",
  nome_fantasia: "",
  inscricao_municipal: "",
  data_inicio_contrato: "",
  data_fim_contrato: "",
  valor_contrato: "",
  estado_civil: "",
  nacionalidade: "Brasileira",
  naturalidade: "",
  nome_mae: "",
  nome_pai: "",
  titulo_eleitor: "",
  titulo_zona: "",
  titulo_secao: "",
  reservista: "",
  reservista_categoria: "",
  cnh_numero: "",
  cnh_categoria: "",
  cnh_validade: "",
  escolaridade: "",
  cbo: "",
  jornada_trabalho: "44h semanais",
  horario_trabalho: "",
  tipo_salario: "mensal",
  vale_transporte: false,
  dependentes: "0",
  // Lava-Jato / comissões e diária
  is_seller: false,
  commission_percent: "",
  tem_diaria: false,
  valor_diaria: "",
  // Benefícios e meta de KPI (usados automaticamente na folha mensal)
  transport_allowance: "",
  food_allowance: "",
  kpi_meta_percent: "",
});

const isLavadorCargo = (cargo?: string | null) => {
  const c = String(cargo || "").trim().toLowerCase();
  return c === "lavador" || c.includes("lavador");
};

const isVendedorCargo = (cargo?: string | null) => {
  const c = String(cargo || "").trim().toLowerCase();
  return c === "vendedor" || c === "funcionario_pdv";
};

export function EmployeeFormDialog({
  open,
  onOpenChange,
  employee,
  companyId,
}: EmployeeFormDialogProps) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState(getInitialFormData());

  const tipoColaborador = formData.tipo_colaborador;
  const isPrestador = tipoColaborador === "prestador";
  const isCLT = tipoColaborador === "clt";

  useEffect(() => {
    if (employee) {
      setFormData({
        codigo_folha: (employee as any).codigo_folha || "",
        nome: employee.nome || "",
        cpf: employee.cpf || "",
        rg: employee.rg || "",
        rg_orgao_emissor: employee.rg_orgao_emissor || "",
        rg_uf: employee.rg_uf || "",
        rg_data_emissao: employee.rg_data_emissao || "",
        data_nascimento: employee.data_nascimento || "",
        sexo: employee.sexo || "",
        email: employee.email || "",
        telefone: employee.telefone || "",
        cargo: employee.cargo || "",
        departamento: employee.departamento || "",
        data_admissao: employee.data_admissao || "",
        tipo_contrato: employee.tipo_contrato || "CLT",
        salario_base: employee.salario_base?.toString() || "",
        ctps_numero: employee.ctps_numero || "",
        ctps_serie: employee.ctps_serie || "",
        ctps_uf: employee.ctps_uf || "",
        ctps_data_emissao: employee.ctps_data_emissao || "",
        pis_pasep: employee.pis_pasep || "",
        endereco_rua: employee.endereco_rua || "",
        endereco_numero: employee.endereco_numero || "",
        endereco_complemento: employee.endereco_complemento || "",
        endereco_bairro: employee.endereco_bairro || "",
        endereco_cidade: employee.endereco_cidade || "",
        endereco_uf: employee.endereco_uf || "",
        endereco_cep: employee.endereco_cep || "",
        banco_codigo: employee.banco_codigo || "",
        banco_agencia: employee.banco_agencia || "",
        banco_conta: employee.banco_conta || "",
        banco_tipo_conta: employee.banco_tipo_conta || "corrente",
        banco_pix: employee.banco_pix || "",
        observacoes: employee.observacoes || "",
        tipo_colaborador: employee.tipo_colaborador || "clt",
        prestador_tipo: employee.prestador_tipo || "",
        cnpj: employee.cnpj || "",
        razao_social: employee.razao_social || "",
        nome_fantasia: employee.nome_fantasia || "",
        inscricao_municipal: employee.inscricao_municipal || "",
        data_inicio_contrato: employee.data_inicio_contrato || "",
        data_fim_contrato: employee.data_fim_contrato || "",
        valor_contrato: employee.valor_contrato?.toString() || "",
        estado_civil: employee.estado_civil || "",
        nacionalidade: employee.nacionalidade || "Brasileira",
        naturalidade: employee.naturalidade || "",
        nome_mae: employee.nome_mae || "",
        nome_pai: employee.nome_pai || "",
        titulo_eleitor: employee.titulo_eleitor || "",
        titulo_zona: employee.titulo_zona || "",
        titulo_secao: employee.titulo_secao || "",
        reservista: employee.reservista || "",
        reservista_categoria: employee.reservista_categoria || "",
        cnh_numero: employee.cnh_numero || "",
        cnh_categoria: employee.cnh_categoria || "",
        cnh_validade: employee.cnh_validade || "",
        escolaridade: employee.escolaridade || "",
        cbo: employee.cbo || "",
        jornada_trabalho: employee.jornada_trabalho || "44h semanais",
        horario_trabalho: employee.horario_trabalho || "",
        tipo_salario: employee.tipo_salario || "mensal",
        vale_transporte: employee.vale_transporte || false,
        dependentes: employee.dependentes?.toString() || "0",
        is_seller: employee.is_seller ?? (isLavadorCargo(employee.cargo) || isVendedorCargo(employee.cargo)),
        commission_percent: employee.commission_percent?.toString() || "",
        tem_diaria: employee.tem_diaria ?? false,
        valor_diaria: employee.valor_diaria?.toString() || "",
        transport_allowance:
          employee.transport_allowance != null && Number(employee.transport_allowance) > 0
            ? String(employee.transport_allowance)
            : "",
        food_allowance:
          employee.food_allowance != null && Number(employee.food_allowance) > 0
            ? String(employee.food_allowance)
            : "",
        kpi_meta_percent:
          employee.kpi_meta_percent != null && Number(employee.kpi_meta_percent) > 0
            ? String(employee.kpi_meta_percent)
            : "",
      });
    } else {
      setFormData(getInitialFormData());
    }
  }, [employee, open]);

  const handleCargoChange = (value: string) => {
    const cargo = value === "__custom__" ? "" : value;
    const autoSeller = isLavadorCargo(cargo) || isVendedorCargo(cargo);
    setFormData((prev) => ({
      ...prev,
      cargo,
      is_seller: autoSeller ? true : prev.is_seller,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.nome) {
      toast.error("Nome é obrigatório");
      return;
    }

    if (!formData.email) {
      toast.error("E-mail é obrigatório");
      return;
    }

    if (isPrestador && !formData.cnpj) {
      toast.error("CNPJ é obrigatório para prestadores");
      return;
    }

    if (isCLT && !formData.data_admissao) {
      toast.error("Data de admissão é obrigatória para CLT");
      return;
    }

    setLoading(true);
    try {
      const payload: Record<string, any> = {
        company_id: companyId,
        nome: formData.nome,
        codigo_folha: formData.codigo_folha || null,
        cpf: formData.cpf || null,
        email: formData.email || null,
        telefone: formData.telefone || null,
        cargo: formData.cargo || null,
        departamento: formData.departamento || null,
        observacoes: formData.observacoes || null,
        tipo_colaborador: formData.tipo_colaborador,
        endereco_rua: formData.endereco_rua || null,
        endereco_numero: formData.endereco_numero || null,
        endereco_complemento: formData.endereco_complemento || null,
        endereco_bairro: formData.endereco_bairro || null,
        endereco_cidade: formData.endereco_cidade || null,
        endereco_uf: formData.endereco_uf || null,
        endereco_cep: formData.endereco_cep || null,
        banco_codigo: formData.banco_codigo || null,
        banco_agencia: formData.banco_agencia || null,
        banco_conta: formData.banco_conta || null,
        banco_tipo_conta: formData.banco_tipo_conta || null,
        banco_pix: formData.banco_pix || null,
        is_seller: formData.is_seller || isLavadorCargo(formData.cargo) || isVendedorCargo(formData.cargo),
        commission_percent: formData.commission_percent ? parseFloat(formData.commission_percent) : 0,
        tem_diaria: formData.tem_diaria,
        valor_diaria: formData.valor_diaria ? parseFloat(formData.valor_diaria) : 0,
        transport_allowance: formData.transport_allowance ? parseFloat(formData.transport_allowance) : 0,
        food_allowance: formData.food_allowance ? parseFloat(formData.food_allowance) : 0,
        kpi_meta_percent: formData.kpi_meta_percent ? parseFloat(formData.kpi_meta_percent) : 0,
      };

      if (isPrestador) {
        payload.prestador_tipo = formData.prestador_tipo || null;
        payload.cnpj = formData.cnpj || null;
        payload.razao_social = formData.razao_social || null;
        payload.nome_fantasia = formData.nome_fantasia || null;
        payload.inscricao_municipal = formData.inscricao_municipal || null;
        payload.data_inicio_contrato = formData.data_inicio_contrato || null;
        payload.data_fim_contrato = formData.data_fim_contrato || null;
        payload.valor_contrato = formData.valor_contrato ? parseFloat(formData.valor_contrato) : null;
        payload.data_admissao = formData.data_inicio_contrato || new Date().toISOString().split("T")[0];
        payload.tipo_contrato = "PJ";
      } else {
        // CLT fields
        payload.rg = formData.rg || null;
        payload.rg_orgao_emissor = formData.rg_orgao_emissor || null;
        payload.rg_uf = formData.rg_uf || null;
        payload.rg_data_emissao = formData.rg_data_emissao || null;
        payload.data_nascimento = formData.data_nascimento || null;
        payload.sexo = formData.sexo || null;
        payload.estado_civil = formData.estado_civil || null;
        payload.nacionalidade = formData.nacionalidade || null;
        payload.naturalidade = formData.naturalidade || null;
        payload.nome_mae = formData.nome_mae || null;
        payload.nome_pai = formData.nome_pai || null;
        payload.titulo_eleitor = formData.titulo_eleitor || null;
        payload.titulo_zona = formData.titulo_zona || null;
        payload.titulo_secao = formData.titulo_secao || null;
        payload.reservista = formData.reservista || null;
        payload.reservista_categoria = formData.reservista_categoria || null;
        payload.cnh_numero = formData.cnh_numero || null;
        payload.cnh_categoria = formData.cnh_categoria || null;
        payload.cnh_validade = formData.cnh_validade || null;
        payload.escolaridade = formData.escolaridade || null;
        payload.ctps_numero = formData.ctps_numero || null;
        payload.ctps_serie = formData.ctps_serie || null;
        payload.ctps_uf = formData.ctps_uf || null;
        payload.ctps_data_emissao = formData.ctps_data_emissao || null;
        payload.pis_pasep = formData.pis_pasep || null;
        payload.cbo = formData.cbo || null;
        payload.data_admissao = formData.data_admissao;
        payload.tipo_contrato = formData.tipo_contrato;
        payload.salario_base = formData.salario_base ? parseFloat(formData.salario_base) : null;
        payload.jornada_trabalho = formData.jornada_trabalho || null;
        payload.horario_trabalho = formData.horario_trabalho || null;
        payload.tipo_salario = formData.tipo_salario || null;
        payload.vale_transporte = formData.vale_transporte;
        payload.dependentes = formData.dependentes ? parseInt(formData.dependentes) : 0;
      }

      if (employee) {
        const { error } = await supabase
          .from("employees")
          .update(payload as any)
          .eq("id", employee.id);
        if (error) throw error;
        toast.success("Colaborador atualizado com sucesso!");
      } else {
        const { error } = await supabase.from("employees").insert(payload as any);
        if (error) throw error;
        toast.success("Colaborador cadastrado com sucesso!");
      }

      queryClient.invalidateQueries({ queryKey: ["employees"] });
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar colaborador");
    } finally {
      setLoading(false);
    }
  };

  const renderTipoSelector = () => (
    <div className="flex gap-4 p-4 border rounded-lg bg-muted/30">
      <button
        type="button"
        onClick={() => setFormData({ ...formData, tipo_colaborador: "clt", prestador_tipo: "" })}
        className={`flex-1 p-4 rounded-lg border-2 transition-all ${
          isCLT 
            ? "border-primary bg-primary/10" 
            : "border-muted-foreground/20 hover:border-muted-foreground/40"
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          <User className={`h-8 w-8 ${isCLT ? "text-primary" : "text-muted-foreground"}`} />
          <span className={`font-medium ${isCLT ? "text-primary" : "text-muted-foreground"}`}>
            Funcionário CLT
          </span>
          <span className="text-xs text-muted-foreground">
            Contratação com carteira assinada
          </span>
        </div>
      </button>
      <button
        type="button"
        onClick={() => setFormData({ ...formData, tipo_colaborador: "prestador", tipo_contrato: "PJ" })}
        className={`flex-1 p-4 rounded-lg border-2 transition-all ${
          isPrestador 
            ? "border-primary bg-primary/10" 
            : "border-muted-foreground/20 hover:border-muted-foreground/40"
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          <Building2 className={`h-8 w-8 ${isPrestador ? "text-primary" : "text-muted-foreground"}`} />
          <span className={`font-medium ${isPrestador ? "text-primary" : "text-muted-foreground"}`}>
            Prestador de Serviço
          </span>
          <span className="text-xs text-muted-foreground">
            PJ ou MEI
          </span>
        </div>
      </button>
    </div>
  );

  const renderPrestadorFields = () => (
    <>
      {/* Tipo de Prestador */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="col-span-2">
          <Label>Tipo de Prestador *</Label>
          <div className="flex gap-4 mt-2">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, prestador_tipo: "pj" })}
              className={`flex-1 p-3 rounded-lg border-2 transition-all ${
                formData.prestador_tipo === "pj" 
                  ? "border-primary bg-primary/10" 
                  : "border-muted-foreground/20 hover:border-muted-foreground/40"
              }`}
            >
              <span className={formData.prestador_tipo === "pj" ? "text-primary font-medium" : "text-muted-foreground"}>
                PJ (Pessoa Jurídica)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, prestador_tipo: "mei" })}
              className={`flex-1 p-3 rounded-lg border-2 transition-all ${
                formData.prestador_tipo === "mei" 
                  ? "border-primary bg-primary/10" 
                  : "border-muted-foreground/20 hover:border-muted-foreground/40"
              }`}
            >
              <span className={formData.prestador_tipo === "mei" ? "text-primary font-medium" : "text-muted-foreground"}>
                MEI
              </span>
            </button>
          </div>
        </div>
      </div>

      <Tabs defaultValue="empresa" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="empresa">Empresa</TabsTrigger>
          <TabsTrigger value="contrato">Contrato</TabsTrigger>
          <TabsTrigger value="endereco">Endereço</TabsTrigger>
          <TabsTrigger value="banco">Dados Bancários</TabsTrigger>
        </TabsList>

        <TabsContent value="empresa" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label htmlFor="razao_social">Razão Social *</Label>
              <Input
                id="razao_social"
                value={formData.razao_social}
                onChange={(e) => setFormData({ ...formData, razao_social: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <Label htmlFor="nome_fantasia">Nome Fantasia</Label>
              <Input
                id="nome_fantasia"
                value={formData.nome_fantasia}
                onChange={(e) => setFormData({ ...formData, nome_fantasia: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="cnpj">CNPJ *</Label>
              <Input
                id="cnpj"
                value={formData.cnpj}
                onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                placeholder="00.000.000/0000-00"
                required
              />
            </div>
            <div>
              <Label htmlFor="inscricao_municipal">Inscrição Municipal</Label>
              <Input
                id="inscricao_municipal"
                value={formData.inscricao_municipal}
                onChange={(e) => setFormData({ ...formData, inscricao_municipal: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="nome">Nome do Responsável *</Label>
              <Input
                id="nome"
                value={formData.nome}
                onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="codigo_folha_pj">Código Folha</Label>
              <Input
                id="codigo_folha_pj"
                value={formData.codigo_folha}
                onChange={(e) => setFormData({ ...formData, codigo_folha: e.target.value })}
                placeholder="Ex: 001"
              />
            </div>
            <div>
              <Label htmlFor="cpf">CPF do Responsável</Label>
              <Input
                id="cpf"
                value={formData.cpf}
                onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                placeholder="000.000.000-00"
              />
            </div>
            <div>
              <Label htmlFor="email">E-mail *</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="telefone">Telefone</Label>
              <Input
                id="telefone"
                value={formData.telefone}
                onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                placeholder="(00) 00000-0000"
              />
            </div>
            <div>
              <Label htmlFor="cargo">Função/Serviço</Label>
              <Select
                value={formData.cargo || ""}
                onValueChange={handleCargoChange}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o cargo..." />
                </SelectTrigger>
                <SelectContent>
                  {CLIENT_CARGOS.map((cargo) => (
                    <SelectItem key={cargo.id} value={cargo.id}>
                      {cargo.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="contrato" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="data_inicio_contrato">Data Início do Contrato *</Label>
              <Input
                id="data_inicio_contrato"
                type="date"
                value={formData.data_inicio_contrato}
                onChange={(e) => setFormData({ ...formData, data_inicio_contrato: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="data_fim_contrato">Data Fim do Contrato</Label>
              <Input
                id="data_fim_contrato"
                type="date"
                value={formData.data_fim_contrato}
                onChange={(e) => setFormData({ ...formData, data_fim_contrato: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="valor_contrato">Valor do Contrato (R$)</Label>
              <Input
                id="valor_contrato"
                type="number"
                step="0.01"
                value={formData.valor_contrato}
                onChange={(e) => setFormData({ ...formData, valor_contrato: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <Label htmlFor="observacoes">Observações / Descrição do Serviço</Label>
              <Textarea
                id="observacoes"
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                rows={4}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="endereco" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="endereco_cep">CEP</Label>
              <Input
                id="endereco_cep"
                value={formData.endereco_cep}
                onChange={(e) => setFormData({ ...formData, endereco_cep: e.target.value })}
                placeholder="00000-000"
              />
            </div>
            <div className="col-span-2">
              <Label htmlFor="endereco_rua">Rua</Label>
              <Input
                id="endereco_rua"
                value={formData.endereco_rua}
                onChange={(e) => setFormData({ ...formData, endereco_rua: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="endereco_numero">Número</Label>
              <Input
                id="endereco_numero"
                value={formData.endereco_numero}
                onChange={(e) => setFormData({ ...formData, endereco_numero: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="endereco_complemento">Complemento</Label>
              <Input
                id="endereco_complemento"
                value={formData.endereco_complemento}
                onChange={(e) => setFormData({ ...formData, endereco_complemento: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="endereco_bairro">Bairro</Label>
              <Input
                id="endereco_bairro"
                value={formData.endereco_bairro}
                onChange={(e) => setFormData({ ...formData, endereco_bairro: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="endereco_cidade">Cidade</Label>
              <Input
                id="endereco_cidade"
                value={formData.endereco_cidade}
                onChange={(e) => setFormData({ ...formData, endereco_cidade: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="endereco_uf">UF</Label>
              <Select
                value={formData.endereco_uf}
                onValueChange={(value) => setFormData({ ...formData, endereco_uf: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {UF_OPTIONS.map((uf) => (
                    <SelectItem key={uf} value={uf}>
                      {uf}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="banco" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="banco_codigo">Código do Banco</Label>
              <Input
                id="banco_codigo"
                value={formData.banco_codigo}
                onChange={(e) => setFormData({ ...formData, banco_codigo: e.target.value })}
                placeholder="Ex: 001, 237, 341"
              />
            </div>
            <div>
              <Label htmlFor="banco_agencia">Agência</Label>
              <Input
                id="banco_agencia"
                value={formData.banco_agencia}
                onChange={(e) => setFormData({ ...formData, banco_agencia: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="banco_conta">Conta</Label>
              <Input
                id="banco_conta"
                value={formData.banco_conta}
                onChange={(e) => setFormData({ ...formData, banco_conta: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="banco_tipo_conta">Tipo de Conta</Label>
              <Select
                value={formData.banco_tipo_conta}
                onValueChange={(value) => setFormData({ ...formData, banco_tipo_conta: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="corrente">Conta Corrente</SelectItem>
                  <SelectItem value="poupanca">Conta Poupança</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label htmlFor="banco_pix">Chave PIX</Label>
              <Input
                id="banco_pix"
                value={formData.banco_pix}
                onChange={(e) => setFormData({ ...formData, banco_pix: e.target.value })}
                placeholder="CPF, CNPJ, E-mail, Telefone ou Chave Aleatória"
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );

  const renderCLTFields = () => (
    <Tabs defaultValue="dados" className="w-full">
      <TabsList className="grid w-full grid-cols-5">
        <TabsTrigger value="dados">Dados Pessoais</TabsTrigger>
        <TabsTrigger value="documentos">Documentos</TabsTrigger>
        <TabsTrigger value="trabalho">Trabalho</TabsTrigger>
        <TabsTrigger value="endereco">Endereço</TabsTrigger>
        <TabsTrigger value="banco">Dados Bancários</TabsTrigger>
      </TabsList>

      <TabsContent value="dados" className="space-y-4 mt-4">
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2">
            <Label htmlFor="nome">Nome Completo *</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="codigo_folha">Código Folha</Label>
            <Input
              id="codigo_folha"
              value={formData.codigo_folha}
              onChange={(e) => setFormData({ ...formData, codigo_folha: e.target.value })}
              placeholder="Ex: 001"
            />
          </div>
          <div>
            <Label htmlFor="cpf">CPF *</Label>
            <Input
              id="cpf"
              value={formData.cpf}
              onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
              placeholder="000.000.000-00"
            />
          </div>
          <div>
            <Label htmlFor="data_nascimento">Data de Nascimento *</Label>
            <Input
              id="data_nascimento"
              type="date"
              value={formData.data_nascimento}
              onChange={(e) => setFormData({ ...formData, data_nascimento: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="sexo">Sexo</Label>
            <Select
              value={formData.sexo}
              onValueChange={(value) => setFormData({ ...formData, sexo: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="M">Masculino</SelectItem>
                <SelectItem value="F">Feminino</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="estado_civil">Estado Civil</Label>
            <Select
              value={formData.estado_civil}
              onValueChange={(value) => setFormData({ ...formData, estado_civil: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {ESTADO_CIVIL_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="nacionalidade">Nacionalidade</Label>
            <Input
              id="nacionalidade"
              value={formData.nacionalidade}
              onChange={(e) => setFormData({ ...formData, nacionalidade: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="naturalidade">Naturalidade (Cidade/UF)</Label>
            <Input
              id="naturalidade"
              value={formData.naturalidade}
              onChange={(e) => setFormData({ ...formData, naturalidade: e.target.value })}
              placeholder="São Paulo/SP"
            />
          </div>
          <div>
            <Label htmlFor="escolaridade">Escolaridade</Label>
            <Select
              value={formData.escolaridade}
              onValueChange={(value) => setFormData({ ...formData, escolaridade: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {ESCOLARIDADE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="email">E-mail *</Label>
            <Input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="telefone">Telefone</Label>
            <Input
              id="telefone"
              value={formData.telefone}
              onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
              placeholder="(00) 00000-0000"
            />
          </div>
          <div className="col-span-3">
            <Label htmlFor="nome_mae">Nome da Mãe</Label>
            <Input
              id="nome_mae"
              value={formData.nome_mae}
              onChange={(e) => setFormData({ ...formData, nome_mae: e.target.value })}
            />
          </div>
          <div className="col-span-3">
            <Label htmlFor="nome_pai">Nome do Pai</Label>
            <Input
              id="nome_pai"
              value={formData.nome_pai}
              onChange={(e) => setFormData({ ...formData, nome_pai: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="dependentes">Nº de Dependentes</Label>
            <Input
              id="dependentes"
              type="number"
              min="0"
              value={formData.dependentes}
              onChange={(e) => setFormData({ ...formData, dependentes: e.target.value })}
            />
          </div>
        </div>
      </TabsContent>

      <TabsContent value="documentos" className="space-y-4 mt-4">
        <div className="grid grid-cols-3 gap-4">
          {/* RG */}
          <div className="col-span-3">
            <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
              <FileText className="h-4 w-4" /> RG
            </h4>
          </div>
          <div>
            <Label htmlFor="rg">Número do RG *</Label>
            <Input
              id="rg"
              value={formData.rg}
              onChange={(e) => setFormData({ ...formData, rg: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="rg_orgao_emissor">Órgão Emissor</Label>
            <Input
              id="rg_orgao_emissor"
              value={formData.rg_orgao_emissor}
              onChange={(e) => setFormData({ ...formData, rg_orgao_emissor: e.target.value })}
              placeholder="SSP"
            />
          </div>
          <div>
            <Label htmlFor="rg_uf">UF Emissão</Label>
            <Select
              value={formData.rg_uf}
              onValueChange={(value) => setFormData({ ...formData, rg_uf: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {UF_OPTIONS.map((uf) => (
                  <SelectItem key={uf} value={uf}>
                    {uf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="rg_data_emissao">Data de Emissão</Label>
            <Input
              id="rg_data_emissao"
              type="date"
              value={formData.rg_data_emissao}
              onChange={(e) => setFormData({ ...formData, rg_data_emissao: e.target.value })}
            />
          </div>

          {/* CTPS */}
          <div className="col-span-3 mt-4">
            <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
              <Briefcase className="h-4 w-4" /> CTPS (Carteira de Trabalho)
            </h4>
          </div>
          <div>
            <Label htmlFor="ctps_numero">Número CTPS</Label>
            <Input
              id="ctps_numero"
              value={formData.ctps_numero}
              onChange={(e) => setFormData({ ...formData, ctps_numero: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="ctps_serie">Série</Label>
            <Input
              id="ctps_serie"
              value={formData.ctps_serie}
              onChange={(e) => setFormData({ ...formData, ctps_serie: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="ctps_uf">UF CTPS</Label>
            <Select
              value={formData.ctps_uf}
              onValueChange={(value) => setFormData({ ...formData, ctps_uf: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {UF_OPTIONS.map((uf) => (
                  <SelectItem key={uf} value={uf}>
                    {uf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="ctps_data_emissao">Data de Emissão CTPS</Label>
            <Input
              id="ctps_data_emissao"
              type="date"
              value={formData.ctps_data_emissao}
              onChange={(e) => setFormData({ ...formData, ctps_data_emissao: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="pis_pasep">PIS/PASEP</Label>
            <Input
              id="pis_pasep"
              value={formData.pis_pasep}
              onChange={(e) => setFormData({ ...formData, pis_pasep: e.target.value })}
            />
          </div>

          {/* Título de Eleitor */}
          <div className="col-span-3 mt-4">
            <h4 className="font-medium text-sm mb-2">Título de Eleitor</h4>
          </div>
          <div>
            <Label htmlFor="titulo_eleitor">Número</Label>
            <Input
              id="titulo_eleitor"
              value={formData.titulo_eleitor}
              onChange={(e) => setFormData({ ...formData, titulo_eleitor: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="titulo_zona">Zona</Label>
            <Input
              id="titulo_zona"
              value={formData.titulo_zona}
              onChange={(e) => setFormData({ ...formData, titulo_zona: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="titulo_secao">Seção</Label>
            <Input
              id="titulo_secao"
              value={formData.titulo_secao}
              onChange={(e) => setFormData({ ...formData, titulo_secao: e.target.value })}
            />
          </div>

          {/* Reservista */}
          <div className="col-span-3 mt-4">
            <h4 className="font-medium text-sm mb-2">Certificado de Reservista (se aplicável)</h4>
          </div>
          <div>
            <Label htmlFor="reservista">Número</Label>
            <Input
              id="reservista"
              value={formData.reservista}
              onChange={(e) => setFormData({ ...formData, reservista: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="reservista_categoria">Categoria</Label>
            <Input
              id="reservista_categoria"
              value={formData.reservista_categoria}
              onChange={(e) => setFormData({ ...formData, reservista_categoria: e.target.value })}
            />
          </div>

          {/* CNH */}
          <div className="col-span-3 mt-4">
            <h4 className="font-medium text-sm mb-2">CNH (se aplicável)</h4>
          </div>
          <div>
            <Label htmlFor="cnh_numero">Número CNH</Label>
            <Input
              id="cnh_numero"
              value={formData.cnh_numero}
              onChange={(e) => setFormData({ ...formData, cnh_numero: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="cnh_categoria">Categoria</Label>
            <Select
              value={formData.cnh_categoria}
              onValueChange={(value) => setFormData({ ...formData, cnh_categoria: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {CNH_CATEGORIA_OPTIONS.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="cnh_validade">Validade</Label>
            <Input
              id="cnh_validade"
              type="date"
              value={formData.cnh_validade}
              onChange={(e) => setFormData({ ...formData, cnh_validade: e.target.value })}
            />
          </div>
        </div>
      </TabsContent>

      <TabsContent value="trabalho" className="space-y-4 mt-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <Label htmlFor="cargo">Cargo *</Label>
            <Select
              value={formData.cargo || ""}
              onValueChange={handleCargoChange}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione o cargo..." />
              </SelectTrigger>
              <SelectContent>
                {CLIENT_CARGOS.map((cargo) => (
                  <SelectItem key={cargo.id} value={cargo.id}>
                    {cargo.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="cbo">CBO (Código)</Label>
            <Input
              id="cbo"
              value={formData.cbo}
              onChange={(e) => setFormData({ ...formData, cbo: e.target.value })}
              placeholder="0000-00"
            />
          </div>
          <div>
            <Label htmlFor="departamento">Departamento/Setor</Label>
            <Input
              id="departamento"
              value={formData.departamento}
              onChange={(e) => setFormData({ ...formData, departamento: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="data_admissao">Data de Admissão *</Label>
            <Input
              id="data_admissao"
              type="date"
              value={formData.data_admissao}
              onChange={(e) => setFormData({ ...formData, data_admissao: e.target.value })}
              required
            />
          </div>
          <div>
            <Label htmlFor="tipo_contrato">Tipo de Contrato</Label>
            <Select
              value={formData.tipo_contrato}
              onValueChange={(value) => setFormData({ ...formData, tipo_contrato: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CLT">CLT</SelectItem>
                <SelectItem value="Estagiário">Estagiário</SelectItem>
                <SelectItem value="Temporário">Temporário</SelectItem>
                <SelectItem value="Jovem Aprendiz">Jovem Aprendiz</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="salario_base">Salário Base (R$) *</Label>
            <Input
              id="salario_base"
              type="number"
              step="0.01"
              value={formData.salario_base}
              onChange={(e) => setFormData({ ...formData, salario_base: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="tipo_salario">Tipo de Salário</Label>
            <Select
              value={formData.tipo_salario}
              onValueChange={(value) => setFormData({ ...formData, tipo_salario: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPO_SALARIO_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="jornada_trabalho">Jornada de Trabalho</Label>
            <Input
              id="jornada_trabalho"
              value={formData.jornada_trabalho}
              onChange={(e) => setFormData({ ...formData, jornada_trabalho: e.target.value })}
              placeholder="44h semanais"
            />
          </div>
          <div>
            <Label htmlFor="horario_trabalho">Horário de Trabalho</Label>
            <Input
              id="horario_trabalho"
              value={formData.horario_trabalho}
              onChange={(e) => setFormData({ ...formData, horario_trabalho: e.target.value })}
              placeholder="08:00 às 17:00"
            />
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Switch
              id="vale_transporte"
              checked={formData.vale_transporte}
              onCheckedChange={(checked) => setFormData({ ...formData, vale_transporte: checked })}
            />
            <Label htmlFor="vale_transporte">Opta por Vale Transporte</Label>
          </div>
          <div>
            <Label htmlFor="transport_allowance">Vale Transporte (R$/mês)</Label>
            <Input
              id="transport_allowance"
              type="number"
              step="0.01"
              min="0"
              value={formData.transport_allowance}
              onChange={(e) => setFormData({ ...formData, transport_allowance: e.target.value })}
              placeholder="0,00"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Entra automaticamente na folha mensal. Deixe vazio ou 0 se não houver benefício.
            </p>
          </div>
          <div>
            <Label htmlFor="food_allowance">Vale Alimentação (R$/mês)</Label>
            <Input
              id="food_allowance"
              type="number"
              step="0.01"
              min="0"
              value={formData.food_allowance}
              onChange={(e) => setFormData({ ...formData, food_allowance: e.target.value })}
              placeholder="0,00"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Entra automaticamente na folha mensal. Deixe vazio ou 0 se não houver benefício.
            </p>
          </div>
          <div className="col-span-3 rounded-lg border bg-muted/30 p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="is_seller" className="text-sm font-medium">Habilitar para Lava-Jato / Comissões de Venda</Label>
                <p className="text-xs text-muted-foreground">
                  Colaboradores com cargo Lavador ou Vendedor entram automaticamente na fila de lavadores do Lava-Jato.
                </p>
              </div>
              <Switch
                id="is_seller"
                checked={formData.is_seller || isLavadorCargo(formData.cargo) || isVendedorCargo(formData.cargo)}
                onCheckedChange={(checked) => setFormData({ ...formData, is_seller: checked })}
              />
            </div>
            {(formData.is_seller || isLavadorCargo(formData.cargo) || isVendedorCargo(formData.cargo)) && (
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="commission_percent">Comissão padrão (%)</Label>
                  <Input
                    id="commission_percent"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={formData.commission_percent}
                    onChange={(e) => setFormData({ ...formData, commission_percent: e.target.value })}
                    placeholder="Ex: 40"
                  />
                </div>
                <div>
                  <Label htmlFor="kpi_meta_percent">Meta de KPI (%)</Label>
                  <Input
                    id="kpi_meta_percent"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={formData.kpi_meta_percent}
                    onChange={(e) => setFormData({ ...formData, kpi_meta_percent: e.target.value })}
                    placeholder="0"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Usada automaticamente na folha. Deixe 0 se não houver meta.
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <Switch
                    id="tem_diaria"
                    checked={formData.tem_diaria}
                    onCheckedChange={(checked) => setFormData({ ...formData, tem_diaria: checked })}
                  />
                  <Label htmlFor="tem_diaria">Recebe diária</Label>
                </div>
                {formData.tem_diaria && (
                  <div>
                    <Label htmlFor="valor_diaria">Valor da diária (R$)</Label>
                    <Input
                      id="valor_diaria"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.valor_diaria}
                      onChange={(e) => setFormData({ ...formData, valor_diaria: e.target.value })}
                      placeholder="Ex: 80,00"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="col-span-3">
            <Label htmlFor="observacoes">Observações</Label>
            <Textarea
              id="observacoes"
              value={formData.observacoes}
              onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
              rows={3}
            />
          </div>
        </div>
      </TabsContent>

      <TabsContent value="endereco" className="space-y-4 mt-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <Label htmlFor="endereco_cep">CEP *</Label>
            <Input
              id="endereco_cep"
              value={formData.endereco_cep}
              onChange={(e) => setFormData({ ...formData, endereco_cep: e.target.value })}
              placeholder="00000-000"
            />
          </div>
          <div className="col-span-2">
            <Label htmlFor="endereco_rua">Rua *</Label>
            <Input
              id="endereco_rua"
              value={formData.endereco_rua}
              onChange={(e) => setFormData({ ...formData, endereco_rua: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="endereco_numero">Número *</Label>
            <Input
              id="endereco_numero"
              value={formData.endereco_numero}
              onChange={(e) => setFormData({ ...formData, endereco_numero: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="endereco_complemento">Complemento</Label>
            <Input
              id="endereco_complemento"
              value={formData.endereco_complemento}
              onChange={(e) => setFormData({ ...formData, endereco_complemento: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="endereco_bairro">Bairro *</Label>
            <Input
              id="endereco_bairro"
              value={formData.endereco_bairro}
              onChange={(e) => setFormData({ ...formData, endereco_bairro: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="endereco_cidade">Cidade *</Label>
            <Input
              id="endereco_cidade"
              value={formData.endereco_cidade}
              onChange={(e) => setFormData({ ...formData, endereco_cidade: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="endereco_uf">UF *</Label>
            <Select
              value={formData.endereco_uf}
              onValueChange={(value) => setFormData({ ...formData, endereco_uf: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {UF_OPTIONS.map((uf) => (
                  <SelectItem key={uf} value={uf}>
                    {uf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </TabsContent>

      <TabsContent value="banco" className="space-y-4 mt-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="banco_codigo">Código do Banco</Label>
            <Input
              id="banco_codigo"
              value={formData.banco_codigo}
              onChange={(e) => setFormData({ ...formData, banco_codigo: e.target.value })}
              placeholder="Ex: 001, 237, 341"
            />
          </div>
          <div>
            <Label htmlFor="banco_agencia">Agência</Label>
            <Input
              id="banco_agencia"
              value={formData.banco_agencia}
              onChange={(e) => setFormData({ ...formData, banco_agencia: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="banco_conta">Conta</Label>
            <Input
              id="banco_conta"
              value={formData.banco_conta}
              onChange={(e) => setFormData({ ...formData, banco_conta: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="banco_tipo_conta">Tipo de Conta</Label>
            <Select
              value={formData.banco_tipo_conta}
              onValueChange={(value) => setFormData({ ...formData, banco_tipo_conta: value })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="corrente">Conta Corrente</SelectItem>
                <SelectItem value="poupanca">Conta Poupança</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label htmlFor="banco_pix">Chave PIX</Label>
            <Input
              id="banco_pix"
              value={formData.banco_pix}
              onChange={(e) => setFormData({ ...formData, banco_pix: e.target.value })}
              placeholder="CPF, E-mail, Telefone ou Chave Aleatória"
            />
          </div>
        </div>
      </TabsContent>
    </Tabs>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {employee ? "Editar Colaborador" : "Novo Colaborador"}
            {employee && (
              <Badge variant={isPrestador ? "outline" : "default"}>
                {isPrestador ? (formData.prestador_tipo === "mei" ? "MEI" : "PJ") : "CLT"}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Tipo Selector - only show for new employees */}
          {!employee && renderTipoSelector()}

          {/* Conditional Fields based on type */}
          {isPrestador ? renderPrestadorFields() : renderCLTFields()}

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Salvando..." : employee ? "Atualizar" : "Cadastrar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
