import { Phone, Award, Monitor, GraduationCap, Truck, ArrowRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SITE_CONFIG } from "@/lib/constants";

const SobreNos = () => {
  const handleWhatsApp = () => {
    const message = "Olá! Gostaria de conhecer melhor a Gestor Routiner.";
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <div className="bg-gradient-to-b from-[#0a1628] via-[#0f172a] to-[#0a1628]">
      {/* Hero — Fundador */}
      <section className="relative min-h-screen flex items-center overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#0a1628] via-[#0f172a] to-[#0a1628]">
          <div className="absolute top-20 left-10 w-72 h-72 bg-primary/20 rounded-full blur-[100px]" />
          <div className="absolute bottom-20 right-20 w-96 h-96 bg-accent/10 rounded-full blur-[100px]" />
        </div>

        {/* Foto como background cobrindo toda a seção */}
        <div className="absolute inset-0 overflow-hidden">
          <img
            src="/team/neyllon-fundador.jpg"
            alt="Neyllon Charlis Pereira Dias — Fundador do Gestor Routiner"
            className="w-full h-full object-cover object-top lg:object-center"
          />
          {/* Gradiente forte à esquerda para o texto ficar legível e fora do centro da foto */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0a1628] via-[#0a1628]/85 to-[#0a1628]/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a1628]/80 via-transparent to-[#0a1628]/40" />
        </div>

        <div className="container px-4 relative z-10 py-28">
          <div className="max-w-xl lg:mr-auto">

            <Badge variant="outline" className="mb-6 text-primary border-primary/30 bg-primary/10">
              Quem criou o Gestor Routiner
            </Badge>
            <h1 className="font-display text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4 leading-tight">
              Neyllon Charlis<br />
              <span className="text-gradient">Pereira Dias</span>
            </h1>
            <p className="text-white/50 text-sm uppercase tracking-widest mb-6">
              Fundador &amp; Desenvolvedor — Gestor Routiner
            </p>
            <p className="text-white/70 text-lg max-w-xl mb-8 leading-relaxed">
              Bacharel em Ciências Contábeis, especialista em rotinas fiscais e com
              sólida experiência em processos logísticos — estoque, separação, expedição
              e entregas. Também Técnico em Informática pelo IFMA, unindo gestão,
              operação e tecnologia em uma única plataforma.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={handleWhatsApp} size="lg" className="gap-2 bg-[#0284C7] text-white hover:bg-[#0369A1]">
                <Phone className="h-5 w-5" />
                Fale comigo
              </Button>
              <Button
                size="lg"
                className="gap-2 bg-white text-slate-900 border border-white hover:bg-slate-100"
                onClick={() => window.open("https://startctecnologias.com", "_blank")}
              >
                <ExternalLink className="h-4 w-4" />
                StarC Tecnologias
              </Button>
            </div>

          </div>
        </div>
      </section>

      {/* Formação & Perfil */}
      <section className="py-24 lg:py-32 border-t border-white/5">
        <div className="container px-4">
          <div className="max-w-3xl mx-auto mb-16 text-center">
            <Badge variant="outline" className="mb-4 text-primary border-primary/30 bg-primary/10">
              Minha História
            </Badge>
            <h2 className="font-display text-3xl lg:text-4xl font-bold text-white mb-6">
              Gestão + <span className="text-primary">Tecnologia</span>
            </h2>
          </div>

          <div className="max-w-4xl mx-auto space-y-8">
            <div className="space-y-6 text-white/50 text-lg leading-[1.85]">
              <p>
                Sou <strong className="text-white">Bacharel em Ciências Contábeis</strong> e apaixonado por
                organização de processos, finanças e operação. Ao longo da minha carreira na área
                fiscal, percebi que empresas e escritórios sofrem com a sobrecarga de informações e
                a fadiga de memorizar cada etapa dos processos.
              </p>
              <p>
                Também construí uma <strong className="text-white">sólida experiência em processos logísticos</strong> —
                controle de estoque, separação, expedição, romaneio e entregas. Viver o fiscal e a
                operação ao mesmo tempo mostrou onde os dois lados se desencontram: nota emitida sem
                estoque conferido, pedido separado sem rastreio, cotação que se perde no caminho.
              </p>
              <p>
                O <strong className="text-white">Gestor Routiner</strong> nasceu exatamente para resolver isso:
                trazer <strong className="text-white">continuidade em processo</strong>, do cadastro ao faturamento,
                da separação à entrega. Minha formação como <strong className="text-white">Técnico em Informática pelo IFMA</strong> deu
                a base técnica para construir a solução. Conheça também o nosso site principal,
                a <strong className="text-white">StarC Tecnologias</strong>.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-8">
              {[
                {
                  icon: GraduationCap,
                  title: "Bacharel em Ciências Contábeis",
                  desc: "Formação sólida em contabilidade, tributos e análise de resultados.",
                },
                {
                  icon: Award,
                  title: "Especialista Fiscal e Tributário",
                  desc: "Rotinas fiscais, obrigações acessórias, NF-e e planejamento tributário.",
                },
                {
                  icon: Truck,
                  title: "Processos Logísticos",
                  desc: "Estoque, separação, expedição e entregas com rastreio ponta a ponta.",
                },
                {
                  icon: Monitor,
                  title: "Técnico em Informática — IFMA",
                  desc: "Conhecimento profundo em TI e desenvolvimento de sistemas.",
                },
              ].map((item) => (

                <div key={item.title} className="bg-white/5 rounded-2xl p-6 border border-white/10">
                  <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center mb-4 border border-primary/20">
                    <item.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="font-display font-bold text-white text-base mb-2">{item.title}</h3>
                  <p className="text-sm text-white/40 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Visão */}
      <section className="py-20 lg:py-28 border-t border-white/5">
        <div className="container px-4 max-w-3xl text-center">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30 bg-primary/10">
            Minha Visão
          </Badge>
          <h2 className="font-display text-3xl lg:text-4xl font-bold text-white mb-6">
            Eliminar a fadiga dos <span className="text-primary">processos contábeis e operacionais</span>
          </h2>
          <p className="text-white/50 text-lg leading-relaxed mb-4">
            Acredito que ninguém deveria perder tempo memorizando prazos, buscando informações
            em planilhas espalhadas ou refazendo tarefas por falta de controle — nem no escritório
            contábil, nem no estoque, nem na expedição. O Gestor Routiner entrega tudo isso em uma
            plataforma integrada.
          </p>
          <p className="text-white/50 text-lg leading-relaxed">
            Ferramentas que ajudam a ter, durante todo o processo, informações acessíveis e
            organizadas. Essa é a essência do que construímos.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 lg:py-28 border-t border-white/5">
        <div className="container px-4 max-w-4xl text-center">
          <h2 className="font-display text-3xl lg:text-4xl font-bold text-white mb-6">
            Pronto para <span className="text-primary">modernizar</span> sua gestão?
          </h2>
          <p className="text-white/50 text-lg mb-8 max-w-2xl mx-auto">
            Entre em contato e descubra como o Gestor Routiner pode transformar a produtividade
            da sua empresa — do fiscal ao estoque.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Button onClick={handleWhatsApp} size="lg" className="gap-2 text-lg px-8 bg-[#0284C7] text-white hover:bg-[#0369A1]">
              <Phone className="h-5 w-5" />
              Fale com o Neyllon
            </Button>
            <Button
              size="lg"
              className="gap-2 bg-white text-slate-900 border border-white hover:bg-slate-100 transition-colors"
              onClick={() => window.open("https://startctecnologias.com", "_blank")}
            >
              <ExternalLink className="h-4 w-4" />
              Visitar StarC Tecnologias
            </Button>
          </div>
        </div>
      </section>

    </div>
  );
};

export default SobreNos;
