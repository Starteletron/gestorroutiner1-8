import { Link } from "react-router-dom";
import { ArrowRight, Clock, ListChecks } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getCategory, type Tutorial } from "@/data/tutorials";

interface Props {
  tutorial: Tutorial;
  basePath: string;
}

export function TutorialCard({ tutorial, basePath }: Props) {
  const category = getCategory(tutorial.category);
  const Icon = category.icon;

  return (
    <Link to={`${basePath}/${tutorial.slug}`} className="group focus:outline-none">
      <Card className="h-full transition-all hover:shadow-lg hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <Badge variant="secondary">{category.label}</Badge>
          </div>
          <CardTitle className="text-base leading-snug mt-3 group-hover:text-primary transition-colors">
            {tutorial.title}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground line-clamp-3">{tutorial.summary}</p>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {tutorial.readingMinutes} min
            </span>
            <span className="flex items-center gap-1">
              <ListChecks className="h-3.5 w-3.5" /> {tutorial.steps.length} passos
            </span>
            <span className="ml-auto flex items-center gap-1 text-primary opacity-0 group-hover:opacity-100 transition-opacity">
              Abrir <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
