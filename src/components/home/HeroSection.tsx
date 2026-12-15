import { ArrowRight, Play, LayoutDashboard, FileText, Users, TrendingUp } from "lucide-react";
import { SITE_CONFIG } from "@/lib/constants";
import heroBg from "@/assets/hero-bg.jpg";

const HeroSection = () => {
  const handleDemo = () => {
    const message = "Olá! Gostaria de solicitar uma demonstração da plataforma.";
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const scrollToFeatures = () => {
    document.getElementById("features")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="relative pt-32 pb-24 overflow-hidden bg-white">
      {/* Banner como background atrás de toda a seção */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          src={heroBg}
          alt="Equipe usando o Gestor Routiner para gerir empresas, obrigações e vendas"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        {/* Véu claro: forte à esquerda para o texto ficar legível e fora do centro da foto */}
        <div className="absolute inset-0 bg-gradient-to-r from-white via-white/85 to-white/10" />
        <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-white/60" />
      </div>

      {/* Soft blue glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_20%_10%,rgba(2,132,199,0.10)_0%,rgba(255,255,255,0)_70%)]" />

      <div className="container px-4 relative z-10">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Left — content */}
          <div className="text-left">

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0284C7]/10 border border-[#0284C7]/20 text-sm font-semibold text-[#0284C7] mb-6">
              <span className="flex h-2 w-2 rounded-full bg-[#0284C7]" />
              Plataforma de gestão para todo tipo de empresa
            </div>

            <h1 className="font-display text-4xl md:text-5xl lg:text-[3.4rem] font-bold text-slate-900 leading-[1.08] mb-6">
              Toda a gestão da sua empresa em{" "}
              <span className="text-[#0284C7]">um só sistema</span>
            </h1>

            <p className="text-lg text-slate-600 max-w-xl mb-8 leading-relaxed">
              Uma única plataforma para escritórios de contabilidade, comércio, serviços e indústria.
              Gerencie múltiplas empresas, obrigações, vendas, estoque e equipe em um só lugar.
            </p>

            <div className="flex flex-wrap items-center gap-2 mb-8">
              {["Escritórios contábeis", "Comércio", "Serviços", "Indústria"].map((seg) => (
                <span
                  key={seg}
                  className="px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600"
                >
                  {seg}
                </span>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <button
                onClick={handleDemo}
                className="group inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#0284C7] text-white font-bold rounded-xl hover:bg-[#0369A1] transition-colors text-base"
              >
                Solicitar demonstração
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </button>
              <button
                onClick={scrollToFeatures}
                className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white text-slate-900 font-bold rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors text-base"
              >
                <Play className="h-4 w-4 text-[#0284C7]" />
                Conhecer funcionalidades
              </button>
            </div>

            <p className="mt-6 text-xs text-slate-400">Sem compromisso • Suporte especializado</p>
          </div>

          {/* Right — destaque flutuante sobre o banner */}
          <div className="relative hidden lg:block">
            <div className="flex flex-col items-start gap-3 lg:items-end">
              {["Multiempresas", "Fiscal & Obrigações", "Vendas & Estoque"].map((t) => (
                <span
                  key={t}
                  className="px-4 py-2 rounded-lg bg-white/80 backdrop-blur-md border border-slate-200 text-sm font-semibold text-slate-800 shadow-sm"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>


        {/* Dashboard preview mockup */}
        <div className="mt-20 max-w-5xl mx-auto">
          <div className="relative rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 overflow-hidden">
            {/* Browser bar */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50">
              <span className="w-3 h-3 rounded-full bg-red-400" />
              <span className="w-3 h-3 rounded-full bg-amber-400" />
              <span className="w-3 h-3 rounded-full bg-emerald-400" />
              <div className="ml-4 flex-1 max-w-sm h-6 rounded-md bg-white border border-slate-200 flex items-center px-3">
                <span className="text-[10px] text-slate-400">app.gestorroutiner.com.br</span>
              </div>
            </div>
            {/* App body */}
            <div className="flex">
              <div className="hidden md:flex w-14 flex-col items-center gap-4 py-6 border-r border-slate-100 bg-slate-50/60">
                <LayoutDashboard className="h-5 w-5 text-[#0284C7]" />
                <FileText className="h-5 w-5 text-slate-300" />
                <Users className="h-5 w-5 text-slate-300" />
                <TrendingUp className="h-5 w-5 text-slate-300" />
              </div>
              <div className="flex-1 p-6 space-y-5 bg-white">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="h-3 w-32 rounded bg-slate-200" />
                    <div className="h-2 w-20 rounded bg-slate-100 mt-2" />
                  </div>
                  <div className="h-8 w-24 rounded-lg bg-[#0284C7]/90" />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                    <div className="h-2 w-16 rounded bg-slate-200 mb-3" />
                    <div className="h-5 w-24 rounded bg-[#0284C7]/80" />
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                    <div className="h-2 w-16 rounded bg-slate-200 mb-3" />
                    <div className="h-5 w-20 rounded bg-emerald-400/80" />
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                    <div className="h-2 w-16 rounded bg-slate-200 mb-3" />
                    <div className="h-5 w-16 rounded bg-slate-300" />
                  </div>
                </div>
                {/* Chart */}
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                  <div className="flex items-end gap-2 h-28">
                    {[40, 65, 50, 80, 60, 95, 70, 88, 55, 100, 75, 90].map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t-md bg-gradient-to-t from-[#0284C7]/30 to-[#0284C7]"
                        style={{ height: `${h}%` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
          {/* Glow under mockup */}
          <div className="mx-auto -mt-6 h-24 w-2/3 bg-[#0284C7]/15 blur-[80px] rounded-full" />
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
