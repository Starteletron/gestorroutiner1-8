import React from "react";
import { forceRecoverFromStaleCache, isChunkLoadError, recoverFromStaleCache } from "@/lib/pwa-update";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Evita tela branca quando algum erro de renderização acontece:
 * mostra uma tela de recuperação com opção de recarregar sem cache.
 */
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : String(error ?? "");
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown): void {
    console.error("[ErrorBoundary] erro de renderização:", error);
    // Falha de carregamento de módulo (chunk antigo após publicação): recupera sozinho, uma única vez.
    if (isChunkLoadError(error)) {
      void recoverFromStaleCache();
    }
  }

  private handleReload = (): void => {
    void forceRecoverFromStaleCache();
  };

  private handleRetry = (): void => {
    this.setState({ hasError: false, message: "" });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    const chunkFailure = isChunkLoadError(this.state.message);

    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          padding: 24,
          background: "#f1f5f9",
          color: "#0f172a",
          fontFamily: '"Outfit", "Figtree", system-ui, -apple-system, "Segoe UI", sans-serif',
          textAlign: "center",
          zIndex: 99999,
        }}
      >
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 9999,
            background: "rgba(30, 64, 175, 0.1)",
            color: "#1e40af",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 26,
            fontWeight: 700,
          }}
        >
          !
        </div>
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
          {chunkFailure ? "Atualizando o Gestor Routiner" : "Não foi possível exibir esta tela"}
        </h1>
        <p style={{ fontSize: 13, color: "#475569", maxWidth: 440, margin: 0, lineHeight: 1.5 }}>
          {chunkFailure
            ? "Uma nova versão do sistema foi publicada. Estamos atualizando automaticamente — se a tela não mudar em alguns segundos, use o botão abaixo."
            : "Ocorreu um erro inesperado ao exibir esta tela. Seus dados e sua sessão estão preservados. Tente novamente ou recarregue o sistema."}
        </p>
        {!chunkFailure && this.state.message && (
          <p style={{ fontSize: 12, color: "#64748b", maxWidth: 440, margin: 0, wordBreak: "break-word" }}>
            Detalhe: {this.state.message}
          </p>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 6 }}>
          {!chunkFailure && (
            <button
              type="button"
              onClick={this.handleRetry}
              style={{
                height: 40,
                padding: "0 20px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#0f172a",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Tentar novamente
            </button>
          )}
          <button
            type="button"
            onClick={this.handleReload}
            style={{
              height: 40,
              padding: "0 20px",
              borderRadius: 8,
              border: "none",
              background: "#1e40af",
              color: "#ffffff",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {chunkFailure ? "Atualizar agora" : "Recarregar o sistema"}
          </button>
        </div>
        <a
          href="/app/dashboard"
          style={{ fontSize: 12, color: "#1e40af", textDecoration: "underline", marginTop: 4 }}
        >
          Ir para o início do sistema
        </a>
      </div>
    );
  }
}

export default ErrorBoundary;
