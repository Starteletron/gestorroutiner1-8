import { Star, Quote } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const testimonials = [
  {
    name: "Ricardo Oliveira",
    role: "Sócio, Oliveira Contabilidade",
    content: "O Gestor Routiner revolucionou nosso escritório. Conseguimos atender mais clientes com a mesma equipe graças à automação.",
    rating: 5,
    avatar: "RO",
  },
  {
    name: "Maria Santos",
    role: "Gerente, Contábil Premium",
    content: "A integração entre os departamentos é perfeita. Não perdemos mais prazos e a produtividade aumentou muito.",
    rating: 5,
    avatar: "MS",
  },
  {
    name: "João Costa",
    role: "Diretor, JC Assessoria Contábil",
    content: "O NeyBot é incrível! Automatizou todas as rotinas de download de XML e importação de notas. Economia de horas por dia.",
    rating: 5,
    avatar: "JC",
  },
  {
    name: "Ana Paula Lima",
    role: "Proprietária, Lima Contadores",
    content: "O suporte da Gestor Routiner é excepcional. Sempre prontos para ajudar e as atualizações do sistema são constantes.",
    rating: 5,
    avatar: "AL",
  },
];

const TestimonialsSection = () => {
  return (
    <section className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <Badge variant="outline" className="mb-4 text-primary border-primary/30">
            Depoimentos
          </Badge>
          <h2 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            O que nossos clientes dizem
          </h2>
          <p className="text-muted-foreground text-lg">
            Escritórios que transformaram sua operação com o Gestor Routiner
          </p>
        </div>

        {/* Testimonials Grid */}
        <div className="grid md:grid-cols-2 gap-6 lg:gap-8 max-w-5xl mx-auto">
          {testimonials.map((testimonial, index) => (
            <div
              key={index}
              className="bg-card rounded-2xl p-6 lg:p-8 border border-border card-hover animate-fade-in"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className="flex items-start gap-4">
                <Quote className="h-10 w-10 text-primary/30 shrink-0" />
                <div className="space-y-4">
                  <div className="flex gap-0.5">
                    {Array.from({ length: testimonial.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-warning text-warning" />
                    ))}
                  </div>
                  <p className="text-foreground leading-relaxed">
                    "{testimonial.content}"
                  </p>
                  <div className="flex items-center gap-3 pt-2">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-sm font-semibold text-primary">
                        {testimonial.avatar}
                      </span>
                    </div>
                    <div>
                      <p className="font-semibold text-foreground">{testimonial.name}</p>
                      <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TestimonialsSection;
