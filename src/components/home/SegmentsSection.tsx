import { ArrowRight, Code2, Bot, Link as LinkIcon, Lightbulb, Rocket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/lib/constants";

const services = [
  {
    icon: Code2,
    name: "Sistemas Sob Demanda",
    description: "Desenvolvemos sistemas web e mobile personalizados para resolver problemas específicos do seu negócio.",
  },
  {
    icon: Bot,
    name: "Bots & Automação",
    description: "Automatize atendimentos, processos e tarefas repetitivas com bots inteligentes.",
  },
  {
    icon: LinkIcon,
    name: "Integrações & APIs",
    description: "Conectamos seus sistemas para centralizar dados e eliminar retrabalho.",
  },
  {
    icon: Lightbulb,
    name: "Consultoria Tech",
    description: "Orientação técnica para tomar as melhores decisões de tecnologia.",
  },
];

const SegmentsSection = () => {
  return (
    <section className="py-16 lg:py-20 bg-card/50 relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 cyber-grid opacity-30" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-primary/5 rounded-full blur-[150px]" />
      
      <div className="container px-4 relative z-10">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30 bg-primary/10 px-4 py-1">
            <Rocket className="h-3 w-3 mr-2" />
            O que fazemos
          </Badge>
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-foreground mb-4">
            Sua <span className="text-gradient">ideia</span>, nossa tecnologia
          </h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            Transformamos necessidades em soluções tecnológicas. 
            Você traz o problema, nós desenvolvemos a solução.
          </p>
        </div>

        {/* Services Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl mx-auto mb-10">
          {services.map((service, index) => (
            <div
              key={service.name}
              className="tech-card p-5 text-center group"
            >
              <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-4 group-hover:neon-glow transition-all">
                <service.icon className="h-6 w-6 text-primary" />
              </div>
              <h3 className="font-bold text-foreground text-sm mb-2 group-hover:text-primary transition-colors">
                {service.name}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {service.description}
              </p>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="text-center">
          <div className="inline-flex flex-col sm:flex-row items-center gap-4">
            <a
              href={`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent("Olá! Tenho um projeto e gostaria de saber como vocês podem ajudar.")}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="lg" className="btn-primary gap-3 h-14 px-8 group">
                <span className="relative z-10">Tenho um projeto</span>
                <ArrowRight className="h-5 w-5 relative z-10 group-hover:translate-x-1 transition-transform" />
              </Button>
            </a>
            <span className="text-muted-foreground">ou</span>
            <a
              href={`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent("Olá! Quero entender melhor como funciona o desenvolvimento sob demanda.")}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button size="lg" variant="outline" className="btn-outline-glow h-14 px-8">
                Entender o processo
              </Button>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

export default SegmentsSection;
