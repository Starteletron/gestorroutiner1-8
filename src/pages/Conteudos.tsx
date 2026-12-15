import { Link } from "react-router-dom";
import { ArrowRight, Calendar, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CONTENTS } from "@/lib/constants";

const Conteudos = () => {
  return (
    <div className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <Badge variant="outline" className="mb-4 text-accent border-accent/30">
            Conteúdos
          </Badge>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            Centro de Conteúdo Contábil
          </h1>
          <p className="text-muted-foreground text-lg">
            Artigos, dicas e informações para ajudar você a entender melhor 
            a contabilidade e gestão financeira da sua empresa.
          </p>
        </div>

        {/* Content Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {CONTENTS.map((content, index) => (
            <Link
              key={content.slug}
              to={`/conteudos/${content.slug}`}
              className="group bg-card rounded-xl overflow-hidden border border-border hover:border-accent/50 hover:shadow-lg transition-all duration-300 animate-fade-in"
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="p-6">
                <div className="flex items-center gap-2 mb-3">
                  <Badge variant="secondary" className="text-xs">
                    <Tag className="h-3 w-3 mr-1" />
                    {content.category}
                  </Badge>
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground group-hover:text-accent transition-colors mb-2">
                  {content.title}
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  {content.excerpt}
                </p>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {new Date(content.date).toLocaleDateString("pt-BR")}
                  </span>
                  <span className="flex items-center gap-1 text-sm text-accent opacity-0 group-hover:opacity-100 transition-opacity">
                    Ler mais
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Conteudos;
