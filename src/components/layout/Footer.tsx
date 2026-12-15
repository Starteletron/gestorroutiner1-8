import { Link } from "react-router-dom";
import { Instagram, Mail, Phone, MapPin, ExternalLink, ArrowUpRight, Sparkles, Zap } from "lucide-react";
import { SITE_CONFIG } from "@/lib/constants";
import startcLogo from "@/assets/startc-logo.png";

const Footer = () => {
  return (
    <footer className="relative overflow-hidden">
      {/* Smooth transition from any section above */}
      <div className="h-32 bg-gradient-to-b from-transparent via-black/60 to-[#030712] relative">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[#030712]" />
      </div>

      {/* Main footer body */}
      <div className="relative" style={{ background: 'linear-gradient(180deg, #030712 0%, #050a18 30%, #06101f 60%, #020408 100%)' }}>
        {/* Ambient lighting orbs */}
        <div className="absolute top-[-100px] left-[10%] w-[600px] h-[600px] rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(59,130,246,0.06) 0%, transparent 70%)' }} />
        <div className="absolute top-[100px] right-[5%] w-[500px] h-[500px] rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.04) 0%, transparent 70%)' }} />
        <div className="absolute bottom-0 left-[40%] w-[800px] h-[400px] rounded-full pointer-events-none" style={{ background: 'radial-gradient(ellipse, rgba(59,130,246,0.03) 0%, transparent 70%)' }} />

        {/* Noise texture */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-[0.03]">
          <filter id="footer-noise">
            <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch"/>
          </filter>
          <rect width="100%" height="100%" filter="url(#footer-noise)"/>
        </svg>

        {/* Top accent line */}
        <div className="relative h-[2px]">
          <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-blue-500/20 to-transparent" />
          <div className="absolute left-1/2 -translate-x-1/2 w-48 h-[2px] bg-gradient-to-r from-transparent via-primary/50 to-transparent blur-[1px]" />
          <div className="absolute left-1/2 -translate-x-1/2 w-24 h-4 -top-2 bg-primary/20 blur-xl" />
        </div>

        <div className="container px-6 lg:px-8 pt-24 pb-12 relative z-10 max-w-7xl mx-auto">
          
          {/* Hero CTA Section */}
          <div className="mb-24 relative">
            <div className="text-center max-w-3xl mx-auto">
              <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white/[0.04] border border-white/[0.08] backdrop-blur-sm mb-8">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[11px] font-semibold text-white/50 uppercase tracking-[0.2em]">Disponível agora</span>
              </div>
              
              <h3 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-white mb-6 tracking-tight leading-[1.1]">
                Pronto para
                <span className="block bg-gradient-to-r from-primary via-blue-400 to-violet-400 bg-clip-text text-transparent">
                  transformar sua gestão?
                </span>
              </h3>
              
              <p className="text-white/30 max-w-md mx-auto mb-10 text-base lg:text-lg leading-relaxed">
                Junte-se a centenas de empresas que já automatizaram seus processos com inteligência.
              </p>
              
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/contato"
                  className="group relative inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-primary text-primary-foreground font-semibold text-sm tracking-wide overflow-hidden transition-all duration-500 hover:shadow-[0_0_40px_rgba(59,130,246,0.3)] hover:-translate-y-0.5"
                >
                  <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
                  <Zap className="h-4 w-4 relative z-10" />
                  <span className="relative z-10">Começar Agora</span>
                  <ArrowUpRight className="h-4 w-4 relative z-10 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
                <Link
                  to="/planos"
                  className="inline-flex items-center gap-2 px-7 py-4 rounded-2xl text-sm font-medium text-white/50 hover:text-white border border-white/[0.08] hover:border-white/20 hover:bg-white/[0.03] transition-all duration-300"
                >
                  Ver Planos
                </Link>
              </div>
            </div>
          </div>

          {/* Decorative divider */}
          <div className="relative h-px mb-20">
            <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-white/[0.07] to-transparent" />
            <div className="absolute left-1/2 -translate-x-1/2 -top-1 w-2 h-2 rounded-full bg-white/10 border border-white/20" />
          </div>

          {/* Content Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 lg:gap-8">
            
            {/* Brand Column - wider */}
            <div className="lg:col-span-4 space-y-8">
              <Link to="/" className="inline-flex items-center group">
                <div className="relative">
                  <img 
                    src={startcLogo} 
                    alt="Gestor Routiner"
                    className="h-16 w-16 object-contain group-hover:scale-110 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-primary/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                </div>
                <div className="ml-3">
                  <span className="text-xl font-bold tracking-tight text-white block leading-none">
                    Gestor <span className="bg-gradient-to-r from-primary to-blue-400 bg-clip-text text-transparent">Routiner</span>
                  </span>
                  <span className="text-[9px] uppercase tracking-[0.3em] text-white/20 font-semibold mt-1 block">
                    By {SITE_CONFIG.developer}
                  </span>
                </div>
              </Link>
              
              <p className="text-white/25 text-sm leading-[1.8] max-w-xs">
                Plataforma completa de gestão inteligente para escritórios contábeis, 
                comércio, serviços e indústria, com automação e integração de todos os departamentos.
              </p>
              
              {/* Social */}
              <div className="flex gap-3">
                <a 
                  href={SITE_CONFIG.instagram} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="group/s relative p-3 rounded-xl bg-white/[0.03] border border-white/[0.06] hover:border-primary/40 transition-all duration-300 overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-violet-500/20 opacity-0 group-hover/s:opacity-100 transition-opacity duration-300" />
                  <Instagram className="h-4 w-4 text-white/30 group-hover/s:text-white relative z-10 transition-colors" />
                </a>
              </div>
            </div>

            {/* Navigation */}
            <div className="lg:col-span-2">
              <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.25em] mb-8 flex items-center gap-2">
                <span className="w-4 h-px bg-primary/40" />
                Navegação
              </h4>
              <ul className="space-y-4">
                {[
                  { name: "Produtos", path: "/produtos" },
                  { name: "Download", path: "/download" },
                  { name: "Segmentos", path: "/segmentos" },
                  { name: "Sobre Nós", path: "/sobre-nos" },
                  { name: "Contato", path: "/contato" },
                  { name: "Planos", path: "/planos" },
                ].map((link) => (
                  <li key={link.path}>
                    <Link
                      to={link.path}
                      className="text-white/30 hover:text-white text-[13px] transition-all duration-300 inline-flex items-center gap-2.5 group hover:translate-x-1"
                    >
                      <span className="w-1 h-1 rounded-full bg-white/10 group-hover:bg-primary group-hover:shadow-[0_0_6px] group-hover:shadow-primary/60 transition-all duration-300" />
                      {link.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Produtos */}
            <div className="lg:col-span-3">
              <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.25em] mb-8 flex items-center gap-2">
                <span className="w-4 h-px bg-primary/40" />
                Produtos
              </h4>
              <ul className="space-y-5">
                {[
                  { name: "Gestor Routiner", desc: "Sistema de Gestão Contábil", icon: "🏢" },
                  { name: "NeyBot", desc: "Assistente com IA", icon: "🤖" },
                  { name: "Sistemas", desc: "Soluções Sob Demanda", icon: "⚡" },
                ].map((product) => (
                  <li key={product.name} className="group flex items-start gap-3 cursor-default">
                    <span className="text-sm mt-0.5 grayscale group-hover:grayscale-0 transition-all duration-300">{product.icon}</span>
                    <div>
                      <p className="text-[13px] text-white/50 font-medium group-hover:text-white transition-colors duration-300">
                        {product.name}
                      </p>
                      <p className="text-[11px] text-white/15 mt-0.5">{product.desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Contato */}
            <div className="lg:col-span-3">
              <h4 className="text-[10px] font-bold text-white/40 uppercase tracking-[0.25em] mb-8 flex items-center gap-2">
                <span className="w-4 h-px bg-primary/40" />
                Contato
              </h4>
              <ul className="space-y-4">
                <li>
                  <a 
                    href={`https://wa.me/${SITE_CONFIG.whatsapp}`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center gap-3.5 group"
                  >
                    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] group-hover:border-emerald-500/30 group-hover:bg-emerald-500/10 transition-all duration-300">
                      <Phone className="h-3.5 w-3.5 text-white/25 group-hover:text-emerald-400 transition-colors" />
                    </div>
                    <div>
                      <p className="text-[13px] text-white/40 group-hover:text-white/80 transition-colors">{SITE_CONFIG.phone}</p>
                      <p className="text-[10px] text-white/15">WhatsApp</p>
                    </div>
                  </a>
                </li>
                <li>
                  <a 
                    href={`mailto:${SITE_CONFIG.email}`}
                    className="flex items-center gap-3.5 group"
                  >
                    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] group-hover:border-blue-500/30 group-hover:bg-blue-500/10 transition-all duration-300">
                      <Mail className="h-3.5 w-3.5 text-white/25 group-hover:text-blue-400 transition-colors" />
                    </div>
                    <div>
                      <p className="text-[13px] text-white/40 group-hover:text-white/80 transition-colors">{SITE_CONFIG.email}</p>
                      <p className="text-[10px] text-white/15">E-mail</p>
                    </div>
                  </a>
                </li>
                <li>
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] shrink-0">
                      <MapPin className="h-3.5 w-3.5 text-white/25" />
                    </div>
                    <div>
                      <p className="text-[13px] text-white/25 leading-relaxed">{SITE_CONFIG.address}</p>
                    </div>
                  </div>
                </li>
              </ul>

              {/* Hours card with glass effect */}
              <div className="mt-6 p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] backdrop-blur-sm">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/60" />
                  <p className="text-[10px] font-bold text-white/40 uppercase tracking-[0.15em]">Horário</p>
                </div>
                <p className="text-[12px] text-white/20">{SITE_CONFIG.hours}</p>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="mt-24">
            <div className="relative h-px mb-10">
              <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-white/[0.05] to-transparent" />
            </div>
            <div className="flex flex-col md:flex-row justify-between items-center gap-6">
              <p className="text-[11px] text-white/20 tracking-wide">
                © {new Date().getFullYear()} <span className="text-white/30">{SITE_CONFIG.name}</span> — Todos os direitos reservados.
              </p>
              <a 
                href={SITE_CONFIG.developerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group text-[11px] text-white/15 hover:text-white/40 transition-colors duration-300 inline-flex items-center gap-2"
              >
                Desenvolvido por 
                <span className="bg-gradient-to-r from-primary/60 to-blue-400/60 bg-clip-text text-transparent font-semibold group-hover:from-primary group-hover:to-blue-400 transition-all">
                  {SITE_CONFIG.developer}
                </span>
                <ExternalLink className="h-2.5 w-2.5 opacity-50 group-hover:opacity-100 transition-opacity" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
