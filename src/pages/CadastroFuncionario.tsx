import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Building2, User, Briefcase, FileText, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { ReorderableTabsList } from "@/components/ui/reorderable-tabs-list";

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

const getInitialFormData = () => ({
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
  vale_transporte: false,
  dependentes: "0",
  // Prestador fields
  tipo_colaborador: "clt",
  prestador_tipo: "",
  cnpj: "",
  razao_social: "",
  nome_fantasia: "",
  inscricao_municipal: "",
  data_inicio_contrato: "",
  valor_contrato: "",
});

export default function CadastroFuncionario() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tokenValid, setTokenValid] = useState(false);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string>("");
  const [formData, setFormData] = useState(getInitialFormData());

  const tipoColaborador = formData.tipo_colaborador;
  const isPrestador = tipoColaborador === "prestador";

  useEffect(() => {
    const validateToken = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase.rpc("validate_registration_token", {
          p_token: token,
        });

        if (error) throw error;

        if (data && data.length > 0 && data[0].is_valid) {
          setTokenValid(true);
          setCompanyId(data[0].company_id);
          setCompanyName(data[0].company_name || "Empresa");
        }
      } catch (error) {
        console.error("Error validating token:", error);
      } finally {
        setLoading(false);
      }
    };

    validateToken();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!companyId) {
      toast.error("Token inválido");
      return;
    }

    if (!formData.nome) {
      toast.error("Nome é obrigatório");
      return;
    }

    if (isPrestador && !formData.cnpj) {
      toast.error("CNPJ é obrigatório para prestadores");
      return;
    }

    if (!isPrestador && !formData.cpf) {
      toast.error("CPF é obrigatório");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        company_id: companyId,
        nome: formData.nome,
        cpf: formData.cpf || null,
        email: formData.email || null,
        telefone: formData.telefone || null,
        cargo: formData.cargo || null,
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
        status: "pendente", // Pending review
        data_admissao: new Date().toISOString().split("T")[0],
      };

      if (isPrestador) {
        payload.prestador_tipo = formData.prestador_tipo || null;
        payload.cnpj = formData.cnpj || null;
        payload.razao_social = formData.razao_social || null;
        payload.nome_fantasia = formData.nome_fantasia || null;
        payload.inscricao_municipal = formData.inscricao_municipal || null;
        payload.data_inicio_contrato = formData.data_inicio_contrato || null;
        payload.valor_contrato = formData.valor_contrato ? parseFloat(formData.valor_contrato) : null;
        payload.tipo_contrato = "PJ";
      } else {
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
        payload.vale_transporte = formData.vale_transporte;
        payload.dependentes = formData.dependentes ? parseInt(formData.dependentes) : 0;
        payload.tipo_contrato = "CLT";
      }

      const { error } = await supabase.from("employees").insert(payload as any);
      if (error) throw error;

      setSubmitted(true);
      toast.success("Cadastro enviado com sucesso!");
    } catch (error: any) {
      console.error("Error submitting:", error);
      toast.error(error.message || "Erro ao enviar cadastro");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Validando link...</p>
        </div>
      </div>
    );
  }

  if (!tokenValid) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 p-3 bg-destructive/10 rounded-full w-fit">
              <AlertCircle className="h-8 w-8 text-destructive" />
            </div>
            <CardTitle>Link Inválido ou Expirado</CardTitle>
            <CardDescription>
              Este link de cadastro não é válido ou já expirou. 
              Por favor, solicite um novo link ao departamento responsável.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background to-muted p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 p-3 bg-green-500/10 rounded-full w-fit">
              <CheckCircle className="h-8 w-8 text-green-500" />
            </div>
            <CardTitle>Cadastro Enviado!</CardTitle>
            <CardDescription>
              Seus dados foram enviados com sucesso para {companyName}. 
              O departamento responsável irá revisar e entrar em contato.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const renderTipoSelector = () => (
    <div className="flex gap-4 p-4 border rounded-lg bg-muted/30">
      <button
        type="button"
        onClick={() => setFormData({ ...formData, tipo_colaborador: "clt", prestador_tipo: "" })}
        className={`flex-1 p-4 rounded-lg border-2 transition-all ${
          !isPrestador
            ? "border-primary bg-primary/10"
            : "border-muted-foreground/20 hover:border-muted-foreground/40"
        }`}
      >
        <div className="flex flex-col items-center gap-2">
          <User className={`h-8 w-8 ${!isPrestador ? "text-primary" : "text-muted-foreground"}`} />
          <span className={`font-medium ${!isPrestador ? "text-primary" : "text-muted-foreground"}`}>
            Funcionário CLT
          </span>
        </div>
      </button>
      <button
        type="button"
        onClick={() => setFormData({ ...formData, tipo_colaborador: "prestador" })}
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
        </div>
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <Card>
          <CardHeader className="text-center border-b">
            <div className="mx-auto mb-2">
              <Badge variant="outline" className="text-sm">
                {companyName}
              </Badge>
            </div>
            <CardTitle className="text-2xl">Cadastro de Colaborador</CardTitle>
            <CardDescription>
              Preencha seus dados para completar o cadastro
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {renderTipoSelector()}

              {isPrestador ? (
                // Prestador Form
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <Label>Tipo de Prestador *</Label>
                      <div className="flex gap-4 mt-2">
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, prestador_tipo: "pj" })}
                          className={`flex-1 p-3 rounded-lg border-2 transition-all ${
                            formData.prestador_tipo === "pj"
                              ? "border-primary bg-primary/10"
                              : "border-muted-foreground/20"
                          }`}
                        >
                          PJ (Pessoa Jurídica)
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, prestador_tipo: "mei" })}
                          className={`flex-1 p-3 rounded-lg border-2 transition-all ${
                            formData.prestador_tipo === "mei"
                              ? "border-primary bg-primary/10"
                              : "border-muted-foreground/20"
                          }`}
                        >
                          MEI
                        </button>
                      </div>
                    </div>
                  </div>

                  <Tabs defaultValue="empresa" className="w-full">
                    <ReorderableTabsList groupKey="CadastroFuncionario" className="grid w-full grid-cols-3">
                      <TabsTrigger value="empresa">Empresa</TabsTrigger>
                      <TabsTrigger value="endereco">Endereço</TabsTrigger>
                      <TabsTrigger value="banco">Dados Bancários</TabsTrigger>
                    </ReorderableTabsList>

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
                        <div className="col-span-2">
                          <Label htmlFor="nome">Nome do Responsável *</Label>
                          <Input
                            id="nome"
                            value={formData.nome}
                            onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                          />
                        </div>
                        <div>
                          <Label htmlFor="cpf">CPF do Responsável</Label>
                          <Input
                            id="cpf"
                            value={formData.cpf}
                            onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                          />
                        </div>
                        <div>
                          <Label htmlFor="email">E-mail</Label>
                          <Input
                            id="email"
                            type="email"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          />
                        </div>
                        <div>
                          <Label htmlFor="telefone">Telefone</Label>
                          <Input
                            id="telefone"
                            value={formData.telefone}
                            onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                          />
                        </div>
                        <div>
                          <Label htmlFor="cargo">Função/Serviço</Label>
                          <Input
                            id="cargo"
                            value={formData.cargo}
                            onChange={(e) => setFormData({ ...formData, cargo: e.target.value })}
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
                                <SelectItem key={uf} value={uf}>{uf}</SelectItem>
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
                          />
                        </div>
                      </div>
                    </TabsContent>
                  </Tabs>
                </>
              ) : (
                // CLT Form
                <Tabs defaultValue="dados" className="w-full">
                  <ReorderableTabsList groupKey="CadastroFuncionario_2" className="grid w-full grid-cols-4">
                    <TabsTrigger value="dados">Dados Pessoais</TabsTrigger>
                    <TabsTrigger value="documentos">Documentos</TabsTrigger>
                    <TabsTrigger value="endereco">Endereço</TabsTrigger>
                    <TabsTrigger value="banco">Dados Bancários</TabsTrigger>
                  </ReorderableTabsList>

                  <TabsContent value="dados" className="space-y-4 mt-4">
                    <div className="grid grid-cols-2 gap-4">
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
                        <Label htmlFor="cpf">CPF *</Label>
                        <Input
                          id="cpf"
                          value={formData.cpf}
                          onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label htmlFor="data_nascimento">Data de Nascimento</Label>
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
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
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
                        <Label htmlFor="naturalidade">Naturalidade</Label>
                        <Input
                          id="naturalidade"
                          value={formData.naturalidade}
                          onChange={(e) => setFormData({ ...formData, naturalidade: e.target.value })}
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
                              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="email">E-mail</Label>
                        <Input
                          id="email"
                          type="email"
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label htmlFor="telefone">Telefone</Label>
                        <Input
                          id="telefone"
                          value={formData.telefone}
                          onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                        />
                      </div>
                      <div className="col-span-2">
                        <Label htmlFor="nome_mae">Nome da Mãe</Label>
                        <Input
                          id="nome_mae"
                          value={formData.nome_mae}
                          onChange={(e) => setFormData({ ...formData, nome_mae: e.target.value })}
                        />
                      </div>
                      <div className="col-span-2">
                        <Label htmlFor="nome_pai">Nome do Pai</Label>
                        <Input
                          id="nome_pai"
                          value={formData.nome_pai}
                          onChange={(e) => setFormData({ ...formData, nome_pai: e.target.value })}
                        />
                      </div>
                      <div>
                        <Label htmlFor="cargo">Cargo Pretendido</Label>
                        <Input
                          id="cargo"
                          value={formData.cargo}
                          onChange={(e) => setFormData({ ...formData, cargo: e.target.value })}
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
                      <div className="flex items-center gap-2">
                        <Switch
                          id="vale_transporte"
                          checked={formData.vale_transporte}
                          onCheckedChange={(checked) => setFormData({ ...formData, vale_transporte: checked })}
                        />
                        <Label htmlFor="vale_transporte">Opta por Vale Transporte</Label>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="documentos" className="space-y-4 mt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="col-span-2">
                        <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                          <FileText className="h-4 w-4" /> RG
                        </h4>
                      </div>
                      <div>
                        <Label htmlFor="rg">Número do RG</Label>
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
                              <SelectItem key={uf} value={uf}>{uf}</SelectItem>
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

                      <div className="col-span-2 mt-4">
                        <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                          <Briefcase className="h-4 w-4" /> CTPS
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
                        <Label htmlFor="ctps_uf">UF</Label>
                        <Select
                          value={formData.ctps_uf}
                          onValueChange={(value) => setFormData({ ...formData, ctps_uf: value })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            {UF_OPTIONS.map((uf) => (
                              <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="pis_pasep">PIS/PASEP</Label>
                        <Input
                          id="pis_pasep"
                          value={formData.pis_pasep}
                          onChange={(e) => setFormData({ ...formData, pis_pasep: e.target.value })}
                        />
                      </div>

                      <div className="col-span-2 mt-4">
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

                      <div className="col-span-2 mt-4">
                        <h4 className="font-medium text-sm mb-2">Reservista (se aplicável)</h4>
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

                      <div className="col-span-2 mt-4">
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
                              <SelectItem key={cat} value={cat}>{cat}</SelectItem>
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

                  <TabsContent value="endereco" className="space-y-4 mt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="endereco_cep">CEP</Label>
                        <Input
                          id="endereco_cep"
                          value={formData.endereco_cep}
                          onChange={(e) => setFormData({ ...formData, endereco_cep: e.target.value })}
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
                              <SelectItem key={uf} value={uf}>{uf}</SelectItem>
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
                        />
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              )}

              <div className="flex justify-end pt-4 border-t">
                <Button type="submit" disabled={submitting} className="min-w-[150px]">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    "Enviar Cadastro"
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
