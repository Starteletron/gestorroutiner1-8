import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { getAuthenticatedHomePath } from "@/lib/auth-routing";

/**
 * Componente que redireciona usuários autenticados quando acessam via PWA standalone.
 * Evita que o usuário fique preso na página inicial pública.
 */
const PWARedirect = () => {
  const { user, profile, loading, isAdmin, isSuperAdmin, isInternalUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Só atua se estiver em modo standalone (PWA instalado)
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
    if (!isStandalone) return;

    // Aguardar carregar dados de auth
    if (loading) return;

    // Se não está logado, redirecionar para login
    if (!user) {
      if (location.pathname !== "/auth") {
        sessionStorage.setItem("redirectPath", location.pathname + location.search);
        navigate("/auth", { replace: true });
      }
      return;
    }

    // Se está logado e está em rota pública (/, /planos, etc.), redirecionar
    const publicRoutes = ["/", "/planos", "/certificados-digitais", "/segmentos", "/conteudos", "/sobre-nos", "/contato"];
    const isPublicRoute = publicRoutes.some(route => 
      location.pathname === route || location.pathname.startsWith("/segmentos/") || location.pathname.startsWith("/conteudos/")
    );

    if (isPublicRoute && user) {
      if (loading) return; // Wait for data
      
      const homePath = getAuthenticatedHomePath({
        email: user.email,
        profile,
        isAdmin,
        isSuperAdmin,
        isInternalUser,
      });

      if (homePath) {
        navigate(homePath, { replace: true });
      }
    }
  }, [user, profile, isAdmin, isSuperAdmin, isInternalUser, loading, location.pathname, navigate]);

  return null;
};

export default PWARedirect;
