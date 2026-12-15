import { Check, Star, Phone, Shield, Users, BarChart3, Zap, ArrowRight, MessageCircle, MonitorDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PRODUCTS, SITE_CONFIG } from "@/lib/constants";
import startcLogo from "@/assets/startc-logo.png";
import { Link } from "react-router-dom";

const product = PRODUCTS[0];

const highlights = [
  { icon: Shield, label: "Controle Total", desc: "Todos os departamentos integrados" },
  { icon: Users, label: "Multiusuário", desc: "Permissões por módulo e cargo" },
  { icon: BarChart3, label: "Dashboards", desc: "Relatórios em tempo real" },
  { icon: Zap, label: "Automação", desc: "Workflows fiscais automatizados" },
];

const Produtos = () => {
  const handleWhatsApp = (message: string) => {
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <div className="bg-white text-slate-900 font-body py-20 lg:py-28 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(2,132,199,0.10)_0%,rgba(255,255,255,0)_70%)]" />

      <div className="container px-4 relative z-10">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0284C7]/10 border border-[#0284C7]/20 text-sm font-semibold text-[#0284C7] mb-6">
            <Star className="h-3.5 w-3.5 fill-current" />
            Nosso produto
          </div>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900 mb-4 leading-tight">
            Tecnologia que <span className="text-[#0284C7]">transforma</span> a gestão da sua empresa
          </h1>
          <p className="text-slate-600 text-lg leading-relaxed">
            Uma plataforma para escritórios de contabilidade, comércio, serviços e indústria —
            do fiscal ao financeiro, das vendas ao estoque.
          </p>
        </div>

        {/* Product card */}
        <div className="max-w-6xl mx-auto">
          <div className="rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 p-6 md:p-10">
            <div className="grid lg:grid-cols-[300px_1fr] gap-10 lg:gap-14 items-start">
              {/* Left — logo + CTA */}
              <div className="flex flex-col items-center text-center lg:sticky lg:top-28">
                <div className="relative">
                  <div className="absolute inset-0 bg-[#0284C7]/15 rounded-full blur-3xl scale-75" />
                  <img
                    src={startcLogo}
                    alt={`Logo do ${product.name}`}
                    className="relative z-10 w-40 h-40 lg:w-52 lg:h-52 object-contain"
                  />
                </div>
                <h2 className="font-display text-2xl lg:text-3xl font-bold text-slate-900 mt-6">
                  {product.name}
                </h2>
                <p className="text-[#0284C7] font-semibold text-sm mt-1">{product.tagline}</p>

                {product.badge && (
                  <span className="mt-4 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0284C7]/10 border border-[#0284C7]/20 text-xs font-semibold text-[#0284C7]">
                    <Star className="h-3 w-3 fill-current" />
                    {product.badge}
                  </span>
                )}

                <Button
                  onClick={() => handleWhatsApp(`Olá! Quero saber mais sobre o ${product.name}.`)}
                  className="gap-2 mt-6 w-full max-w-[260px] bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold rounded-xl py-6 group"
                >
                  <Phone className="h-4 w-4" />
                  Falar com a gente
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </Button>
              </div>

              {/* Right — description, highlights, features */}
              <div className="space-y-8">
                <p className="text-slate-600 text-lg leading-relaxed">{product.description}</p>

                <div className="grid sm:grid-cols-2 gap-4">
                  {highlights.map((item, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0284C7]/10">
                        <item.icon className="h-5 w-5 text-[#0284C7]" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{item.label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <p className="text-xs font-bold text-slate-400 mb-4 uppercase tracking-wider">
                    Funcionalidades
                  </p>
                  <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-3">
                    {product.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <Check className="h-4 w-4 text-[#0284C7] shrink-0 mt-1" />
                        <span className="text-sm text-slate-600 leading-relaxed">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chamada para a página de download */}
        <div className="max-w-6xl mx-auto mt-12">
          <div className="rounded-3xl border border-slate-200 bg-slate-50/70 p-8 md:p-10 flex flex-col md:flex-row md:items-center gap-6 justify-between">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-2xl bg-[#0284C7]/10 flex items-center justify-center shrink-0">
                <MonitorDown className="h-6 w-6 text-[#0284C7]" />
              </div>
              <div>
                <h2 className="font-display text-xl md:text-2xl font-bold text-slate-900">
                  Use o PDV no computador, mesmo sem internet
                </h2>
                <p className="text-slate-600 mt-2 max-w-xl leading-relaxed">
                  Baixe a versão desktop para Windows e veja o passo a passo completo de instalação.
                </p>
              </div>
            </div>
            <Link
              to="/download"
              className="group inline-flex items-center justify-center gap-2 px-6 py-4 bg-[#0284C7] text-white font-bold rounded-xl hover:bg-[#0369A1] transition-colors shrink-0"
            >
              Ver como baixar o PDV
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="max-w-6xl mx-auto mt-12">
          <div className="rounded-3xl bg-slate-900 p-8 md:p-12 text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-72 h-72 bg-[#0284C7]/25 rounded-full blur-[100px] -mr-24 -mt-24" />
            <div className="relative z-10 space-y-5">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
                Quer ver o sistema funcionando?
              </h2>
              <p className="text-slate-400 max-w-xl mx-auto">
                Agende uma demonstração gratuita e veja como o Gestor Routiner se adapta ao seu segmento.
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4 pt-2">
                <button
                  onClick={() => handleWhatsApp("Olá! Gostaria de agendar uma demonstração do Gestor Routiner.")}
                  className="group inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#0284C7] text-white font-bold rounded-xl hover:bg-[#0369A1] transition-colors"
                >
                  Agendar demonstração
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </button>
                <button
                  onClick={() => handleWhatsApp("Olá! Gostaria de falar com um especialista.")}
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-white/10 text-white border border-white/15 font-bold rounded-xl hover:bg-white/20 transition-colors"
                >
                  <MessageCircle className="h-5 w-5" />
                  Falar com especialista
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Produtos;
