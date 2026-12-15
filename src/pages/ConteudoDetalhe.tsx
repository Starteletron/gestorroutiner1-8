import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Calendar, Tag, Phone } from "lucide-react";
import DOMPurify from "dompurify";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CONTENTS, SITE_CONFIG } from "@/lib/constants";

const ConteudoDetalhe = () => {
  const { slug } = useParams();
  const content = CONTENTS.find((c) => c.slug === slug);

  if (!content) {
    return (
      <div className="py-20 container px-4 text-center">
        <h1 className="font-display text-2xl font-bold">Conteúdo não encontrado</h1>
        <Link to="/conteudos" className="text-accent hover:underline mt-4 inline-block">
          Voltar para conteúdos
        </Link>
      </div>
    );
  }

  const handleWhatsApp = () => {
    const message = `Olá! Gostaria de mais informações sobre: ${content.title}`;
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  // Placeholder content - in real implementation, this would come from a CMS/database
  const articleContent = `
    <h2>Introdução</h2>
    <p>Este é um artigo sobre "${content.title}". O conteúdo completo será gerenciado através do painel administrativo.</p>
    
    <h2>Por que isso é importante?</h2>
    <p>Entender os fundamentos contábeis e fiscais é essencial para o sucesso do seu negócio. A Gestor Routiner está aqui para ajudar você a navegar por essas questões.</p>
    
    <h2>Como a Gestor Routiner pode ajudar</h2>
    <p>Nossa equipe de especialistas está pronta para esclarecer suas dúvidas e oferecer as melhores soluções para sua empresa.</p>
  `;

  return (
    <div className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Back Link */}
        <Link to="/conteudos" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="h-4 w-4" />
          Voltar para conteúdos
        </Link>

        <article className="max-w-3xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <Badge variant="secondary">
                <Tag className="h-3 w-3 mr-1" />
                {content.category}
              </Badge>
              <span className="flex items-center gap-1 text-sm text-muted-foreground">
                <Calendar className="h-4 w-4" />
                {new Date(content.date).toLocaleDateString("pt-BR")}
              </span>
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-bold text-foreground mb-4">
              {content.title}
            </h1>
            <p className="text-lg text-muted-foreground">
              {content.excerpt}
            </p>
          </div>

          {/* Content */}
          <div 
            className="prose prose-lg max-w-none prose-headings:font-display prose-headings:text-foreground prose-p:text-muted-foreground prose-a:text-accent"
            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(articleContent) }}
          />

          {/* CTA */}
          <div className="mt-12 p-6 rounded-2xl bg-muted/50 text-center">
            <h3 className="font-display text-xl font-bold text-foreground mb-2">
              Ficou com alguma dúvida?
            </h3>
            <p className="text-muted-foreground mb-4">
              Nossa equipe está pronta para ajudar você.
            </p>
            <Button onClick={handleWhatsApp} className="gap-2 btn-gold">
              <Phone className="h-4 w-4" />
              Falar com um especialista
            </Button>
          </div>
        </article>
      </div>
    </div>
  );
};

export default ConteudoDetalhe;
