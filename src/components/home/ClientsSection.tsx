import { Badge } from "@/components/ui/badge";
import { Building2, Users, Zap, Award } from "lucide-react";

const ClientsSection = () => {
  const stats = [
    { icon: Building2, value: "100+", label: "Escritórios atendidos" },
    { icon: Users, value: "1000+", label: "Usuários ativos" },
    { icon: Zap, value: "50k+", label: "Automações/mês" },
    { icon: Award, value: "98%", label: "Satisfação" },
  ];

  return (
    <section className="py-16 lg:py-20 bg-muted/30">
      <div className="container px-4">
        {/* Header */}
        <div className="text-center mb-12">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30">
            Nossos Números
          </Badge>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground mb-3">
            Resultados que falam por si
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Escritórios em todo o Brasil confiam na StarC para modernizar suas operações
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-4xl mx-auto">
          {stats.map((stat, index) => (
            <div 
              key={index} 
              className="text-center p-6 bg-card rounded-2xl border border-border card-hover"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <stat.icon className="h-6 w-6 text-primary" />
              </div>
              <p className="font-display text-3xl md:text-4xl font-bold text-primary">{stat.value}</p>
              <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Trust badges */}
        <div className="mt-12 text-center">
          <p className="text-sm text-muted-foreground mb-4">Tecnologias utilizadas</p>
          <div className="flex items-center justify-center gap-8 flex-wrap opacity-60">
            <span className="text-lg font-semibold text-muted-foreground">React</span>
            <span className="text-lg font-semibold text-muted-foreground">TypeScript</span>
            <span className="text-lg font-semibold text-muted-foreground">Supabase</span>
            <span className="text-lg font-semibold text-muted-foreground">Python</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ClientsSection;
