import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Calculator, Percent, Receipt, Building2, ArrowRight, Package, Search, Globe, FileSignature, Database, LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useInternalModules } from "@/hooks/useInternalModules";

const TOOL_META: Record<string, { title: string; description: string; icon: LucideIcon; color: string; bgColor: string }> = {
  viabilidade: {
    title: "Análise de Viabilidade de Negócio",
    description: "Analise investimentos, faturamento, custos, impostos, lucro, capital de giro e retorno de novos negócios.",
    icon: Building2,
    color: "text-blue-600",
    bgColor: "bg-blue-600/10",
  },
  "consulta-ncm": {
    title: "Consulta Tributária por NCM",
    description: "Pesquise por NCM e UF para obter IPI, PIS/COFINS, Desoneração da Folha e ICMS com base legal.",
    icon: Search,
    color: "text-cyan-500",
    bgColor: "bg-cyan-500/10",
  },
  "base-ncm": {
    title: "Base de dados NCM",
    description: "Gerencie a base oficial de NCMs, versões e importações utilizadas nas consultas tributárias.",
    icon: Database,
    color: "text-sky-500",
    bgColor: "bg-sky-500/10",
  },
  aliquotas: {
    title: "Tabela de Alíquotas Interestaduais",
    description: "Consulta inteligente das alíquotas interestaduais de ICMS, matriz por UF, simulador de DIFAL/FCP e base versionada.",
    icon: Globe,
    color: "text-teal-500",
    bgColor: "bg-teal-500/10",
  },
  "proposta-servico": {
    title: "Gerador de Propostas de Serviço",
    description: "Crie propostas de uso do sistema ou de serviços contábeis e exporte em PDF.",
    icon: FileSignature,
    color: "text-rose-500",
    bgColor: "bg-rose-500/10",
  },
  "reducao-base": {
    title: "Cálculo de Redução de Base",
    description: "Cálculo do imposto considerando a redução de base de cálculo.",
    icon: Percent,
    color: "text-emerald-500",
    bgColor: "bg-emerald-500/10",
  },
  rescisao: {
    title: "Cálculo de Rescisão",
    description: "Cálculo detalhado de rescisões trabalhistas (CLT 2024) com demonstrativo em PDF.",
    icon: Calculator,
    color: "text-amber-500",
    bgColor: "bg-amber-500/10",
  },
};

// Ferramentas ainda em desenvolvimento (sem módulo/rota própria)
const EM_DESENVOLVIMENTO = [
  {
    title: "Estudo Tributário",
    description: "Análise comparativa entre regimes com detalhamento de itens (NCM/CST/CFOP).",
    icon: Package,
    color: "text-indigo-500",
    bgColor: "bg-indigo-500/10",
    path: "/app/ferramentas/estudo-tributario",
  },
  {
    title: "Cálculo de Difal",
    description: "Cálculo do Diferencial de Alíquota (DIFAL) nas operações interestaduais.",
    icon: Calculator,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    path: "#",
  },
  {
    title: "Cálculo de Impostos (ICMS, PIS, Cofins, IRPJ e CSLL)",
    description: "Calculadora unificada para impostos federais e estaduais.",
    icon: Receipt,
    color: "text-orange-500",
    bgColor: "bg-orange-500/10",
    path: "#",
  },
  {
    title: "Cálculo de Simples Nacional",
    description: "Cálculo simplificado baseado nos anexos do Simples Nacional.",
    icon: Building2,
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
    path: "#",
  },
];

const Ferramentas = () => {
  const navigate = useNavigate();
  const { modules } = useInternalModules();

  // Submódulos de Ferramentas liberados para o usuário
  const tools = useMemo(() => {
    const habilitadas = modules
      .filter((m) => m.parent === "ferramentas" && TOOL_META[m.id])
      .map((m) => ({ ...TOOL_META[m.id], path: m.path }));
    return [...habilitadas, ...EM_DESENVOLVIMENTO];
  }, [modules]);

  const handleToolClick = (tool: { title: string; path: string }) => {
    if (tool.path !== "#") {
      navigate(tool.path);
    } else {
      toast.info(`Ferramenta ${tool.title} em desenvolvimento.`);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold text-foreground font-display">Ferramentas</h1>
        <p className="text-muted-foreground mt-2">
          Utilize nossas calculadoras e simuladores para auxiliar no seu dia a dia tributário.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {tools.map((tool, index) => (
          <Card 
            key={index} 
            className="group cursor-pointer hover:shadow-xl transition-all duration-300 border-border/50 hover:border-primary/50 bg-card/50 backdrop-blur-sm"
            onClick={() => handleToolClick(tool)}
          >
            <CardHeader className="flex flex-row items-center gap-4 pb-2">
              <div className={`p-3 rounded-xl ${tool.bgColor} ${tool.color} group-hover:scale-110 transition-transform duration-300`}>
                <tool.icon className="h-6 w-6" />
              </div>
              <CardTitle className="text-xl group-hover:text-primary transition-colors font-display">{tool.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <CardDescription className="text-sm leading-relaxed min-h-[40px] text-muted-foreground/80">
                {tool.description}
              </CardDescription>
              <div className="mt-4 flex items-center text-sm font-semibold text-primary opacity-0 group-hover:opacity-100 transition-all transform translate-x-[-10px] group-hover:translate-x-0">
                Acessar ferramenta
                <ArrowRight className="ml-2 h-4 w-4" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default Ferramentas;