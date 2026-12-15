import { Link } from "react-router-dom";
import { Check, Star, ArrowRight, Bot, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PRODUCTS, SITE_CONFIG } from "@/lib/constants";

const ProductsSection = () => {
  return (
    <section className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30">
            Nossos Produtos
          </Badge>
          <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            Soluções completas para sua empresa
          </h2>
          <p className="text-muted-foreground text-lg">
            Tecnologia para escritórios contábeis, comércio, serviços e indústria.
            Automatize, organize e escale sua operação.
          </p>
        </div>

        {/* Products Grid */}
        <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {PRODUCTS.map((product, index) => {
            const Icon = index === 0 ? Building2 : Bot;
            return (
              <div
                key={product.name}
                className={cn(
                  "relative rounded-2xl p-8 transition-all duration-300 card-hover border",
                  product.highlighted
                    ? "bg-gradient-to-br from-primary/10 to-primary/5 border-primary/30"
                    : "bg-card border-border"
                )}
              >
                {product.badge && (
                  <div className="absolute -top-3 left-6">
                    <Badge className="bg-primary text-primary-foreground gap-1">
                      <Star className="h-3 w-3 fill-current" />
                      {product.badge}
                    </Badge>
                  </div>
                )}

                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 border border-primary/20">
                      <Icon className="h-7 w-7 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-display text-2xl font-bold text-foreground">{product.name}</h3>
                      <p className="text-primary font-medium text-sm">{product.tagline}</p>
                    </div>
                  </div>

                  <p className="text-muted-foreground">
                    {product.description}
                  </p>

                  <ul className="grid grid-cols-1 gap-2">
                    {product.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <Check className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                        <span className="text-sm text-muted-foreground">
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
                    <Button className="w-full gap-2 btn-primary">
                      Conhecer {product.name}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom CTA */}
        <div className="text-center mt-12">
          <p className="text-muted-foreground">
            Quer ver uma demonstração?{" "}
            <a
              href={`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent("Olá! Gostaria de agendar uma demonstração dos produtos.")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline font-medium"
            >
              Agende agora
            </a>
          </p>
        </div>
      </div>
    </section>
  );
};

export default ProductsSection;
