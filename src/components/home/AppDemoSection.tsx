import { useState } from "react";
import { cn } from "@/lib/utils";
import startcLogo from "@/assets/startc-logo.png";
import {
  LayoutDashboard, Users, Building2, MessageSquare, UserCircle, ShoppingCart, ChevronRight
} from "lucide-react";

const APP_SCREENS = [
  {
    id: "resumo", label: "Resumo Financeiro", icon: LayoutDashboard,
    image: "/app-screens/resumo-financeiro.png",
    description: "Visão imediata de receitas, despesas e saldo do mês, com lançamentos rápidos direto pelo celular.",
    highlights: ["Receitas e despesas", "Filtro por mês", "Lançamento rápido"]
  },
  {
    id: "dashboard", label: "Indicadores", icon: ShoppingCart,
    image: "/app-screens/dashboard-financeiro.png",
    description: "Indicadores de custos fixos, variáveis, faturamento e comprometimento, com evolução dos últimos 6 meses.",
    highlights: ["Evolução financeira", "Gastos por categoria", "Comprometimento"]
  },
  {
    id: "vendas", label: "Vendas", icon: ShoppingCart,
    image: "/app-screens/vendas-mobile.png",
    description: "Acompanhe as vendas realizadas, valores e status de cada pedido em tempo real, no modo claro ou escuro.",
    highlights: ["Pedidos em tempo real", "Valores por venda", "Modo escuro"]
  },
  {
    id: "clientes", label: "Clientes", icon: Users,
    image: "/app-screens/clientes-mobile.png",
    description: "Gestão completa da carteira de clientes com dados cadastrais, contato, situação e edição rápida.",
    highlights: ["Carteira completa", "Situação em dia", "Edição rápida"]
  },
  {
    id: "cadastro", label: "Minha Empresa", icon: Building2,
    image: "/app-screens/cadastro-empresa.png",
    description: "Todos os dados cadastrais e fiscais da empresa reunidos, com solicitação de alteração em um toque.",
    highlights: ["Regime tributário", "Atividades econômicas", "Solicitar alteração"]
  },
  {
    id: "chat", label: "Suporte", icon: MessageSquare,
    image: "/app-screens/chat-suporte.png",
    description: "Fale direto com o escritório pelo chat integrado, com histórico completo das conversas.",
    highlights: ["Chat integrado", "Histórico", "Resposta rápida"]
  },
  {
    id: "perfil", label: "Perfil", icon: UserCircle,
    image: "/app-screens/perfil-usuario.png",
    description: "Perfil do usuário com dados pessoais, conta verificada e seleção de idioma (PT, EN e 中文).",
    highlights: ["Conta verificada", "Multi-idioma", "Dados pessoais"]
  },
];

const AppDemoSection = () => {
  const [activeScreen, setActiveScreen] = useState(APP_SCREENS[0]);

  return (
    <section className="py-20 lg:py-24 bg-slate-50 overflow-hidden">
      <div className="container px-4">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <span className="inline-block text-xs font-semibold text-[#0284C7] bg-[#0284C7]/10 border border-[#0284C7]/15 px-4 py-1.5 rounded-full mb-5">
            Conheça o App
          </span>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-slate-900 mb-4">
            Tudo que você precisa, <span className="text-[#0284C7]">na palma da mão</span>
          </h2>
          <p className="text-slate-500 text-lg">
            Explore as funcionalidades do Gestor Routiner e veja como ele pode transformar a gestão do seu escritório.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 lg:gap-6 items-center max-w-6xl mx-auto">
          {/* Menu Options */}
          <div className="lg:col-span-3 order-2 lg:order-1">
            <div className="grid grid-cols-3 lg:grid-cols-1 gap-2">
              {APP_SCREENS.map((screen) => {
                const Icon = screen.icon;
                const isActive = activeScreen.id === screen.id;
                return (
                  <button
                    key={screen.id}
                    onClick={() => setActiveScreen(screen)}
                    className={cn(
                      "flex items-center gap-3 p-3 lg:p-4 rounded-xl text-left transition-all duration-300",
                      "border hover:border-[#0284C7]/30 hover:bg-[#0284C7]/5",
                      isActive
                        ? "bg-white border-[#0284C7]/40 shadow-md shadow-slate-900/5"
                        : "bg-white/70 border-slate-200"
                    )}
                  >
                    <div className={cn(
                      "flex h-9 w-9 lg:h-10 lg:w-10 items-center justify-center rounded-lg transition-colors shrink-0",
                      isActive ? "bg-[#0284C7] text-white" : "bg-[#0284C7]/10 text-[#0284C7]"
                    )}>
                      <Icon className="h-4 w-4 lg:h-5 lg:w-5" />
                    </div>
                    <div className="flex-1 min-w-0 hidden lg:block">
                      <span className={cn(
                        "font-medium text-sm block truncate",
                        isActive ? "text-[#0284C7]" : "text-slate-700"
                      )}>
                        {screen.label}
                      </span>
                    </div>
                    {isActive && <ChevronRight className="h-4 w-4 text-[#0284C7] hidden lg:block" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phone Mockup */}
          <div className="lg:col-span-5 order-1 lg:order-2 flex justify-center">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-b from-[#0284C7]/20 to-[#0284C7]/5 rounded-[4rem] blur-3xl scale-110" />
              <div className="relative w-[260px] md:w-[300px] h-[530px] md:h-[610px] bg-gradient-to-b from-gray-800 to-gray-900 rounded-[3rem] p-[6px] shadow-2xl shadow-slate-900/20">
                <div className="relative w-full h-full bg-gray-900 rounded-[2.6rem] overflow-hidden border-[3px] border-gray-700/50">
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 w-28 h-7 bg-black rounded-full z-10 flex items-center justify-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-gray-700" />
                    <div className="w-3 h-3 rounded-full bg-gray-800 ring-1 ring-gray-700" />
                  </div>
                  <div className="absolute top-0 left-0 right-0 h-12 bg-gradient-to-b from-black/30 to-transparent z-[5]" />
                  <div className="w-full h-full bg-background overflow-hidden">
                    <img src={activeScreen.image} alt={activeScreen.label} className="w-full h-full object-cover object-top transition-all duration-500 ease-out" />
                  </div>
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-32 h-1 bg-white/30 rounded-full z-10" />
                </div>
              </div>
              <div className="absolute -top-3 -right-3 bg-[#0284C7] text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg shadow-[#0284C7]/30 z-20">
                App Mobile
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="lg:col-span-4 order-3 text-center lg:text-left">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                {(() => {
                  const Icon = activeScreen.icon;
                  return (
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0284C7]/10 border border-[#0284C7]/15">
                      <Icon className="h-6 w-6 text-[#0284C7]" />
                    </div>
                  );
                })()}
                <div className="text-left">
                  <h3 className="text-xl font-bold text-slate-900">{activeScreen.label}</h3>
                  <p className="text-xs text-[#0284C7] font-medium">Gestor Routiner</p>
                </div>
              </div>
              <p className="text-slate-500 leading-relaxed text-sm mb-5 text-left">{activeScreen.description}</p>
              <div className="space-y-2 mb-6">
                {activeScreen?.highlights?.map((highlight, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#0284C7]" />
                    <span className="text-sm text-slate-700">{highlight}</span>
                  </div>
                ))}
              </div>
              <div className="pt-5 border-t border-slate-100">
                <div className="flex items-center">
                  <img src={startcLogo} alt="" className="h-14 w-14 object-contain -mr-2" />
                  <div className="text-left">
                    <p className="text-sm font-semibold text-slate-900">Gestor <span className="text-[#0284C7]">Routiner</span></p>
                    <p className="text-xs text-slate-400">Disponível para iOS e Android</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AppDemoSection;
