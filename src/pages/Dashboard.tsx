import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { ChangePasswordModal } from "@/components/ChangePasswordModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  LogOut, 
  Users, 
  Building2, 
  FileText, 
  Calculator, 
  TrendingUp,
  Settings,
  Shield
} from "lucide-react";

const Dashboard = () => {
  const { user, profile, roles, loading, signOut, isAdmin, isInternalUser } = useAuth();
  const navigate = useNavigate();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/auth");
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (profile?.must_change_password) {
      setShowPasswordModal(true);
    }
  }, [profile]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  if (!user) return null;

  const modules = [
    { icon: Users, title: "Usuários", description: "Gerenciar usuários e permissões", color: "text-blue-500" },
    { icon: Building2, title: "Empresas", description: "Cadastro e gestão de empresas", color: "text-emerald-500" },
    { icon: FileText, title: "Processual", description: "Ciclo de vida legal", color: "text-purple-500" },
    { icon: Calculator, title: "Fiscal", description: "Rotinas fiscais e tributárias", color: "text-orange-500" },
    { icon: TrendingUp, title: "Financeiro", description: "Conciliação e relatórios", color: "text-green-500" },
    { icon: Settings, title: "Configurações", description: "Ajustes do sistema", color: "text-gray-500" },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
              <span className="font-display text-lg font-bold text-primary-foreground">CF</span>
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-foreground">ContaFlow</h1>
              <p className="text-xs text-muted-foreground">Área Interna</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-sm font-medium text-foreground">{profile?.full_name || profile?.email}</p>
              <div className="flex items-center gap-1 justify-end">
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 text-xs text-accent">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
                {isInternalUser && !isAdmin && (
                  <span className="text-xs text-muted-foreground">Interno</span>
                )}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" />
              Sair
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h2 className="font-display text-2xl font-bold text-foreground">
            Bem-vindo, {profile?.full_name?.split(" ")[0] || "Usuário"}!
          </h2>
          <p className="text-muted-foreground mt-1">
            Acesse os módulos do sistema abaixo.
          </p>
        </div>

        {/* Info Card */}
        <Card className="mb-8 border-accent/20 bg-accent/5">
          <CardContent className="py-4">
            <div className="flex items-center gap-4">
              <Shield className="h-8 w-8 text-accent" />
              <div>
                <p className="font-medium text-foreground">Você está logado como:</p>
                <p className="text-sm text-muted-foreground">
                  {profile?.email} • Roles: {roles.length > 0 ? roles.join(", ") : "Nenhuma"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Modules Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {modules.map((module) => (
            <Card 
              key={module.title} 
              className="card-hover cursor-pointer group"
            >
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg bg-muted ${module.color}`}>
                    <module.icon className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-lg group-hover:text-accent transition-colors">
                    {module.title}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <CardDescription>{module.description}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      {/* Change Password Modal */}
      <ChangePasswordModal 
        open={showPasswordModal} 
        onSuccess={() => setShowPasswordModal(false)} 
      />
    </div>
  );
};

export default Dashboard;
