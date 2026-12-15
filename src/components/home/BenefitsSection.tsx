import { Zap, Clock, Users, FileCheck, Smartphone, Truck } from "lucide-react";

const BenefitsSection = () => {
  const benefits = [
    { icon: Zap, title: "Menos retrabalho", desc: "Processos otimizados e sem duplicidade" },
    { icon: FileCheck, title: "Mais organização", desc: "Tudo documentado e rastreável" },
    { icon: Users, title: "Equipe alinhada", desc: "Clareza nas responsabilidades" },
    { icon: Clock, title: "Prazos sob controle", desc: "Alertas e acompanhamento automático" },
    { icon: Smartphone, title: "App para o cliente", desc: "Documentos, impostos e solicitações na palma da mão" },
    { icon: Truck, title: "Controle logístico", desc: "Acompanhe entregas e expedições em tempo real" },
  ];

  return (
    <section className="py-20 lg:py-24 bg-white">
      <div className="container px-4">
        <div className="grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-slate-900 mb-4">
              Benefícios reais para sua empresa
            </h2>
            <p className="text-slate-500 text-base leading-relaxed mb-6">
              Nossa plataforma foi desenvolvida com foco em produtividade e resultados tangíveis — para escritórios contábeis, comércio, serviços e indústria.
            </p>
            <div className="flex items-center gap-3">
              <div className="flex -space-x-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="w-9 h-9 rounded-full bg-[#0284C7]/10 border-2 border-white flex items-center justify-center">
                    <span className="text-xs text-[#0284C7] font-semibold">{i}</span>
                  </div>
                ))}
              </div>
              <span className="text-xs text-slate-400">Empresas de vários segmentos já utilizam</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="grid sm:grid-cols-2 gap-4">
              {benefits.map((benefit, index) => (
                <div
                  key={index}
                  className="flex items-start gap-4 p-5 rounded-2xl bg-slate-50 border border-slate-200 hover:border-[#0284C7]/30 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#0284C7]/10 flex items-center justify-center shrink-0">
                    <benefit.icon className="h-5 w-5 text-[#0284C7]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900 text-base">{benefit.title}</h3>
                    <p className="text-sm text-slate-500">{benefit.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BenefitsSection;
