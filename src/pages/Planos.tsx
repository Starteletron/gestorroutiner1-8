import { Check, Star, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PRODUCTS, SITE_CONFIG } from "@/lib/constants";

const Planos = () => {
  const handleWhatsApp = (message: string) => {
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <div className="bg-gradient-to-b from-[#0a1628] via-[#0f172a] to-[#0a1628] py-20 lg:py-28">
      <div className="container px-4">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30 bg-primary/10">
            Nossos Produtos
          </Badge>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-4">
            Soluções para seu escritório
          </h1>
          <p className="text-white/50 text-lg">
            Tecnologia desenvolvida especialmente para escritórios.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 lg:gap-8 max-w-5xl mx-auto">
          {PRODUCTS.map((product) => (
            <div
              key={product.slug}
              className={cn(
                "relative rounded-2xl p-6 lg:p-8 transition-all duration-300",
                product.highlighted
                  ? "bg-primary text-primary-foreground ring-2 ring-primary/50"
                  : "bg-white/5 border border-white/10"
              )}
            >
              {product.badge && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-primary text-primary-foreground gap-1">
                    <Star className="h-3 w-3 fill-current" />
                    {product.badge}
                  </Badge>
                </div>
              )}
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-2xl font-bold">{product.name}</h3>
                  <p className={cn("text-sm mt-1", product.highlighted ? "text-primary-foreground/70" : "text-white/50")}>
                    {product.tagline}
                  </p>
                </div>
                <p className={cn("text-sm", product.highlighted ? "text-primary-foreground/80" : "text-white/50")}>
                  {product.description}
                </p>
                <ul className="space-y-3">
                  {product.features.slice(0, 5).map((feature, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <Check className={cn("h-5 w-5 shrink-0 mt-0.5", product.highlighted ? "text-white" : "text-primary")} />
                      <span className={cn("text-sm", product.highlighted ? "text-primary-foreground/80" : "text-white/50")}>
                        {feature}
                      </span>
                    </li>
                  ))}
                </ul>
                <Button
                  onClick={() => handleWhatsApp(`Olá! Quero saber mais sobre o ${product.name}.`)}
                  className={cn("w-full gap-2", product.highlighted ? "bg-white text-primary hover:bg-white/90" : "btn-primary")}
                >
                  <Phone className="h-4 w-4" />
                  Conhecer {product.name}
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="text-center mt-12">
          <p className="text-white/40">
            Precisa de algo mais personalizado?{" "}
            <button
              onClick={() => handleWhatsApp("Olá! Gostaria de mais informações sobre os produtos.")}
              className="text-primary hover:underline font-medium"
            >
              Fale com nosso time
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Planos;
