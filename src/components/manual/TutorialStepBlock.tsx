import { AlertTriangle, Lightbulb, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TutorialStep } from "@/data/tutorials";

interface Props {
  step: TutorialStep;
  index: number;
  onImageClick?: (src: string, alt?: string) => void;
}

export function TutorialStepBlock({ step, index, onImageClick }: Props) {
  return (
    <section id={`passo-${index + 1}`} className="scroll-mt-24">
      <div className="flex items-start gap-4">
        <div className="h-9 w-9 shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-semibold">
          {index + 1}
        </div>
        <div className="flex-1 min-w-0 space-y-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">{step.title}</h2>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{step.body}</p>
          </div>

          {step.bullets && step.bullets.length > 0 && (
            <ul className="space-y-1.5">
              {step.bullets.map((b) => (
                <li key={b} className="flex items-start gap-2 text-sm">
                  <Check className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                  <span className="text-muted-foreground">{b}</span>
                </li>
              ))}
            </ul>
          )}

          {step.tip && (
            <div className="flex gap-2 rounded-lg border bg-muted/40 p-3">
              <Lightbulb className="h-4 w-4 mt-0.5 text-primary shrink-0" />
              <p className="text-sm text-muted-foreground">{step.tip}</p>
            </div>
          )}

          {step.warning && (
            <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
              <AlertTriangle className="h-4 w-4 mt-0.5 text-destructive shrink-0" />
              <p className="text-sm text-muted-foreground">{step.warning}</p>
            </div>
          )}

          {step.image && (
            <button
              type="button"
              onClick={() => onImageClick?.(step.image!, step.imageAlt)}
              className={cn(
                "block w-full overflow-hidden rounded-xl border bg-muted/20",
                "hover:shadow-md transition-shadow cursor-zoom-in",
              )}
            >
              <img
                src={step.image}
                alt={step.imageAlt || step.title}
                loading="lazy"
                className="w-full h-auto"
              />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
