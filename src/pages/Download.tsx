import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  MonitorDown,
  FolderOpen,
  MousePointerClick,
  LogIn,
  Sparkles,
  Cpu,
  HardDrive,
  Wifi,
  ShieldQuestion,
  ShieldAlert,
  Info,
  ArrowRight,
  Phone,
} from "lucide-react";
import DesktopDownloadSection from "@/components/home/DesktopDownloadSection";
import { SITE_CONFIG } from "@/lib/constants";

const steps = [
  {
    icon: MonitorDown,
    title: "1. Baixe o arquivo",
    desc: "Clique no botão “Baixar (.zip)” acima. O download começa direto no seu navegador.",
  },
  {
    icon: FolderOpen,
    title: "2. Extraia o .zip",
    desc: "Clique com o botão direito no arquivo baixado e escolha “Extrair tudo”. Sugestão de pasta: C:\\GestorRoutiner.",
  },
  {
    icon: MousePointerClick,
    title: "3. Execute o programa",
    desc: "Abra a pasta extraída e execute “GestorRoutiner PDV.exe”. Se o Windows exibir o aviso do SmartScreen, clique em “Mais informações” → “Executar assim mesmo”. Se aparecer “O controle inteligente de aplicativos bloqueou…”, siga as instruções destacadas abaixo.",
  },
  {
    icon: LogIn,
    title: "4. Faça login",
    desc: "Entre com o mesmo e-mail e senha do sistema web. Sem login o PDV não abre — é assim que garantimos a segurança dos seus dados.",
  },
  {
    icon: Sparkles,
    title: "5. Crie um atalho (opcional)",
    desc: "Botão direito no executável → “Enviar para” → “Área de trabalho (criar atalho)” para abrir o PDV com um clique.",
  },
];

const unblockOptions = [
  {
    n: "1",
    title: "Desbloquear o arquivo",
    desc: "Clique com o botão direito no .zip baixado → “Propriedades” → marque “Desbloquear” → “Aplicar”. Depois extraia novamente e execute o programa.",
  },
  {
    n: "2",
    title: "Desativar o bloqueio",
    desc: "Se ainda bloquear, abra Segurança do Windows → “Controle de aplicativos e navegador” → “Controle inteligente de aplicativos” → Configurações → selecione “Desativado”. Execute o programa normalmente.",
  },
  {
    n: "3",
    title: "Usar pelo navegador",
    desc: "Prefere não alterar nada no Windows? O PDV também pode ser usado direto pelo navegador em gestorroutiner.com, sem instalar nada.",
  },
];

const requirements = [
  { icon: Cpu, title: "Windows 10 ou 11", desc: "Versão 64 bits" },
  { icon: HardDrive, title: "~500 MB livres", desc: "Espaço em disco para o aplicativo" },
  { icon: Wifi, title: "Internet no 1º acesso", desc: "Depois o PDV funciona offline" },
];

const faqs = [
  {
    q: "O Windows avisou que o aplicativo é desconhecido. É seguro?",
    a: "Sim. O aviso do SmartScreen aparece porque o instalador ainda não possui assinatura digital comercial. Clique em “Mais informações” e depois em “Executar assim mesmo”.",
  },
  {
    q: "Apareceu “O controle inteligente de aplicativos bloqueou um aplicativo que pode não ser seguro”. Como resolver?",
    a: "Esse é o Controle Inteligente de Aplicativos (Smart App Control) do Windows 11 — diferente do SmartScreen, ele não oferece a opção “Executar assim mesmo”. Faça assim: 1) clique com o botão direito no arquivo .zip baixado → Propriedades → marque “Desbloquear” → Aplicar, e extraia novamente; 2) se ainda bloquear, abra Segurança do Windows → Controle de aplicativos e navegador → Controle inteligente de aplicativos → Configurações e selecione “Desativado” (essa mudança é definitiva no Windows; só reative reinstalando o sistema); 3) alternativa sem desativar nada: use o PDV pelo navegador em gestorroutiner.com. O bloqueio ocorre apenas porque o executável ainda não tem certificado de assinatura digital comercial — o arquivo é o mesmo publicado por nós.",
  },
  {
    q: "Como funciona a venda sem internet?",
    a: "O PDV guarda as vendas no próprio computador e envia tudo automaticamente para o sistema assim que a conexão voltar. Os demais módulos (fiscal, financeiro, estoque) continuam pelo navegador.",
  },
  {
    q: "Posso instalar em mais de um computador?",
    a: "Pode. Basta repetir o processo em cada máquina e entrar com o login do usuário responsável por aquele caixa.",
  },
  {
    q: "Como atualizo para uma nova versão?",
    a: "Volte a esta página, baixe o arquivo mais recente e substitua a pasta antiga. Seus dados sincronizados permanecem no sistema.",
  },
  {
    q: "O botão de download não iniciou. E agora?",
    a: "Verifique se o navegador bloqueou a janela pop-up. Se o botão estiver como “Disponível em breve”, a versão ainda não foi publicada — fale com o suporte.",
  },
];

const Download = () => {
  useEffect(() => {
    document.title = "Download do PDV para Windows | Gestor Routiner";
    const setMeta = (name: string, content: string) => {
      let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("name", name);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };
    setMeta(
      "description",
      "Baixe o aplicativo do Gestor Routiner PDV para Windows e siga o passo a passo de instalação. Vendas offline com sincronização automática.",
    );

    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Gestor Routiner PDV",
      operatingSystem: "Windows 10, Windows 11",
      applicationCategory: "BusinessApplication",
      offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
    });
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, []);

  const handleWhatsApp = () =>
    window.open(
      `https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(
        "Olá! Preciso de ajuda para instalar o Gestor Routiner PDV no computador.",
      )}`,
      "_blank",
    );

  return (
    <div className="bg-white text-slate-900 font-body py-20 lg:py-28 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(2,132,199,0.10)_0%,rgba(255,255,255,0)_70%)]" />

      <div className="container px-4 relative z-10">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#0284C7]/10 border border-[#0284C7]/20 text-sm font-semibold text-[#0284C7] mb-6">
            <MonitorDown className="h-3.5 w-3.5" />
            Aplicativo para computador
          </div>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900 mb-4 leading-tight">
            Baixe o <span className="text-[#0284C7]">PDV</span> para Windows
          </h1>
          <p className="text-slate-600 text-lg leading-relaxed">
            A versão desktop é dedicada ao ponto de venda: login seguro, vendas mesmo sem internet e
            sincronização automática quando a conexão voltar.
          </p>
        </div>

        {/* Download card (reaproveita o bloco conectado às versões publicadas) */}
        <DesktopDownloadSection />

        {/* Passo a passo */}
        <section className="max-w-6xl mx-auto mt-16">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 text-center">
            Como instalar em 5 passos
          </h2>
          <p className="text-slate-600 text-center mt-3 max-w-2xl mx-auto">
            O aplicativo é portátil: não há instalador tradicional, basta extrair e executar.
          </p>

          <ol className="grid md:grid-cols-2 lg:grid-cols-3 gap-5 mt-10">
            {steps.map((step) => (
              <li
                key={step.title}
                className="rounded-2xl border border-slate-200 bg-white shadow-sm p-6 space-y-3"
              >
                <div className="h-10 w-10 rounded-xl bg-[#0284C7]/10 flex items-center justify-center">
                  <step.icon className="h-5 w-5 text-[#0284C7]" />
                </div>
                <p className="font-bold text-slate-900">{step.title}</p>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Instruções: Windows bloqueou o aplicativo */}
        <section id="desbloquear-windows" className="max-w-5xl mx-auto mt-14 scroll-mt-24">
          <div className="rounded-3xl border-2 border-amber-300 bg-amber-50/80 p-8 md:p-10">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 shrink-0 rounded-2xl bg-amber-100 flex items-center justify-center">
                <ShieldAlert className="h-6 w-6 text-amber-600" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-xl md:text-2xl font-bold text-slate-900 leading-snug">
                  O Windows bloqueou o aplicativo? Veja como liberar
                </h2>
                <p className="text-slate-600 mt-2 leading-relaxed">
                  Se ao abrir o programa aparecer o aviso{" "}
                  <span className="font-semibold text-slate-800 break-words">
                    “O controle inteligente de aplicativos bloqueou um aplicativo que pode não ser
                    seguro” (GestorRoutiner PDV.exe)
                  </span>
                  , siga uma das opções abaixo. O aviso acontece apenas porque o executável ainda não
                  tem certificado de assinatura digital — o arquivo é o mesmo publicado por nós.
                </p>
              </div>
            </div>

            <ol className="grid md:grid-cols-3 gap-5 mt-8">
              {unblockOptions.map((opt) => (
                <li
                  key={opt.title}
                  className="rounded-2xl border border-amber-200 bg-white p-6 space-y-2"
                >
                  <p className="font-bold text-slate-900 flex items-center gap-2">
                    <span className="h-6 w-6 shrink-0 rounded-full bg-[#0284C7] text-white text-xs font-bold flex items-center justify-center">
                      {opt.n}
                    </span>
                    {opt.title}
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed">{opt.desc}</p>
                </li>
              ))}
            </ol>

            <div className="mt-6 rounded-2xl bg-white/70 border border-amber-200 p-5 flex gap-3">
              <Info className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-sm text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-800">Importante:</span> no Windows 11 esse
                bloqueio não oferece a opção “Executar assim mesmo” — é preciso desbloquear o arquivo
                ou desativar o Controle Inteligente de Aplicativos conforme acima. Em alternativa, o
                PDV pode ser usado pelo navegador em gestorroutiner.com.
              </p>
            </div>
          </div>
        </section>

        {/* Requisitos */}
        <section className="max-w-6xl mx-auto mt-14">
          <div className="rounded-3xl border border-slate-200 bg-slate-50/70 p-8 md:p-10">
            <h2 className="font-display text-xl md:text-2xl font-bold text-slate-900">
              Requisitos mínimos
            </h2>
            <div className="grid sm:grid-cols-3 gap-5 mt-6">
              {requirements.map((r) => (
                <div key={r.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <r.icon className="h-5 w-5 text-[#0284C7]" />
                  <p className="font-bold text-slate-900 mt-3">{r.title}</p>
                  <p className="text-sm text-slate-500 mt-1">{r.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="max-w-4xl mx-auto mt-14">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 text-center">
            Perguntas frequentes
          </h2>
          <div className="mt-8 space-y-4">
            {faqs.map((f) => (
              <div key={f.q} className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="font-bold text-slate-900 flex items-start gap-2">
                  <ShieldQuestion className="h-5 w-5 text-[#0284C7] shrink-0 mt-0.5" />
                  {f.q}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed mt-2 pl-7">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="max-w-6xl mx-auto mt-14">
          <div className="rounded-3xl bg-slate-900 p-8 md:p-12 text-center relative overflow-hidden">
            <div className="absolute top-0 right-0 w-72 h-72 bg-[#0284C7]/25 rounded-full blur-[100px] -mr-24 -mt-24" />
            <div className="relative z-10 space-y-5">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-white">
                Precisa de ajuda para instalar?
              </h2>
              <p className="text-slate-400 max-w-xl mx-auto">
                Nossa equipe acompanha a instalação e a configuração do caixa junto com você.
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4 pt-2">
                <button
                  onClick={handleWhatsApp}
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#0284C7] text-white font-bold rounded-xl hover:bg-[#0369A1] transition-colors"
                >
                  <Phone className="h-5 w-5" />
                  Falar com o suporte
                </button>
                <Link
                  to="/produtos"
                  className="group inline-flex items-center justify-center gap-2 px-8 py-4 bg-white/10 text-white border border-white/15 font-bold rounded-xl hover:bg-white/20 transition-colors"
                >
                  Conhecer o sistema completo
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default Download;
