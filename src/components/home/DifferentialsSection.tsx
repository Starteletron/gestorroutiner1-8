import { Cloud, Layers, Target, HeartHandshake, TrendingUp, Shield } from "lucide-react";

const DifferentialsSection = () => {
  const differentials = [
    { icon: Cloud, title: "100% Online", desc: "Acesse de qualquer lugar, a qualquer hora" },
    { icon: Layers, title: "Interface simples", desc: "Design intuitivo, fácil de aprender" },
    { icon: Target, title: "Para todos os segmentos", desc: "Contabilidade, comércio, serviços, indústria e mais" },
    { icon: HeartHandshake, title: "Suporte humanizado", desc: "Atendimento real, não robôs" },
    { icon: TrendingUp, title: "Escalável", desc: "Cresce junto com sua empresa" },
    { icon: Shield, title: "Seguro", desc: "Seus dados protegidos e criptografados" },
  ];

  return (
    <section className="py-20 lg:py-24 bg-white">
      <div className="container px-4">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-slate-900 mb-4">
              Por que escolher a Gestor Routiner?
            </h2>
            <p className="text-slate-500 text-base leading-relaxed">
              Combinamos tecnologia moderna com profundo conhecimento do mercado para entregar uma solução que realmente funciona.
            </p>
          </div>

          <div className="lg:col-span-8">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {differentials.map((diff, index) => (
                <div
                  key={index}
                  className="p-6 rounded-2xl border border-slate-200 hover:border-[#0284C7]/30 hover:bg-slate-50 transition-all"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#0284C7]/10 flex items-center justify-center mb-4">
                    <diff.icon className="h-5 w-5 text-[#0284C7]" />
                  </div>
                  <h3 className="font-semibold text-slate-900 text-sm mb-1">{diff.title}</h3>
                  <p className="text-xs text-slate-500">{diff.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DifferentialsSection;
