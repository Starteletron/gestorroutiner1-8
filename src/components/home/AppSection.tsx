import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Monitor,
  MessageSquare,
  ArrowRight,
  Zap,
  Sparkles,
  Check
} from "lucide-react";
import { SITE_CONFIG, PRODUCTS } from "@/lib/constants";
import startcLogo from "@/assets/startc-logo.png";

const AppSection = () => {
  const handleWhatsApp = (product: string) => {
    const message = `Olá! Gostaria de saber mais sobre o ${product}.`;
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <section className="py-16 lg:py-20 hero-gradient relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 cyber-grid opacity-30" />
        <img 
          src={startcLogo} 
          alt="" 
          className="absolute w-[40%] h-[40%] object-contain opacity-[0.02] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        />
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/15 rounded-full blur-[120px]" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent/10 rounded-full blur-[150px]" />
      </div>
      
      <div className="container px-4 relative z-10">
        {/* Header */}
        <div className="text-center mb-10">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30 bg-primary/10 px-4 py-1">
            <Sparkles className="h-3 w-3 mr-2" />
            Produtos Gestor Routiner
          </Badge>
          <h2 className="text-2xl lg:text-3xl xl:text-4xl font-bold text-foreground mb-4 leading-tight">
            Conheça nossos <span className="text-gradient neon-text">produtos</span>
          </h2>
          <p className="text-muted-foreground text-lg max-w-3xl mx-auto leading-relaxed">
            Desenvolvemos produtos próprios que já estão sendo utilizados por clientes reais. 
            Cada solução nasce de uma necessidade identificada no mercado.
          </p>
        </div>

        {/* Products showcase */}
        <div className="grid lg:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {/* Gestor Routiner */}
          <div className="tech-card p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center neon-glow">
                <Monitor className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-foreground">{PRODUCTS[0].name}</h3>
                <p className="text-primary text-sm">{PRODUCTS[0].tagline}</p>
              </div>
            </div>
            
            <p className="text-muted-foreground text-sm mb-4 leading-relaxed">
              {PRODUCTS[0].description}
            </p>

            <ul className="space-y-2 mb-5">
              {PRODUCTS[0].features.slice(0, 4).map((feature, i) => (
                <li key={i} className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-primary" />
                  </div>
                  <span className="text-muted-foreground text-xs">{feature}</span>
                </li>
              ))}
            </ul>

            <Button 
              onClick={() => handleWhatsApp(PRODUCTS[0].name)} 
              className="btn-primary gap-2 w-full h-10 text-sm group"
            >
              <span className="relative z-10">Conhecer {PRODUCTS[0].name}</span>
              <ArrowRight className="h-4 w-4 relative z-10 group-hover:translate-x-1 transition-transform" />
            </Button>
          </div>

          {/* NeyBot */}
          <div className="tech-card p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center neon-glow">
                <MessageSquare className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-foreground">{PRODUCTS[1].name}</h3>
                <p className="text-primary text-sm">{PRODUCTS[1].tagline}</p>
              </div>
            </div>
            
            <p className="text-muted-foreground text-sm mb-4 leading-relaxed">
              {PRODUCTS[1].description}
            </p>

            <ul className="space-y-2 mb-5">
              {PRODUCTS[1].features.slice(0, 4).map((feature, i) => (
                <li key={i} className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-primary" />
                  </div>
                  <span className="text-muted-foreground text-xs">{feature}</span>
                </li>
              ))}
            </ul>

            <Button 
              onClick={() => handleWhatsApp(PRODUCTS[1].name)} 
              className="btn-primary gap-2 w-full h-10 text-sm group"
            >
              <span className="relative z-10">Conhecer {PRODUCTS[1].name}</span>
              <ArrowRight className="h-4 w-4 relative z-10 group-hover:translate-x-1 transition-transform" />
            </Button>
          </div>
        </div>

        {/* Bottom message */}
        <div className="text-center mt-10">
          <div className="inline-flex items-center gap-2 px-4 py-3 rounded-xl glass border-primary/20">
            <Zap className="w-4 h-4 text-primary" />
            <p className="text-muted-foreground text-sm">
              <span className="text-foreground font-medium">Precisa de algo diferente?</span>
              {" "}Desenvolvemos sistemas sob demanda.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AppSection;
