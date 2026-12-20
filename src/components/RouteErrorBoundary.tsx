import React from "react";
import { useLocation } from "react-router-dom";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { forceRecoverFromStaleCache, isChunkLoadError, recoverFromStaleCache } from "@/lib/pwa-update";

interface State {
  hasError: boolean;
  message: string;
  chunkFailure: boolean;
}

/**
 * Isola erros de uma página/rota: em vez de derrubar o sistema inteiro com a tela
 * global de "versão antiga em cache", mostra um aviso dentro do layout e permite
 * tentar novamente sem perder a sessão nem a navegação.
 */
class RouteErrorBoundaryInner extends React.Component<
  { children: React.ReactNode; resetKey: string },
  State
> {
  constructor(props: { children: React.ReactNode; resetKey: string }) {
    super(props);
    this.state = { hasError: false, message: "", chunkFailure: false };
  }

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : String(error ?? "");
    return { hasError: true, message, chunkFailure: isChunkLoadError(error) };
  }

  componentDidCatch(error: unknown): void {
    console.error("[RouteErrorBoundary] erro na tela:", error);
    // Chunk antigo após nova publicação: recupera automaticamente (com limite por sessão).
    if (isChunkLoadError(error)) {
      void recoverFromStaleCache();
    }
  }

  componentDidUpdate(prevProps: { resetKey: string }): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "", chunkFailure: false });
    }
  }

  private retry = (): void => {
    this.setState({ hasError: false, message: "", chunkFailure: false });
  };

  private reload = (): void => {
    void forceRecoverFromStaleCache();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <Card className="w-full max-w-lg">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-warning/15 text-warning">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              {this.state.chunkFailure ? "Atualizando esta tela" : "Não foi possível exibir esta tela"}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {this.state.chunkFailure
                ? "Uma nova versão do sistema foi publicada. Estamos atualizando automaticamente — se não mudar em alguns segundos, use o botão abaixo."
                : "Ocorreu um erro inesperado ao montar esta página. Sua sessão e seus dados estão preservados."}
            </p>
            {!this.state.chunkFailure && this.state.message && (
              <p className="max-w-md break-words text-xs text-muted-foreground/80">
                Detalhe: {this.state.message}
              </p>
            )}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {!this.state.chunkFailure && (
                <Button variant="outline" onClick={this.retry}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Tentar novamente
                </Button>
              )}
              <Button onClick={this.reload}>
                <RefreshCw className="mr-2 h-4 w-4" />
                {this.state.chunkFailure ? "Atualizar agora" : "Recarregar o sistema"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }
}

/** Reinicia o limite automaticamente ao trocar de rota. */
export const RouteErrorBoundary = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  return (
    <RouteErrorBoundaryInner resetKey={`${location.pathname}${location.search}`}>
      {children}
    </RouteErrorBoundaryInner>
  );
};

export default RouteErrorBoundary;
