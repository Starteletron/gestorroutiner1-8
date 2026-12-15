import { AlertTriangle, FileSpreadsheet, Users, Clock, Repeat, ArrowRight } from "lucide-react";

const ProblemsSection = () => {
  const problems = [
    { icon: AlertTriangle, title: "Falta de controle", desc: "Processos, vendas e operações sem visibilidade" },
    { icon: FileSpreadsheet, title: "Planilhas dispersas", desc: "Informações espalhadas e desatualizadas" },
    { icon: Users, title: "Equipe desalinhada", desc: "Sem clareza de responsabilidades" },
    { icon: Clock, title: "Prazos perdidos", desc: "Obrigações e entregas atrasadas" },
    { icon: Repeat, title: "Trabalho manual", desc: "Tarefas repetitivas que consomem tempo" },
  ];

  return (
    <section className="py-20 lg:py-24 bg-slate-50">
      <div className="container px-4">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4 space-y-4">
            <h2 className="font-display text-3xl md:text-4xl font-bold text-slate-900">
              Problemas que resolvemos
            </h2>
            <p className="text-slate-500 text-base leading-relaxed">
              Identificamos os principais desafios de empresas de todos os portes e segmentos — da contabilidade à indústria — e desenvolvemos soluções práticas.
            </p>
            <div className="flex items-center gap-2 text-[#0284C7] text-sm font-semibold">
              <span>Tudo em um só lugar</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {problems.map((problem, index) => (
                <div
                  key={index}
                  className="p-6 rounded-2xl bg-white border border-slate-200 hover:border-[#0284C7]/30 hover:shadow-lg hover:shadow-slate-900/5 transition-all"
                >
                  <div className="w-11 h-11 rounded-xl bg-red-50 flex items-center justify-center mb-4">
                    <problem.icon className="h-5 w-5 text-red-500" />
                  </div>
                  <h3 className="font-semibold text-slate-900 text-base mb-1">{problem.title}</h3>
                  <p className="text-sm text-slate-500">{problem.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProblemsSection;
