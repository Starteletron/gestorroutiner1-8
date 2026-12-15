import { Check, Star, ArrowRight, Bot, Monitor, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PRODUCTS, SITE_CONFIG } from "@/lib/constants";

const PlansSection = () => {
  const icons = [Monitor, MessageSquare];

  return (
    <section className="py-16 lg:py-20 bg-card relative overflow-hidden">
      {/* Background elements */}
      <div className="absolute inset-0 cyber-grid opacity-50" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-primary/5 rounded-full blur-[120px]" />
      
      <div className="container px-4 relative z-10">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30 bg-primary/10 px-4 py-1">
            <span className="mr-2">🚀</span>
            Nossos Produtos
          </Badge>
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-foreground mb-4">
            Produtos <span className="text-gradient">desenvolvidos</span> por nós
          </h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            Criamos soluções que resolvem problemas reais. Conheça os produtos que 
            já estão transformando a rotina de nossos clientes.
          </p>
        </div>

        {/* Products Grid */}
        <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {PRODUCTS.map((product, index) => {
            const Icon = icons[index];
            return (
              <div
                key={product.name}
                className={cn(
                  "tech-card p-6 card-hover",
                  product.highlighted && "holo-border"
                )}
              >
                {product.badge && (
                  <div className="absolute -top-3 left-6">
                    <Badge className="bg-primary text-primary-foreground gap-1.5 px-3 py-1 neon-glow">
                      <Star className="h-3 w-3 fill-current" />
                      {product.badge}
                    </Badge>
                  </div>
                )}

                <div className="relative z-10 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                      <Icon className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-foreground">{product.name}</h3>
                      <p className="text-primary text-sm">{product.tagline}</p>
                    </div>
                  </div>

                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {product.description}
                  </p>

                  <ul className="grid grid-cols-1 gap-2">
                    {product.features.slice(0, 5).map((feature, i) => (
                      <li key={i} className="flex items-start gap-3 group">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 border border-primary/30 shrink-0 mt-0.5 group-hover:bg-primary/30 transition-colors">
                          <Check className="h-3 w-3 text-primary" />
                        </div>
                        <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <a 
                    href={`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(`Olá! Quero saber mais sobre o ${product.name}.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button className="w-full gap-2 btn-primary h-12 group">
                      <span className="relative z-10">Conhecer {product.name}</span>
                      <ArrowRight className="h-4 w-4 relative z-10 group-hover:translate-x-1 transition-transform" />
                    </Button>
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="text-center mt-10">
          <p className="text-muted-foreground">
            Tem uma ideia de produto?{" "}
            <a
              href={`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent("Olá! Tenho uma ideia de sistema e gostaria de discutir.")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline font-medium"
            >
              Vamos conversar →
            </a>
          </p>
        </div>
      </div>
    </section>
  );
};

export default PlansSection;
