import { useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Search,
  User,
  Mail,
  Phone,
  CreditCard,
  Briefcase,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

type AccessType = "externo" | "interno" | "escritorio";

interface FoundCompany {
  id: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnpj: string;
  tenant_id: string | null;
}

const requestSchema = z.object({
  nome: z.string().trim().min(2, "Nome é obrigatório"),
  email: z.string().trim().email("E-mail inválido"),
  telefone: z.string().optional(),
  cpf: z.string().optional(),
  cargo: z.string().optional(),
});

export function AccessRequestForm({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState(1);
  const [tipo, setTipo] = useState<AccessType | "">("");
  const [cnpjBusca, setCnpjBusca] = useState("");
  const [searching, setSearching] = useState(false);
  const [foundCompany, setFoundCompany] = useState<FoundCompany | null>(null);
  const [searchError, setSearchError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Form fields
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");
  const [cpf, setCpf] = useState("");
  const [cargo, setCargo] = useState("");

  // Escritório fields
  const [escritorioNome, setEscritorioNome] = useState("");
  const [escritorioCnpj, setEscritorioCnpj] = useState("");

  const normalizeCnpjCpf = (v: string) => v.replace(/\D/g, "");

  const handleSearch = async () => {
    const normalized = normalizeCnpjCpf(cnpjBusca);
    if (normalized.length < 11) {
      setSearchError("Informe um CNPJ ou CPF válido.");
      return;
    }
    setSearching(true);
    setSearchError("");
    setFoundCompany(null);

    const { data, error } = await supabase
      .from("companies")
      .select("id, razao_social, nome_fantasia, cnpj, tenant_id")
      .or(`cnpj.eq.${normalized},cpf.eq.${normalized}`)
      .limit(1)
      .maybeSingle();

    setSearching(false);
    if (error || !data) {
      setSearchError("Nenhuma empresa encontrada com esse CNPJ/CPF.");
      return;
    }
    setFoundCompany(data as FoundCompany);
  };

  const handleSubmit = async () => {
    const validation = requestSchema.safeParse({ nome, email, telefone, cpf, cargo });
    if (!validation.success) {
      toast.error(validation.error.errors[0].message);
      return;
    }

    if (tipo === "escritorio" && !escritorioNome.trim()) {
      toast.error("Informe o nome do escritório.");
      return;
    }

    if ((tipo === "externo" || tipo === "interno") && !foundCompany) {
      toast.error("Busque e selecione a empresa primeiro.");
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from("access_requests" as any).insert([
      {
        tipo,
        nome,
        email,
        telefone: telefone || null,
        cpf: cpf || null,
        cargo: cargo || null,
        cnpj_cpf_busca: cnpjBusca ? normalizeCnpjCpf(cnpjBusca) : null,
        company_id: foundCompany?.id || null,
        tenant_id: foundCompany?.tenant_id || null,
        escritorio_nome: tipo === "escritorio" ? escritorioNome : null,
        escritorio_cnpj: tipo === "escritorio" ? normalizeCnpjCpf(escritorioCnpj) : null,
      },
    ]);
    setSubmitting(false);

    if (error) {
      toast.error("Erro ao enviar solicitação. Tente novamente.");
      return;
    }
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="text-center space-y-4 py-4">
        <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
        <h3 className="text-lg font-semibold text-white">Solicitação Enviada!</h3>
        <p className="text-white/50 text-sm leading-relaxed">
          Sua solicitação de acesso foi recebida e será analisada pelo escritório contábil responsável.
          Você receberá uma resposta no e-mail informado.
        </p>
        <Button
          variant="ghost"
          onClick={onBack}
          className="text-sky-400 hover:text-sky-300 hover:bg-white/5 mt-2"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Voltar ao login
        </Button>
      </div>
    );
  }

  // Step 1: Choose type
  if (step === 1) {
    return (
      <div className="space-y-4">
        <div className="mb-2">
          <h3 className="text-lg font-semibold text-white">Solicitar Acesso</h3>
          <p className="text-white/40 text-xs mt-1">Selecione o tipo de acesso desejado</p>
        </div>

        <div className="space-y-2">
          {[
            { value: "externo" as const, label: "Sou cliente", desc: "Funcionário ou sócio de uma empresa que usa o portal.", icon: User },
            { value: "interno" as const, label: "Sou colaborador do escritório", desc: "Trabalho no escritório contábil e preciso de acesso interno.", icon: Briefcase },
            { value: "escritorio" as const, label: "Novo escritório", desc: "Quero cadastrar meu escritório contábil na plataforma.", icon: Building2 },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => { setTipo(opt.value); setStep(tipo === "escritorio" || opt.value === "escritorio" ? 3 : 2); }}
              className={cn(
                "w-full flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all",
                tipo === opt.value
                  ? "border-sky-400/50 bg-sky-400/10"
                  : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/20"
              )}
            >
              <opt.icon className="h-5 w-5 text-sky-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">{opt.label}</p>
                <p className="text-[11px] text-white/40 mt-0.5">{opt.desc}</p>
              </div>
            </button>
          ))}
        </div>

        <Button
          variant="ghost"
          onClick={onBack}
          className="w-full text-white/40 hover:text-white/60 hover:bg-white/5 mt-2"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Voltar ao login
        </Button>
      </div>
    );
  }

  // Step 2: Company search (for externo/interno)
  if (step === 2) {
    return (
      <div className="space-y-4">
        <div className="mb-2">
          <h3 className="text-lg font-semibold text-white">
            {tipo === "interno" ? "Seu escritório" : "Sua empresa"}
          </h3>
          <p className="text-white/40 text-xs mt-1">Informe o CNPJ ou CPF para localizar</p>
        </div>

        <div className="space-y-1.5">
          <Label className="text-white/60 text-xs">CNPJ ou CPF</Label>
          <div className="flex gap-2">
            <Input
              placeholder="00.000.000/0000-00"
              value={cnpjBusca}
              onChange={(e) => setCnpjBusca(e.target.value)}
              className="h-11 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl"
            />
            <Button
              onClick={handleSearch}
              disabled={searching}
              className="h-11 bg-sky-500 hover:bg-sky-400 rounded-xl px-4 shrink-0"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {searchError && (
          <div className="flex items-center gap-2 text-red-400 text-xs p-3 rounded-lg bg-red-500/10 border border-red-500/20">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {searchError}
          </div>
        )}

        {foundCompany && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm">
            <div className="flex items-center gap-2 text-emerald-400 mb-1">
              <CheckCircle2 className="h-4 w-4" />
              <span className="font-medium">Empresa encontrada</span>
            </div>
            <p className="text-white/80 text-xs">{foundCompany.razao_social}</p>
            {foundCompany.nome_fantasia && (
              <p className="text-white/50 text-[11px]">{foundCompany.nome_fantasia}</p>
            )}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <Button
            variant="ghost"
            onClick={() => setStep(1)}
            className="flex-1 text-white/40 hover:text-white/60 hover:bg-white/5"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Voltar
          </Button>
          <Button
            onClick={() => setStep(3)}
            disabled={!foundCompany}
            className="flex-1 bg-sky-500 hover:bg-sky-400 rounded-xl disabled:opacity-40"
          >
            Continuar
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </div>
    );
  }

  // Step 3: Personal info
  return (
    <div className="space-y-3">
      <div className="mb-2">
        <h3 className="text-lg font-semibold text-white">Seus dados</h3>
        <p className="text-white/40 text-xs mt-1">Preencha suas informações pessoais</p>
      </div>

      <div className="space-y-1.5">
        <Label className="text-white/60 text-xs">Nome completo *</Label>
        <div className="relative">
          <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-white/60 text-xs">E-mail *</Label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="seu@email.com" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-white/60 text-xs">Telefone</Label>
          <div className="relative">
            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
            <Input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(00) 00000-0000" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-white/60 text-xs">CPF</Label>
          <div className="relative">
            <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
            <Input value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
          </div>
        </div>
      </div>

      {(tipo === "externo" || tipo === "interno") && (
        <div className="space-y-1.5">
          <Label className="text-white/60 text-xs">Cargo / Função</Label>
          <div className="relative">
            <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
            <Input value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex: Vendedor, Financeiro, RH" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
          </div>
        </div>
      )}

      {tipo === "escritorio" && (
        <>
          <div className="border-t border-white/10 pt-3 mt-3">
            <p className="text-xs font-medium text-white/60 mb-3">Dados do Escritório</p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-white/60 text-xs">Nome do escritório *</Label>
            <div className="relative">
              <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
              <Input value={escritorioNome} onChange={(e) => setEscritorioNome(e.target.value)} placeholder="Nome do escritório" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-white/60 text-xs">CNPJ do escritório</Label>
            <div className="relative">
              <CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
              <Input value={escritorioCnpj} onChange={(e) => setEscritorioCnpj(e.target.value)} placeholder="00.000.000/0000-00" className="pl-10 h-10 bg-white/[0.05] border-white/10 text-white placeholder:text-white/20 rounded-xl" />
            </div>
          </div>
        </>
      )}

      <div className="flex gap-2 pt-2">
        <Button
          variant="ghost"
          onClick={() => setStep(tipo === "escritorio" ? 1 : 2)}
          className="flex-1 text-white/40 hover:text-white/60 hover:bg-white/5"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Voltar
        </Button>
        <Button
          onClick={handleSubmit}
          disabled={submitting}
          className="flex-1 bg-sky-500 hover:bg-sky-400 rounded-xl shadow-lg shadow-sky-500/20"
        >
          {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          Enviar Solicitação
        </Button>
      </div>
    </div>
  );
}
