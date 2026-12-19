import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import Auth from "@/pages/Auth";
import AuthCallback from "@/pages/AuthCallback";
import ClientLayout from "@/components/cliente/ClientLayout";
import PDVLayout from "@/pages/cliente/pdv/PDVLayout";
import PDVConfiguracoes from "@/pages/cliente/pdv/PDVConfiguracoes";
import PDVSincronizacao from "@/pages/cliente/pdv/PDVSincronizacao";
import ClienteClientes from "@/pages/cliente/ClienteClientes";

/** Exige login antes de liberar o PDF/PDV no app desktop. */
function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <Outlet />;
}

/** Rotas do aplicativo desktop: apenas Login e PDV. */
export default function DesktopPdvRoutes() {
  return (
    <Routes>
      <Route path="/auth" element={<Auth />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      <Route element={<RequireAuth />}>
        <Route path="/cliente" element={<ClientLayout />}>
          <Route index element={<Navigate to="/cliente/pdv" replace />} />
          <Route path="pdv" element={<PDVLayout />} />
          <Route path="pdv/configuracoes" element={<PDVConfiguracoes />} />
          <Route path="pdv/sincronizacao" element={<PDVSincronizacao />} />
          <Route path="pdv/clientes" element={<ClienteClientes />} />
          <Route path="clientes" element={<ClienteClientes />} />
          <Route path="clientes/ciclo-de-vida" element={<ClienteClientes />} />
          <Route path="clientes/templates-whatsapp" element={<ClienteClientes />} />
          <Route path="clientes/disparo-em-massa" element={<ClienteClientes />} />
          <Route path="configuracoes" element={<PDVConfiguracoes />} />
        </Route>
        <Route path="*" element={<Navigate to="/cliente/pdv" replace />} />
      </Route>
    </Routes>
  );
}
