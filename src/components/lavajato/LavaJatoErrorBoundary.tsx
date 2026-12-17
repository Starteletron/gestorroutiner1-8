import { Component, ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Mantém o aplicativo do Lava-Jato utilizável quando uma tela falha, em vez de deixar a tela vazia. */
export default class LavaJatoErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Falha no aplicativo do Lava-Jato:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
        <h1 className="text-lg font-bold">Algo deu errado nesta tela</h1>
        <p className="text-sm text-muted-foreground">As lavagens já registradas continuam salvas. Toque para abrir o aplicativo de novo.</p>
        <Button size="lg" onClick={() => window.location.reload()}>Recarregar aplicativo</Button>
      </div>
    );
  }
}
