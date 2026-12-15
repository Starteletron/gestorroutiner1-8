import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useInternalModules } from "@/hooks/useInternalModules";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ModuleRouteProps {
  moduleId: string;
  children: React.ReactNode;
}

const ModuleRoute = ({ moduleId, children }: ModuleRouteProps) => {
  const { hasModule, loading } = useInternalModules();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse text-muted-foreground">Verificando permissões...</div>
      </div>
    );
  }

  if (!hasModule(moduleId)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80vh] px-4 text-center">
        <div className="h-20 w-20 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mb-6">
          <AlertCircle className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold mb-2">Acesso não autorizado</h1>
        <p className="text-muted-foreground max-w-md mb-8">
          Você não tem permissão para acessar o módulo <strong>{moduleId}</strong>. 
          Entre em contato com o administrador caso acredite que isso seja um erro.
        </p>
        <div className="flex gap-4">
          <Button variant="outline" onClick={() => window.history.back()}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Voltar
          </Button>
          <Button asChild>
            <a href="/app/dashboard">Ir para o Início</a>
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default ModuleRoute;
