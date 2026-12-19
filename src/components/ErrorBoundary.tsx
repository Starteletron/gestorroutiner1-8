import React from "react";
import { forceRecoverFromStaleCache } from "@/lib/pwa-update";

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
  }

  private handleReload = (): void => {
    void forceRecoverFromStaleCache();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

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
        <h1 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Não foi possível carregar o sistema</h1>
        <p style={{ fontSize: 13, color: "#475569", maxWidth: 420, margin: 0, lineHeight: 1.5 }}>
          Provavelmente há uma versão antiga em cache. Clique no botão abaixo para atualizar automaticamente.
        </p>
        <button
          type="button"
          onClick={this.handleReload}
          style={{
            marginTop: 6,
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
          Atualizar agora
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
