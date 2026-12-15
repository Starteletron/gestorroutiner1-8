import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LifeBuoy, Search, HelpCircle, Sparkles, Plus, Pencil, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { TutorialCard } from "@/components/manual/TutorialCard";
import { HelpEditorsDialog } from "@/components/manual/HelpEditorsDialog";
import { TUTORIALS, TUTORIAL_CATEGORIES, type Tutorial, type TutorialCategoryId } from "@/data/tutorials";
import { useCanEditHelp, useHelpArticles, type HelpArticle } from "@/hooks/useHelpArticles";

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const ManualSistema = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const basePath = location.pathname.replace(/\/+$/, "") || "/manual";

  const isEmbedded = basePath.startsWith("/app") || basePath.startsWith("/cliente");
  const isInternal = basePath.startsWith("/app");
  const isClient = basePath.startsWith("/cliente");

  const { canEdit, isAdmin } = useCanEditHelp();
  const { data: dbArticles = [] } = useHelpArticles();
  const [editorsOpen, setEditorsOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<TutorialCategoryId | "todos">("todos");

  const allTutorials = useMemo<(Tutorial | HelpArticle)[]>(() => {
    const visible = dbArticles.filter((a) => {
      if (a.status !== "publicado" && !canEdit) return false;
      if (a.visibility === "interno" && isClient) return false;
      if (a.visibility === "cliente" && isInternal) return false;
      return true;
    });
    return [...visible, ...TUTORIALS];
  }, [dbArticles, canEdit, isClient, isInternal]);

  const results = useMemo(() => {
    const term = normalize(search.trim());
    return allTutorials.filter((t) => {
      if (category !== "todos" && t.category !== category) return false;
      if (!term) return true;
      const haystack = normalize(
        [
          t.title,
          t.summary,
          t.keywords.join(" "),
          TUTORIAL_CATEGORIES.find((c) => c.id === t.category)?.label ?? "",
          t.steps.map((s) => `${s.title} ${s.body} ${(s.bullets || []).join(" ")}`).join(" "),
        ].join(" "),
      );
      return term.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [search, category, allTutorials]);

  const countByCategory = (id: TutorialCategoryId) => allTutorials.filter((t) => t.category === id).length;


  return (
    <div className={cn("container mx-auto px-4 max-w-6xl animate-in fade-in duration-500 pb-8", isEmbedded ? "pt-8" : "pt-28")}>
      {/* Cabeçalho + busca */}
      <div className="rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-background p-6 md:p-10 mb-8">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-3 rounded-xl">
              <LifeBuoy className="w-7 h-7 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Central de Ajuda</h1>
              <p className="text-muted-foreground text-sm md:text-base">
                Tutoriais passo a passo do Gestor Routiner. Novos guias são publicados continuamente.
              </p>
            </div>
          </div>

          {isInternal && canEdit && (
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button variant="outline" size="sm" onClick={() => setEditorsOpen(true)}>
                  <ShieldCheck className="h-4 w-4 mr-1.5" /> Editores
                </Button>
              )}
              <Button size="sm" onClick={() => navigate("/app/manual/novo")}>
                <Plus className="h-4 w-4 mr-1.5" /> Criar tutorial
              </Button>
            </div>
          )}
        </div>


        <div className="relative max-w-2xl">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tutorial, ex: anexar imposto DP"
            className="pl-11 h-12 text-base bg-background"
          />
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <button
            onClick={() => setCategory("todos")}
            className={cn(
              "px-3 py-1.5 rounded-full text-sm border transition-colors",
              category === "todos" ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted",
            )}
          >
            Todos ({allTutorials.length})
          </button>
          {TUTORIAL_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                "px-3 py-1.5 rounded-full text-sm border transition-colors",
                category === c.id ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted",
              )}
            >
              {c.label} ({countByCategory(c.id)})
            </button>
          ))}
        </div>
      </div>

      {/* Resultados */}
      {results.length > 0 ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 mb-12">
          {results.map((t) => {
            const isDb = (t as HelpArticle).source === "db";
            const draft = isDb && (t as HelpArticle).status !== "publicado";
            return (
              <div key={t.slug} className="relative">
                {draft && (
                  <Badge variant="outline" className="absolute top-3 left-3 z-10 bg-background">
                    Rascunho
                  </Badge>
                )}
                <TutorialCard tutorial={t} basePath={basePath} />
                {isDb && isInternal && canEdit && (
                  <Button
                    variant="secondary"
                    size="icon"
                    className="absolute bottom-3 right-3 h-8 w-8"
                    onClick={() => navigate(`/app/manual/${t.slug}/editar`)}
                    title="Editar tutorial"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            );
          })}

        </div>
      ) : (
        <Card className="mb-12">
          <CardContent className="py-12 text-center">
            <Search className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="font-medium">Nenhum tutorial encontrado</p>
            <p className="text-sm text-muted-foreground mt-1">
              Tente outras palavras ou limpe os filtros. Estamos publicando novos tutoriais aos poucos.
            </p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setSearch("");
                setCategory("todos");
              }}
            >
              Limpar busca
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Categorias em breve */}
      <div className="mb-12">
        <h2 className="text-lg font-semibold mb-4">Áreas do sistema</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {TUTORIAL_CATEGORIES.map((c) => {
            const total = countByCategory(c.id);
            const Icon = c.icon;
            return (
              <Card key={c.id} className={cn("transition-colors", total === 0 && "opacity-70")}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    {total === 0 ? (
                      <Badge variant="outline" className="gap-1">
                        <Sparkles className="h-3 w-3" /> Em breve
                      </Badge>
                    ) : (
                      <Badge variant="secondary">{total} {total > 1 ? "tutoriais" : "tutorial"}</Badge>
                    )}
                  </div>
                  <CardTitle className="text-base mt-2">{c.label}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{c.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Suporte */}
      <div className="bg-muted/30 rounded-2xl p-8 border border-dashed">
        <div className="max-w-2xl mx-auto text-center">
          <HelpCircle className="w-12 h-12 text-primary/40 mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">Não encontrou o que procurava?</h2>
          <p className="text-muted-foreground mb-6 text-sm">
            Fale com a nossa equipe pelo módulo de Conversas ou abra uma solicitação para o seu contador.
          </p>
      </div>

      <HelpEditorsDialog open={editorsOpen} onOpenChange={setEditorsOpen} />
    </div>

    </div>
  );
};

export default ManualSistema;
