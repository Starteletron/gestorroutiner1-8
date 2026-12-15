import { useState, useEffect, useId } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useClient } from "@/contexts/ClientContext";
import { useClientThemeClasses } from "@/hooks/useClientThemeClasses";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  Save,
  Loader2,
  User,
  Briefcase,
  MapPin,
  CreditCard,
  FileText,
  Calendar,
  Car,
  Trash2,
  Percent,
} from "lucide-react";

const EMPTY_FORM = {
  nome: "",
  cpf: "",
  rg: "",
  rg_orgao_emissor: "",
  rg_uf: "",
  rg_data_emissao: "",
  data_nascimento: "",
  sexo: "",
  estado_civil: "",
  nacionalidade: "",
  naturalidade: "",
  nome_mae: "",
  nome_pai: "",
  escolaridade: "",
  email: "",
  telefone: "",
  cargo: "",
  departamento: "",
  tipo_contrato: "",
  tipo_colaborador: "",
  tipo_salario: "",
  salario_base: "",
  valor_contrato: "",
  data_admissao: "",
  data_demissao: "",
  data_inicio_contrato: "",
  data_fim_contrato: "",
  horario_trabalho: "",
  jornada_trabalho: "",
  cbo: "",
  pis_pasep: "",
  ctps_numero: "",
  ctps_serie: "",
  ctps_uf: "",
  ctps_data_emissao: "",
  titulo_eleitor: "",
  titulo_zona: "",
  titulo_secao: "",
  reservista: "",
  reservista_categoria: "",
  cnh_numero: "",
  cnh_categoria: "",
  cnh_validade: "",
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
  banco_tipo_conta: "",
  banco_pix: "",
  dependentes: "",
  vale_transporte: false,
  is_seller: false,
  commission_percent: "",
  tem_diaria: false,
  valor_diaria: "",
  diaria_presenca_modo: "atividade",
  transport_allowance: "",
  food_allowance: "",
  observacoes: "",
  status: "ativo",
};

type FormData = typeof EMPTY_FORM;

const ClienteFuncionarioDetalhe = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { selectedCompany } = useClient();
  const { isDark, theme } = useClientThemeClasses();
  const queryClient = useQueryClient();
  const isNew = id === "novo";
  // O layout mantém uma cópia da página para celular e outra para computador: os ids precisam ser únicos por cópia.
  const uid = useId();

  const [form, setForm] = useState<FormData>({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);

  const { data: employee, isLoading } = useQuery({
    queryKey: ["employee-detail", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !isNew && !!id,
  });

  // Com vigências cadastradas, o percentual vem delas (Lava-Jato > Comissões) e não do cadastro.
  const { data: commissionRates = [] } = useQuery({
    queryKey: ["employee-commission-rates", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("employee_commission_rates")
        .select("id, vigente_desde, percent, washing_percent, addon_percent")
        .eq("employee_id", id!)
        .order("vigente_desde", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !isNew && !!id,
  });
  const currentRate = commissionRates[0];

  useEffect(() => {
    if (employee) {
      setForm({
        nome: employee.nome || "",
        cpf: employee.cpf || "",
        rg: employee.rg || "",
        rg_orgao_emissor: employee.rg_orgao_emissor || "",
        rg_uf: employee.rg_uf || "",
        rg_data_emissao: employee.rg_data_emissao || "",
        data_nascimento: employee.data_nascimento || "",
        sexo: employee.sexo || "",
        estado_civil: employee.estado_civil || "",
        nacionalidade: employee.nacionalidade || "",
        naturalidade: employee.naturalidade || "",
        nome_mae: employee.nome_mae || "",
        nome_pai: employee.nome_pai || "",
        escolaridade: employee.escolaridade || "",
        email: employee.email || "",
        telefone: employee.telefone || "",
        cargo: employee.cargo || "",
        departamento: employee.departamento || "",
        tipo_contrato: employee.tipo_contrato || "",
        tipo_colaborador: employee.tipo_colaborador || "",
        tipo_salario: employee.tipo_salario || "",
        salario_base: employee.salario_base?.toString() || "",
        valor_contrato: employee.valor_contrato?.toString() || "",
        data_admissao: employee.data_admissao || "",
        data_demissao: employee.data_demissao || "",
        data_inicio_contrato: employee.data_inicio_contrato || "",
        data_fim_contrato: employee.data_fim_contrato || "",
        horario_trabalho: employee.horario_trabalho || "",
        jornada_trabalho: employee.jornada_trabalho || "",
        cbo: employee.cbo || "",
        pis_pasep: employee.pis_pasep || "",
        ctps_numero: employee.ctps_numero || "",
        ctps_serie: employee.ctps_serie || "",
        ctps_uf: employee.ctps_uf || "",
        ctps_data_emissao: employee.ctps_data_emissao || "",
        titulo_eleitor: employee.titulo_eleitor || "",
        titulo_zona: employee.titulo_zona || "",
        titulo_secao: employee.titulo_secao || "",
        reservista: employee.reservista || "",
        reservista_categoria: employee.reservista_categoria || "",
        cnh_numero: employee.cnh_numero || "",
        cnh_categoria: employee.cnh_categoria || "",
        cnh_validade: employee.cnh_validade || "",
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
        banco_tipo_conta: employee.banco_tipo_conta || "",
        banco_pix: employee.banco_pix || "",
        dependentes: employee.dependentes?.toString() || "",
        vale_transporte: employee.vale_transporte ?? false,
        is_seller: employee.is_seller ?? false,
        commission_percent: employee.commission_percent?.toString() ?? "",
        tem_diaria: employee.tem_diaria ?? false,
        valor_diaria: employee.valor_diaria ? employee.valor_diaria.toString() : "",
        diaria_presenca_modo: employee.diaria_presenca_modo || "atividade",
        transport_allowance: employee.transport_allowance ? employee.transport_allowance.toString() : "",
        food_allowance: employee.food_allowance ? employee.food_allowance.toString() : "",
        observacoes: employee.observacoes || "",
        status: employee.status || "ativo",
      });
    }
  }, [employee]);

  const set = (key: keyof FormData, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    if (!selectedCompany?.id) return;
    if (!form.nome.trim()) {
      toast.error("Nome é obrigatório.");
      return;
    }
    if (!form.data_admissao && isNew) {
      toast.error("Data de admissão é obrigatória.");
      return;
    }

    const commission = Number(form.commission_percent) || 0;
    if (commission < 0 || commission > 100) {
      toast.error("Informe uma comissão entre 0 e 100%.");
      return;
    }
    const money = [form.valor_diaria, form.transport_allowance, form.food_allowance].map((v) => Number(v) || 0);
    if (money.some((v) => v < 0)) {
      toast.error("Diária e benefícios não podem ser negativos.");
      return;
    }
    if (form.tem_diaria && money[0] <= 0) {
      toast.error("Informe o valor da diária.");
      return;
    }

    setSaving(true);
    const payload = {
      company_id: selectedCompany.id,
      nome: form.nome,
      cpf: form.cpf || null,
      rg: form.rg || null,
      rg_orgao_emissor: form.rg_orgao_emissor || null,
      rg_uf: form.rg_uf || null,
      rg_data_emissao: form.rg_data_emissao || null,
      data_nascimento: form.data_nascimento || null,
      sexo: form.sexo || null,
      estado_civil: form.estado_civil || null,
      nacionalidade: form.nacionalidade || null,
      naturalidade: form.naturalidade || null,
      nome_mae: form.nome_mae || null,
      nome_pai: form.nome_pai || null,
      escolaridade: form.escolaridade || null,
      email: form.email || null,
      telefone: form.telefone || null,
      cargo: form.cargo || null,
      departamento: form.departamento || null,
      tipo_contrato: form.tipo_contrato || null,
      tipo_colaborador: form.tipo_colaborador || null,
      tipo_salario: form.tipo_salario || null,
      salario_base: form.salario_base ? Number(form.salario_base) : null,
      valor_contrato: form.valor_contrato ? Number(form.valor_contrato) : null,
      data_admissao: form.data_admissao || (employee?.data_admissao ?? new Date().toISOString().slice(0, 10)),
      data_demissao: form.data_demissao || null,
      data_inicio_contrato: form.data_inicio_contrato || null,
      data_fim_contrato: form.data_fim_contrato || null,
      horario_trabalho: form.horario_trabalho || null,
      jornada_trabalho: form.jornada_trabalho || null,
      cbo: form.cbo || null,
      pis_pasep: form.pis_pasep || null,
      ctps_numero: form.ctps_numero || null,
      ctps_serie: form.ctps_serie || null,
      ctps_uf: form.ctps_uf || null,
      ctps_data_emissao: form.ctps_data_emissao || null,
      titulo_eleitor: form.titulo_eleitor || null,
      titulo_zona: form.titulo_zona || null,
      titulo_secao: form.titulo_secao || null,
      reservista: form.reservista || null,
      reservista_categoria: form.reservista_categoria || null,
      cnh_numero: form.cnh_numero || null,
      cnh_categoria: form.cnh_categoria || null,
      cnh_validade: form.cnh_validade || null,
      endereco_rua: form.endereco_rua || null,
      endereco_numero: form.endereco_numero || null,
      endereco_complemento: form.endereco_complemento || null,
      endereco_bairro: form.endereco_bairro || null,
      endereco_cidade: form.endereco_cidade || null,
      endereco_uf: form.endereco_uf || null,
      endereco_cep: form.endereco_cep || null,
      banco_codigo: form.banco_codigo || null,
      banco_agencia: form.banco_agencia || null,
      banco_conta: form.banco_conta || null,
      banco_tipo_conta: form.banco_tipo_conta || null,
      banco_pix: form.banco_pix || null,
      dependentes: form.dependentes ? Number(form.dependentes) : null,
      vale_transporte: form.vale_transporte,
      is_seller: form.is_seller,
      // Com vigência, o percentual é mantido pelo histórico de comissões.
      ...(currentRate ? {} : { commission_percent: commission }),
      tem_diaria: form.tem_diaria,
      valor_diaria: money[0],
      diaria_presenca_modo: form.diaria_presenca_modo,
      transport_allowance: money[1],
      food_allowance: money[2],
      observacoes: form.observacoes || null,
      status: form.status,
    };

    try {
      if (isNew) {
        const { error } = await supabase.from("employees").insert([payload]);
        if (error) throw error;
        toast.success("Funcionário cadastrado com sucesso!");
        navigate("/cliente/funcionarios");
      } else {
        const { error } = await supabase.from("employees").update(payload).eq("id", id!);
        if (error) throw error;
        toast.success("Dados atualizados com sucesso!");
      }
      queryClient.invalidateQueries({ queryKey: ["client-employees"] });
      queryClient.invalidateQueries({ queryKey: ["employee-detail", id] });
      queryClient.invalidateQueries({ queryKey: ["employees-payroll"] });
      queryClient.invalidateQueries({ queryKey: ["lavajato-washers"] });
    } catch (error: any) {
      toast.error(error.message || "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  };

  if (isLoading && !isNew) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const inputCn = cn(isDark && "bg-white/5 border-white/15 text-white");
  const labelCn = cn("text-xs", isDark && "text-white");

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/cliente/funcionarios")}
            className={cn(isDark && "text-white hover:bg-white/10")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className={cn("text-xl font-bold", isDark ? "text-white" : "text-foreground")}>
              {isNew ? "Novo Funcionário" : form.nome || "Funcionário"}
            </h1>
            {!isNew && (
              <div className="flex items-center gap-2 mt-0.5">
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px]",
                    form.status === "ativo"
                      ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/10"
                      : "border-red-500/30 text-red-400 bg-red-500/10"
                  )}
                >
                  {form.status === "ativo" ? "Ativo" : "Inativo"}
                </Badge>
                {form.cargo && (
                  <span className={cn("text-xs", theme.textSecondary)}>{form.cargo}</span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isNew && (
            <div className="flex items-center gap-2 mr-4">
              <Label className={cn("text-xs", isDark && "text-white")}>Ativo</Label>
              <Switch
                checked={form.status === "ativo"}
                onCheckedChange={(checked) => set("status", checked ? "ativo" : "inativo")}
              />
            </div>
          )}
          <Button onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar
          </Button>
        </div>
      </div>

      {/* Dados Pessoais */}
      <Section icon={User} title="Dados Pessoais" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <Label className={labelCn}>Nome completo *</Label>
            <Input value={form.nome} onChange={(e) => set("nome", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>CPF</Label>
            <Input value={form.cpf} onChange={(e) => set("cpf", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>RG</Label>
            <Input value={form.rg} onChange={(e) => set("rg", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Órgão Emissor</Label>
            <Input value={form.rg_orgao_emissor} onChange={(e) => set("rg_orgao_emissor", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>UF Emissão</Label>
            <Input value={form.rg_uf} onChange={(e) => set("rg_uf", e.target.value)} className={inputCn} maxLength={2} />
          </div>
          <div>
            <Label className={labelCn}>Data de Nascimento</Label>
            <Input type="date" value={form.data_nascimento} onChange={(e) => set("data_nascimento", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Sexo</Label>
            <Select value={form.sexo} onValueChange={(v) => set("sexo", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="M">Masculino</SelectItem>
                <SelectItem value="F">Feminino</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className={labelCn}>Estado Civil</Label>
            <Select value={form.estado_civil} onValueChange={(v) => set("estado_civil", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                <SelectItem value="casado">Casado(a)</SelectItem>
                <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                <SelectItem value="uniao_estavel">União Estável</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className={labelCn}>Nacionalidade</Label>
            <Input value={form.nacionalidade} onChange={(e) => set("nacionalidade", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Naturalidade</Label>
            <Input value={form.naturalidade} onChange={(e) => set("naturalidade", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Nome da Mãe</Label>
            <Input value={form.nome_mae} onChange={(e) => set("nome_mae", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Nome do Pai</Label>
            <Input value={form.nome_pai} onChange={(e) => set("nome_pai", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Escolaridade</Label>
            <Select value={form.escolaridade} onValueChange={(v) => set("escolaridade", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="fundamental_incompleto">Fundamental Incompleto</SelectItem>
                <SelectItem value="fundamental_completo">Fundamental Completo</SelectItem>
                <SelectItem value="medio_incompleto">Médio Incompleto</SelectItem>
                <SelectItem value="medio_completo">Médio Completo</SelectItem>
                <SelectItem value="superior_incompleto">Superior Incompleto</SelectItem>
                <SelectItem value="superior_completo">Superior Completo</SelectItem>
                <SelectItem value="pos_graduacao">Pós-Graduação</SelectItem>
                <SelectItem value="mestrado">Mestrado</SelectItem>
                <SelectItem value="doutorado">Doutorado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className={labelCn}>E-mail</Label>
            <Input value={form.email} onChange={(e) => set("email", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Telefone</Label>
            <Input value={form.telefone} onChange={(e) => set("telefone", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Dependentes</Label>
            <Input type="number" value={form.dependentes} onChange={(e) => set("dependentes", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* Dados Profissionais */}
      <Section icon={Briefcase} title="Dados Profissionais" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label className={labelCn}>Cargo</Label>
            <Input value={form.cargo} onChange={(e) => set("cargo", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Departamento</Label>
            <Input value={form.departamento} onChange={(e) => set("departamento", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>CBO</Label>
            <Input value={form.cbo} onChange={(e) => set("cbo", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Tipo de Colaborador</Label>
            <Select value={form.tipo_colaborador} onValueChange={(v) => set("tipo_colaborador", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="clt">CLT</SelectItem>
                <SelectItem value="pj">PJ</SelectItem>
                <SelectItem value="estagiario">Estagiário</SelectItem>
                <SelectItem value="temporario">Temporário</SelectItem>
                <SelectItem value="autonomo">Autônomo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className={labelCn}>Tipo de Contrato</Label>
            <Select value={form.tipo_contrato} onValueChange={(v) => set("tipo_contrato", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="indeterminado">Indeterminado</SelectItem>
                <SelectItem value="determinado">Determinado</SelectItem>
                <SelectItem value="experiencia">Experiência</SelectItem>
                <SelectItem value="intermitente">Intermitente</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className={labelCn}>Tipo de Salário</Label>
            <Select value={form.tipo_salario} onValueChange={(v) => set("tipo_salario", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mensal">Mensal</SelectItem>
                <SelectItem value="hora">Por Hora</SelectItem>
                <SelectItem value="tarefa">Por Tarefa</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className={labelCn}>Salário Base (R$)</Label>
            <Input type="number" step="0.01" value={form.salario_base} onChange={(e) => set("salario_base", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Valor do Contrato (R$)</Label>
            <Input type="number" step="0.01" value={form.valor_contrato} onChange={(e) => set("valor_contrato", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Horário de Trabalho</Label>
            <Input value={form.horario_trabalho} onChange={(e) => set("horario_trabalho", e.target.value)} placeholder="08:00 - 18:00" className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Jornada de Trabalho</Label>
            <Input value={form.jornada_trabalho} onChange={(e) => set("jornada_trabalho", e.target.value)} placeholder="44h semanais" className={inputCn} />
          </div>
          <div className="flex items-center gap-3 pt-5">
            <Switch checked={form.vale_transporte} onCheckedChange={(v) => set("vale_transporte", v)} />
            <Label className={labelCn}>Vale Transporte</Label>
          </div>
        </div>
      </Section>

      {/* Comissão, diária e benefícios */}
      <Section icon={Percent} title="Comissão, Diária e Benefícios" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center gap-3 md:pt-5">
            <Switch id={`${uid}-emp-is-seller`} checked={form.is_seller} onCheckedChange={(v) => set("is_seller", v)} />
            <Label htmlFor={`${uid}-emp-is-seller`} className={labelCn}>Recebe comissão (lavador / vendedor)</Label>
          </div>
          <div>
            <Label htmlFor={`${uid}-emp-commission`} className={labelCn}>Comissão (%)</Label>
            <Input
              id={`${uid}-emp-commission`}
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={currentRate ? String(currentRate.percent) : form.commission_percent}
              onChange={(e) => set("commission_percent", e.target.value)}
              disabled={!!currentRate}
              className={inputCn}
            />
          </div>
          <p className={cn("text-xs md:pt-6", theme.textSecondary)}>
            {currentRate
              ? `Percentual definido pela vigência desde ${currentRate.vigente_desde.slice(5, 7)}/${currentRate.vigente_desde.slice(0, 4)} (lavagens ${currentRate.washing_percent ?? currentRate.percent}% · adicionais ${currentRate.addon_percent ?? currentRate.percent}%). Para mudar, use Lava-Jato > Comissões.`
              : "Vale para as próximas lavagens. Quem recebe comissão aparece na lista de lavadores do Lava-Jato."}
          </p>

          <div className="flex items-center gap-3 md:pt-5">
            <Switch id={`${uid}-emp-tem-diaria`} checked={form.tem_diaria} onCheckedChange={(v) => set("tem_diaria", v)} />
            <Label htmlFor={`${uid}-emp-tem-diaria`} className={labelCn}>Recebe diária</Label>
          </div>
          <div>
            <Label htmlFor={`${uid}-emp-valor-diaria`} className={labelCn}>Valor da diária (R$)</Label>
            <Input id={`${uid}-emp-valor-diaria`} type="number" min="0" step="0.01" value={form.valor_diaria} onChange={(e) => set("valor_diaria", e.target.value)} disabled={!form.tem_diaria} className={inputCn} />
          </div>
          <div>
            <Label htmlFor={`${uid}-emp-diaria-modo`} className={labelCn}>Dias de diária</Label>
            <Select value={form.diaria_presenca_modo} onValueChange={(v) => set("diaria_presenca_modo", v)} disabled={!form.tem_diaria}>
              <SelectTrigger id={`${uid}-emp-diaria-modo`} className={inputCn}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="atividade">Dias com lavagem ou adicional dele</SelectItem>
                <SelectItem value="manual">Informados à mão na folha (Salários)</SelectItem>
                <SelectItem value="ponto" disabled>Pelo ponto (em breve)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor={`${uid}-emp-vt`} className={labelCn}>Vale-transporte (R$ por mês)</Label>
            <Input id={`${uid}-emp-vt`} type="number" min="0" step="0.01" value={form.transport_allowance} onChange={(e) => set("transport_allowance", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label htmlFor={`${uid}-emp-va`} className={labelCn}>Vale-alimentação (R$ por mês)</Label>
            <Input id={`${uid}-emp-va`} type="number" min="0" step="0.01" value={form.food_allowance} onChange={(e) => set("food_allowance", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* Datas */}
      <Section icon={Calendar} title="Datas do Contrato" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <Label className={labelCn}>Data de Admissão *</Label>
            <Input type="date" value={form.data_admissao} onChange={(e) => set("data_admissao", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Data de Demissão</Label>
            <Input type="date" value={form.data_demissao} onChange={(e) => set("data_demissao", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Início do Contrato</Label>
            <Input type="date" value={form.data_inicio_contrato} onChange={(e) => set("data_inicio_contrato", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Fim do Contrato</Label>
            <Input type="date" value={form.data_fim_contrato} onChange={(e) => set("data_fim_contrato", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* Documentos */}
      <Section icon={FileText} title="Documentos" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label className={labelCn}>PIS/PASEP</Label>
            <Input value={form.pis_pasep} onChange={(e) => set("pis_pasep", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>CTPS Número</Label>
            <Input value={form.ctps_numero} onChange={(e) => set("ctps_numero", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>CTPS Série</Label>
            <Input value={form.ctps_serie} onChange={(e) => set("ctps_serie", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>CTPS UF</Label>
            <Input value={form.ctps_uf} onChange={(e) => set("ctps_uf", e.target.value)} className={inputCn} maxLength={2} />
          </div>
          <div>
            <Label className={labelCn}>CTPS Data Emissão</Label>
            <Input type="date" value={form.ctps_data_emissao} onChange={(e) => set("ctps_data_emissao", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Título de Eleitor</Label>
            <Input value={form.titulo_eleitor} onChange={(e) => set("titulo_eleitor", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Zona</Label>
            <Input value={form.titulo_zona} onChange={(e) => set("titulo_zona", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Seção</Label>
            <Input value={form.titulo_secao} onChange={(e) => set("titulo_secao", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Reservista</Label>
            <Input value={form.reservista} onChange={(e) => set("reservista", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Categoria Reservista</Label>
            <Input value={form.reservista_categoria} onChange={(e) => set("reservista_categoria", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* CNH */}
      <Section icon={Car} title="CNH" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label className={labelCn}>Número da CNH</Label>
            <Input value={form.cnh_numero} onChange={(e) => set("cnh_numero", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Categoria</Label>
            <Input value={form.cnh_categoria} onChange={(e) => set("cnh_categoria", e.target.value)} placeholder="AB" className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Validade</Label>
            <Input type="date" value={form.cnh_validade} onChange={(e) => set("cnh_validade", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* Endereço */}
      <Section icon={MapPin} title="Endereço" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <Label className={labelCn}>Rua</Label>
            <Input value={form.endereco_rua} onChange={(e) => set("endereco_rua", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Número</Label>
            <Input value={form.endereco_numero} onChange={(e) => set("endereco_numero", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Complemento</Label>
            <Input value={form.endereco_complemento} onChange={(e) => set("endereco_complemento", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Bairro</Label>
            <Input value={form.endereco_bairro} onChange={(e) => set("endereco_bairro", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Cidade</Label>
            <Input value={form.endereco_cidade} onChange={(e) => set("endereco_cidade", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>UF</Label>
            <Input value={form.endereco_uf} onChange={(e) => set("endereco_uf", e.target.value)} className={inputCn} maxLength={2} />
          </div>
          <div>
            <Label className={labelCn}>CEP</Label>
            <Input value={form.endereco_cep} onChange={(e) => set("endereco_cep", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* Dados Bancários */}
      <Section icon={CreditCard} title="Dados Bancários" isDark={isDark}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label className={labelCn}>Código do Banco</Label>
            <Input value={form.banco_codigo} onChange={(e) => set("banco_codigo", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Agência</Label>
            <Input value={form.banco_agencia} onChange={(e) => set("banco_agencia", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Conta</Label>
            <Input value={form.banco_conta} onChange={(e) => set("banco_conta", e.target.value)} className={inputCn} />
          </div>
          <div>
            <Label className={labelCn}>Tipo de Conta</Label>
            <Select value={form.banco_tipo_conta} onValueChange={(v) => set("banco_tipo_conta", v)}>
              <SelectTrigger className={inputCn}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="corrente">Corrente</SelectItem>
                <SelectItem value="poupanca">Poupança</SelectItem>
                <SelectItem value="salario">Salário</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="md:col-span-2">
            <Label className={labelCn}>Chave PIX</Label>
            <Input value={form.banco_pix} onChange={(e) => set("banco_pix", e.target.value)} className={inputCn} />
          </div>
        </div>
      </Section>

      {/* Observações */}
      <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
        <CardHeader className="pb-3">
          <CardTitle className={cn("text-sm flex items-center gap-2", isDark && "text-white")}>
            Observações
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            value={form.observacoes}
            onChange={(e) => set("observacoes", e.target.value)}
            rows={4}
            className={inputCn}
            placeholder="Anotações gerais sobre o funcionário..."
          />
        </CardContent>
      </Card>

      {/* Bottom save */}
      <div className="flex justify-end pb-8">
        <Button onClick={handleSave} disabled={saving} size="lg">
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
          {isNew ? "Cadastrar Funcionário" : "Salvar Alterações"}
        </Button>
      </div>
    </div>
  );
};

function Section({
  icon: Icon,
  title,
  isDark,
  children,
}: {
  icon: typeof User;
  title: string;
  isDark: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn(isDark && "bg-white/[0.04] border-white/10")}>
      <CardHeader className="pb-3">
        <CardTitle className={cn("text-sm flex items-center gap-2", isDark && "text-white")}>
          <Icon className="h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default ClienteFuncionarioDetalhe;
