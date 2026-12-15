import { Link } from "react-router-dom";
import { ArrowRight, User, ShoppingBag, Briefcase, Building2, Stethoscope, Laptop } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SEGMENTS } from "@/lib/constants";

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  User,
  ShoppingBag,
  Briefcase,
  Building2,
  Stethoscope,
  Laptop,
};

const Segmentos = () => {
  return (
    <div className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <Badge variant="outline" className="mb-4 text-accent border-accent/30">
            Segmentos
          </Badge>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            Especialistas no seu segmento
          </h1>
          <p className="text-muted-foreground text-lg">
            Conhecemos as particularidades fiscais e contábeis de cada setor.
            Sua empresa merece um atendimento especializado.
          </p>
        </div>

        {/* Segments Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 lg:gap-6 max-w-5xl mx-auto">
          {SEGMENTS.map((segment, index) => {
            const Icon = iconMap[segment.icon] || User;
            return (
              <Link
                key={segment.slug}
                to={`/segmentos/${segment.slug}`}
                className="group bg-card rounded-xl p-6 border border-border hover:border-accent/50 hover:shadow-lg transition-all duration-300 animate-fade-in"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <div className="flex flex-col gap-4">
                  <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center group-hover:bg-accent/20 transition-colors">
                    <Icon className="h-6 w-6 text-accent" />
                  </div>
                  <div>
                    <h3 className="font-display font-semibold text-foreground group-hover:text-accent transition-colors">
                      {segment.name}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {segment.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-sm text-accent opacity-0 group-hover:opacity-100 transition-opacity">
                    Saiba mais
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Segmentos;
