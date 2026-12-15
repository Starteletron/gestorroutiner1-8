import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { 
  ArrowLeft, 
  Save, 
  ChevronRight, 
  ChevronLeft,
  Check,
  Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useViabilidade } from "@/hooks/use-viabilidade";
import { toast } from "sonner";

// Steps components
import IdentificacaoStep from "@/components/app/ferramentas/viabilidade/steps/IdentificacaoStep";
import InvestimentosStep from "@/components/app/ferramentas/viabilidade/steps/InvestimentosStep";
import CustosFixosStep from "@/components/app/ferramentas/viabilidade/steps/CustosFixosStep";
import ProdutosServicosStep from "@/components/app/ferramentas/viabilidade/steps/ProdutosServicosStep";
import RecebimentoStep from "@/components/app/ferramentas/viabilidade/steps/RecebimentoStep";
import TributacaoStep from "@/components/app/ferramentas/viabilidade/steps/TributacaoStep";
import CenariosStep from "@/components/app/ferramentas/viabilidade/steps/CenariosStep";
import ResultadoStep from "@/components/app/ferramentas/viabilidade/steps/ResultadoStep";

const steps = [
  { id: 1, title: "Identificação", description: "Dados gerais do projeto" },
  { id: 2, title: "Investimentos", description: "Aportes iniciais e estrutura" },
  { id: 3, title: "Custos Fixos", description: "Despesas mensais de manutenção" },
  { id: 4, title: "Produtos & Serviços", description: "Precificação e volumes" },
  { id: 5, title: "Recebimento", description: "Formas e prazos de venda" },
  { id: 6, title: "Tributação", description: "Simulação de regimes" },
  { id: 7, title: "Cenários", description: "Conservador, Provável e Otimista" },
  { id: 8, title: "Resultado", description: "Dashboard de viabilidade" },
];

const NovaViabilidade = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { analysis, loading, saving, saveAnalysis, setAnalysis } = useViabilidade(id);
  const [currentStep, setCurrentStep] = useState(1);

  useEffect(() => {
    if (analysis.current_step) {
      setCurrentStep(analysis.current_step);
    }
  }, [analysis.current_step]);

  const handleNext = async (data?: any) => {
    const nextStep = currentStep + 1;
    if (nextStep <= steps.length) {
      const updated = { ...analysis, ...data, current_step: nextStep };
      const saved = await saveAnalysis(updated, true);
      if (saved) {
        setCurrentStep(nextStep);
      }
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const handleSave = async () => {
    await saveAnalysis();
  };

  if (loading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return <IdentificacaoStep data={analysis} onNext={handleNext} />;
      case 2:
        return <InvestimentosStep data={analysis} onNext={handleNext} onBack={handleBack} />;
      case 3:
        return <CustosFixosStep data={analysis} onNext={handleNext} onBack={handleBack} />;
      case 4:
        return <ProdutosServicosStep data={analysis} onNext={handleNext} onBack={handleBack} />;
      case 5:
        return <RecebimentoStep data={analysis} onNext={handleNext} onBack={handleBack} />;
      case 6:
        return <TributacaoStep data={analysis} onNext={handleNext} onBack={handleBack} />;
      case 7:
        return <CenariosStep data={analysis} onNext={handleNext} onBack={handleBack} />;
      case 8:
        return <ResultadoStep data={analysis} onBack={handleBack} />;
      default:
        return null;
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-6 py-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon" 
            className="rounded-full hover:bg-gray-100" 
            onClick={() => navigate("/app/viabilidade")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Nova Análise de Viabilidade</h1>
            <p className="text-xs text-muted-foreground font-light">
              Etapa {currentStep} de {steps.length}: {steps.find(s => s.id === currentStep)?.title}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            size="sm" 
            className="h-9 gap-2 font-normal border-border/60"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar rascunho
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-12">
        <aside className="space-y-1">
          <div className="mb-6">
            <Progress value={analysis.progress} className="h-1.5 bg-muted" />
            <p className="text-[10px] text-muted-foreground mt-2 uppercase tracking-widest font-medium">
              Progresso: {Math.round(analysis.progress)}%
            </p>
          </div>
          
          <nav className="space-y-1">
            {steps.map((step) => {
              const isActive = currentStep === step.id;
              const isCompleted = currentStep > step.id;
              
              return (
                <button
                  key={step.id}
                  onClick={() => isCompleted && setCurrentStep(step.id)}
                  disabled={!isCompleted && !isActive}
                  className={`w-full flex items-start gap-3 p-3 rounded-xl transition-all text-left ${
                    isActive 
                      ? "bg-primary/10 text-primary shadow-sm border border-primary/20" 
                      : isCompleted
                        ? "text-emerald-600 hover:bg-emerald-50/30"
                        : "text-muted-foreground opacity-50 cursor-not-allowed"
                  }`}
                >
                  <div className={`mt-0.5 flex-shrink-0 flex items-center justify-center w-5 h-5 rounded-full border text-[10px] font-bold ${
                    isActive 
                      ? "bg-primary border-primary text-primary-foreground" 
                      : isCompleted
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-muted-foreground"
                  }`}>
                    {isCompleted ? <Check className="h-3 w-3" /> : step.id}
                  </div>
                  <div>
                    <p className={`text-xs font-semibold leading-tight ${isActive ? "text-primary" : ""}`}>
                      {step.title}
                    </p>
                    <p className="text-[10px] opacity-70 mt-0.5 line-clamp-1">
                      {step.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="bg-card border border-border/40 rounded-2xl p-8 shadow-sm">
          {renderStep()}
        </main>
      </div>
    </div>
  );
};

export default NovaViabilidade;