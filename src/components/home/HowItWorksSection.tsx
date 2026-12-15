import { UserPlus, Building2, Settings, Zap, BarChart3 } from "lucide-react";

const HowItWorksSection = () => {
  const steps = [
    { icon: UserPlus, number: "01", title: "Crie sua conta", desc: "Cadastro rápido e simples" },
    { icon: Building2, number: "02", title: "Cadastre empresas", desc: "Uma ou várias, sem limite" },
    { icon: Settings, number: "03", title: "Configure processos", desc: "Defina fluxos e responsáveis" },
    { icon: Zap, number: "04", title: "Ative automações", desc: "Deixe o sistema trabalhar" },
    { icon: BarChart3, number: "05", title: "Acompanhe resultados", desc: "Dashboards em tempo real" },
  ];

  return (
    <section className="py-20 lg:py-24 bg-slate-50">
      <div className="container px-4">
        <div className="text-center max-w-xl mx-auto mb-14">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-slate-900 mb-3">Como funciona</h2>
          <p className="text-slate-500 text-base">
            Em 5 passos simples você transforma a gestão da sua empresa.
          </p>
        </div>

        <div className="relative">
          <div className="hidden lg:block absolute top-8 left-[10%] right-[10%] h-px bg-slate-200" />
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-8">
            {steps.map((step, index) => (
              <div key={index} className="relative text-center">
                <div className="relative z-10 w-16 h-16 mx-auto rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center mb-4">
                  <step.icon className="h-6 w-6 text-[#0284C7]" />
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#0284C7] text-white text-xs font-bold flex items-center justify-center">
                    {index + 1}
                  </span>
                </div>
                <h3 className="font-semibold text-slate-900 text-base mb-1">{step.title}</h3>
                <p className="text-sm text-slate-500">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HowItWorksSection;
