import { FileText, Users, Cog, BarChart3, Check } from "lucide-react";

const FeaturesSection = () => {
  const pillars = [
    {
      icon: FileText,
      title: "Gestão Empresarial",
      description: "Organize empresas, documentos e obrigações",
      features: ["Múltiplas empresas", "Controle de obrigações", "Documentos organizados", "Processos mapeados"],
    },
    {
      icon: Users,
      title: "Gestão da Equipe",
      description: "Distribua tarefas e acompanhe resultados",
      features: ["Distribuição de tarefas", "Controle de produtividade", "Fluxos internos", "Responsáveis definidos"],
    },
    {
      icon: Cog,
      title: "Automação",
      description: "Reduza trabalho manual com processos inteligentes",
      features: ["Tarefas automáticas", "Alertas de prazos", "Processos inteligentes", "Integrações"],
    },
    {
      icon: BarChart3,
      title: "Visão Gerencial",
      description: "Dashboards e relatórios para decisões",
      features: ["Dashboards visuais", "Relatórios detalhados", "Indicadores chave", "Métricas por empresa"],
    },
  ];

  return (
    <section id="features" className="py-20 lg:py-24 bg-white">
      <div className="container px-4">
        <div className="max-w-2xl mx-auto text-center mb-14">
          <span className="inline-block text-xs font-semibold text-[#0284C7] bg-[#0284C7]/10 border border-[#0284C7]/15 px-4 py-1.5 rounded-full">
            Plataforma Completa
          </span>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-slate-900 mt-5 mb-3">
            O que a plataforma faz
          </h2>
          <p className="text-slate-500">
            Pilares integrados para uma gestão eficiente e moderna — seja qual for o seu segmento.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {pillars.map((pillar, index) => (
            <div
              key={index}
              className="group bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-full hover:border-[#0284C7]/30 hover:shadow-xl hover:shadow-slate-900/5 transition-all"
            >
              <div className="w-12 h-12 rounded-xl bg-[#0284C7]/10 flex items-center justify-center group-hover:bg-[#0284C7] transition-colors">
                <pillar.icon className="h-5 w-5 text-[#0284C7] group-hover:text-white transition-colors" />
              </div>

              <div>
                <h3 className="font-semibold text-slate-900 mb-1">{pillar.title}</h3>
                <p className="text-xs text-slate-500">{pillar.description}</p>
              </div>

              <ul className="space-y-2 pt-3 border-t border-slate-100">
                {pillar.features.map((feature, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-600">
                    <Check className="h-3.5 w-3.5 text-[#0284C7] mt-0.5 shrink-0" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeaturesSection;
