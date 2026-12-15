import { useState } from "react";
import {
  Database,
  CheckCircle2,
  CalendarClock,
  GitBranch,
  Library,
  Search as SearchIcon,
  Star,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useIcmsStore } from "@/lib/icms-interstate";
import ConsultaTab from "@/components/app/ferramentas/icms/ConsultaTab";
import MatrizTab from "@/components/app/ferramentas/icms/MatrizTab";
import TabelaCompletaTab from "@/components/app/ferramentas/icms/TabelaCompletaTab";
import SimuladorTab from "@/components/app/ferramentas/icms/SimuladorTab";
import HistoricoTab from "@/components/app/ferramentas/icms/HistoricoTab";
import FavoritosTab from "@/components/app/ferramentas/icms/FavoritosTab";
import AtualizacoesTab from "@/components/app/ferramentas/icms/AtualizacoesTab";
import AdministracaoTab from "@/components/app/ferramentas/icms/AdministracaoTab";

export default function TabelaAliquotasICMS() {
  const { user, profile, isAdmin } = useAuth();
  const { base, historico, favoritos } = useIcmsStore();
  const [tab, setTab] = useState("consulta");

  const usuario = profile?.full_name || user?.email || "Usuário";
  const vigentes = base.regras.filter((r) => r.status === "Vigente").length;

  const kpis = [
    { icon: Database, label: "Regras cadastradas", value: base.regras.length.toLocaleString("pt-BR") },
    { icon: CheckCircle2, label: "Regras vigentes", value: vigentes.toLocaleString("pt-BR") },
    { icon: CalendarClock, label: "Última atualização", value: base.ultimaAtualizacao },
    { icon: GitBranch, label: "Versão da base", value: base.versao },
    { icon: Library, label: "Fonte", value: base.fonte },
    { icon: SearchIcon, label: "Consultas realizadas", value: historico.length.toLocaleString("pt-BR") },
    { icon: Star, label: "Favoritos", value: favoritos.length.toLocaleString("pt-BR") },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold text-foreground font-display">
          Tabela de Alíquotas Interestaduais
        </h1>
        <p className="text-muted-foreground mt-2">
          Central inteligente de consulta das alíquotas interestaduais de ICMS — pesquisa, matriz,
          simulação e administração da base tributária.
        </p>
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
        {kpis.map((k) => (
          <Card key={k.label} className="border-border/60">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <k.icon className="h-3.5 w-3.5" />
                <span className="truncate">{k.label}</span>
              </div>
              <p className="mt-1.5 text-lg font-bold truncate" title={String(k.value)}>
                {k.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-6">
        <div className="overflow-x-auto">
          <TabsList className="w-max">
            <TabsTrigger value="consulta">Consulta Inteligente</TabsTrigger>
            <TabsTrigger value="matriz">Matriz Interestadual</TabsTrigger>
            <TabsTrigger value="tabela">Tabela Completa</TabsTrigger>
            <TabsTrigger value="simulador">Simulador</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
            <TabsTrigger value="favoritos">Favoritos</TabsTrigger>
            <TabsTrigger value="atualizacoes">Atualizações</TabsTrigger>
            <TabsTrigger value="admin">Administração</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="consulta">
          <ConsultaTab usuario={usuario} />
        </TabsContent>
        <TabsContent value="matriz">
          <MatrizTab />
        </TabsContent>
        <TabsContent value="tabela">
          <TabelaCompletaTab />
        </TabsContent>
        <TabsContent value="simulador">
          <SimuladorTab />
        </TabsContent>
        <TabsContent value="historico">
          <HistoricoTab />
        </TabsContent>
        <TabsContent value="favoritos">
          <FavoritosTab onOpen={() => setTab("consulta")} />
        </TabsContent>
        <TabsContent value="atualizacoes">
          <AtualizacoesTab />
        </TabsContent>
        <TabsContent value="admin">
          <AdministracaoTab usuario={usuario} autorizado={isAdmin} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
