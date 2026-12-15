import { ArrowRight, MessageCircle, Sparkles } from "lucide-react";
import { SITE_CONFIG } from "@/lib/constants";

const CTASection = () => {
  const handleDemo = () => {
    const message = "Olá! Gostaria de solicitar uma demonstração da plataforma.";
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const handleSpecialist = () => {
    const message = "Olá! Gostaria de falar com um especialista sobre a plataforma.";
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <section className="py-20 lg:py-24 bg-white">
      <div className="container px-4">
        <div className="max-w-5xl mx-auto">
          <div className="relative bg-slate-900 rounded-[2.5rem] p-10 md:p-16 overflow-hidden text-center">
            <div className="absolute top-0 right-0 w-72 h-72 bg-[#0284C7]/25 rounded-full blur-[100px] -mr-24 -mt-24" />
            <div className="absolute bottom-0 left-0 w-56 h-56 bg-[#0284C7]/15 rounded-full blur-[90px] -ml-20 -mb-20" />

            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10">
                <Sparkles className="h-4 w-4 text-[#38BDF8]" />
                <span className="text-sm font-medium text-[#38BDF8]">Transforme sua gestão</span>
              </div>

              <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-white leading-tight">
                Pronto para levar sua empresa ao{" "}
                <span className="text-[#38BDF8]">próximo nível</span>?
              </h2>

              <p className="text-slate-400 text-lg max-w-2xl mx-auto leading-relaxed">
                Agende uma demonstração gratuita e descubra como o Gestor Routiner
                pode otimizar processos, equipe e resultados da sua empresa — em qualquer segmento.
              </p>

              <div className="flex flex-col sm:flex-row justify-center gap-4 pt-4">
                <button
                  onClick={handleDemo}
                  className="group inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#0284C7] text-white font-bold rounded-xl hover:bg-[#0369A1] transition-colors text-base"
                >
                  Solicitar Demonstração
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </button>
                <button
                  onClick={handleSpecialist}
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white/10 text-white border border-white/15 font-bold rounded-xl hover:bg-white/20 transition-colors text-base"
                >
                  <MessageCircle className="h-5 w-5" />
                  Falar com Especialista
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTASection;
