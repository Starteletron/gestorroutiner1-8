import { useState } from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import { ArrowLeft, Clock, ListChecks, CalendarDays, X, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { TutorialStepBlock } from "@/components/manual/TutorialStepBlock";
import { cn } from "@/lib/utils";
import { getCategory, getTutorialBySlug } from "@/data/tutorials";
import { useCanEditHelp, useHelpArticles } from "@/hooks/useHelpArticles";

const TutorialDetalhe = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: dbArticles = [], isLoading } = useHelpArticles();
  const { canEdit } = useCanEditHelp();
  const dbTutorial = dbArticles.find((a) => a.slug === slug);
  const tutorial = dbTutorial ?? getTutorialBySlug(slug);
  const [zoom, setZoom] = useState<{ src: string; alt?: string } | null>(null);

  const basePath = location.pathname.replace(/\/[^/]+$/, "");
  const isEmbedded = basePath.startsWith("/app") || basePath.startsWith("/cliente");
  const isInternal = basePath.startsWith("/app");

  if (!tutorial) {
    if (isLoading) {
      return <div className="container mx-auto py-16 px-4 text-center text-muted-foreground">Carregando…</div>;
    }
    return (
      <div className="container mx-auto py-16 px-4 max-w-2xl text-center">
        <h1 className="text-xl font-semibold mb-2">Tutorial não encontrado</h1>
        <p className="text-muted-foreground mb-6">Este guia pode ter sido movido ou ainda não foi publicado.</p>
        <Button asChild>
          <Link to={basePath}>Voltar para a Central de Ajuda</Link>
        </Button>
      </div>
    );
  }

  const category = getCategory(tutorial.category);
  const Icon = category.icon;

  return (
    <div className={cn("container mx-auto px-4 max-w-6xl animate-in fade-in duration-500 pb-12", isEmbedded ? "pt-8" : "pt-28")}>
      <div className="flex items-center justify-between gap-2 mb-4">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate(basePath)}>
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Central de Ajuda
        </Button>
        {dbTutorial && isInternal && canEdit && (
          <Button variant="outline" size="sm" onClick={() => navigate(`/app/manual/${tutorial.slug}/editar`)}>
            <Pencil className="h-4 w-4 mr-1.5" /> Editar
          </Button>
        )}
      </div>


      <div className="flex items-start gap-4 mb-8">
        <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <Icon className="h-6 w-6 text-primary" />
        </div>
        <div className="min-w-0">
          <Badge variant="secondary" className="mb-2">{category.label}</Badge>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{tutorial.title}</h1>
          <p className="text-muted-foreground mt-2 max-w-3xl">{tutorial.summary}</p>
          <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {tutorial.readingMinutes} min de leitura</span>
            <span className="flex items-center gap-1"><ListChecks className="h-3.5 w-3.5" /> {tutorial.steps.length} passos</span>
            <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Atualizado em {new Date(tutorial.updatedAt).toLocaleDateString("pt-BR")}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        {/* Índice */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-1">
            <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">Nesta página</p>
            {tutorial.steps.map((s, i) => (
              <a
                key={s.title}
                href={`#passo-${i + 1}`}
                className="block text-sm text-muted-foreground hover:text-primary py-1 transition-colors"
              >
                {i + 1}. {s.title}
              </a>
            ))}
          </div>
        </aside>

        {/* Conteúdo */}
        <div className="space-y-10 min-w-0">
          {tutorial.steps.map((step, i) => (
            <TutorialStepBlock
              key={step.title}
              step={step}
              index={i}
              onImageClick={(src, alt) => setZoom({ src, alt })}
            />
          ))}

          <Card>
            <CardContent className="py-6 text-center">
              <p className="font-medium">Isso resolveu sua dúvida?</p>
              <p className="text-sm text-muted-foreground mt-1">
                Se ainda precisar de ajuda, fale com a equipe pelo módulo de Conversas.
              </p>
              <Button variant="outline" className="mt-4" onClick={() => navigate(basePath)}>
                Ver outros tutoriais
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={!!zoom} onOpenChange={(open) => !open && setZoom(null)}>
        <DialogContent className="max-w-6xl p-2">
          <button
            onClick={() => setZoom(null)}
            className="absolute right-3 top-3 z-10 rounded-full bg-background/80 p-1.5 border"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
          {zoom && <img src={zoom.src} alt={zoom.alt || "Imagem do tutorial"} className="w-full h-auto rounded-md" />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TutorialDetalhe;
