import { useState, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { isDesktopPdv } from "@/lib/desktop";
import DesktopPdvRoutes from "./components/app/DesktopPdvRoutes";
import { AuthProvider } from "@/contexts/AuthContext";
import { ClientProvider } from "@/contexts/ClientContext";
import { ClientThemeProvider } from "@/contexts/ClientThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TenantProvider } from "@/contexts/TenantContext";
import PublicLayout from "./components/layout/PublicLayout";
import AppLayout from "./components/app/AppLayout";
import ClientLayout from "./components/cliente/ClientLayout";
import SplashScreen from "./components/pwa/SplashScreen";
import InstallPrompt from "./components/pwa/InstallPrompt";
import PWARedirect from "./components/pwa/PWARedirect";
import { UpdateNotification } from "./components/pwa/UpdateNotification";
import ModuleRoute from "./components/app/ModuleRoute";
import Index from "./pages/Index";
import Planos from "./pages/Planos";
import Produtos from "./pages/Produtos";
import Download from "./pages/Download";
import CertificadosDigitais from "./pages/CertificadosDigitais";
import Segmentos from "./pages/Segmentos";
import SegmentoDetalhe from "./pages/SegmentoDetalhe";
import Conteudos from "./pages/Conteudos";
import ConteudoDetalhe from "./pages/ConteudoDetalhe";
import SobreNos from "./pages/SobreNos";
import Contato from "./pages/Contato";
import Auth from "./pages/Auth";
import AuthCallback from "./pages/AuthCallback";
import NotFound from "./pages/NotFound";
import CadastroFuncionario from "./pages/CadastroFuncionario";
import ManualSistema from "./pages/ManualSistema";
import TutorialDetalhe from "./pages/app/TutorialDetalhe";
import TutorialEditor from "./pages/app/TutorialEditor";


// App pages
import AppDashboard from "./pages/app/AppDashboard";
import Usuarios from "./pages/app/Usuarios";
import Empresas from "./pages/app/Empresas";
import EmpresaDetalhe from "./pages/app/EmpresaDetalhe";
import MinhasEmpresas from "./pages/app/MinhasEmpresas";
import MinhasTarefas from "./pages/app/MinhasTarefas";
import Processual from "./pages/app/Processual";
import Fiscal from "./pages/app/Fiscal";
import FiscalPendencias from "./pages/app/FiscalPendencias";
import FinanceiroVisaoGeral from "./pages/app/financeiro/FinanceiroVisaoGeral";
import FinanceiroProducao from "./pages/app/financeiro/FinanceiroProducao";
import FinanceiroExtrato from "./pages/app/financeiro/FinanceiroExtrato";
import FinanceiroContasReceber from "./pages/app/financeiro/FinanceiroContasReceber";
import FinanceiroAdiantamentos from "./pages/app/financeiro/FinanceiroAdiantamentos";
import FinanceiroContasPagar from "./pages/app/financeiro/FinanceiroContasPagar";
import FinanceiroCentrosCusto from "./pages/app/financeiro/FinanceiroCentrosCusto";
import FinanceiroConfiguracoes from "./pages/app/financeiro/FinanceiroConfiguracoes";
import FinanceiroPedidos from "./pages/app/financeiro/FinanceiroPedidos";
import FinanceiroApresentacao from "./pages/app/FinanceiroApresentacao";
import GestaoFinanceiraInterna from "./pages/app/GestaoFinanceiraInterna";
import GerenciadorCertificados from "./pages/app/GerenciadorCertificados";
import Contabil from "./pages/app/Contabil";
import Demandas from "./pages/app/Demandas";
import DP from "./pages/app/DP";
import Configuracoes from "./pages/app/Configuracoes";
import IntegracaoSpedy from "./pages/app/IntegracaoSpedy";

import Ferramentas from "./pages/app/Ferramentas";
import EstudoTributario from "./pages/app/EstudoTributario";
import CalculoReducaoBase from "./pages/app/CalculoReducaoBase";
import ConsultaTributariaNCM from "./pages/app/ConsultaTributariaNCM";
import NcmBaseManager from "./pages/app/NcmBaseManager";
import TabelaAliquotasICMS from "./pages/app/TabelaAliquotasICMS";
import PropostaServico from "./pages/app/PropostaServico";

import Conversas from "./pages/app/Conversas";
import CentralSefaz from "./pages/app/CentralSefaz";
import CentralMensagens from "./pages/app/CentralMensagens";
import ViabilidadeList from "./pages/app/viabilidade/ViabilidadeList";
import NovaViabilidade from "./pages/app/viabilidade/NovaViabilidade";
import ConfiguracaoViabilidade from "./pages/app/viabilidade/ConfiguracaoViabilidade";
import Agenda from "./pages/app/Agenda";
import Escritorios from "./pages/admin/Escritorios";
import EscritorioDetalhe from "./pages/admin/EscritorioDetalhe";

// Cliente pages
import ClienteDashboard from "./pages/cliente/ClienteDashboard";
import ClienteMeuCadastro from "./pages/cliente/ClienteMeuCadastro";
import ClienteFinanceiroVisaoGeral from "./pages/cliente/financeiro/ClienteFinanceiroVisaoGeral";
import ClienteFinanceiroProducao from "./pages/cliente/financeiro/ClienteFinanceiroProducao";
import ClienteFinanceiroExtrato from "./pages/cliente/financeiro/ClienteFinanceiroExtrato";
import ClienteFinanceiroContasReceber from "./pages/cliente/financeiro/ClienteFinanceiroContasReceber";
import ClienteFinanceiroAdiantamentos from "./pages/cliente/financeiro/ClienteFinanceiroAdiantamentos";
import ClienteFinanceiroContasPagar from "./pages/cliente/financeiro/ClienteFinanceiroContasPagar";
import ClienteFinanceiroCentrosCusto from "./pages/cliente/financeiro/ClienteFinanceiroCentrosCusto";
import ClienteFinanceiroConfiguracoes from "./pages/cliente/financeiro/ClienteFinanceiroConfiguracoes";
import ClienteFinanceiroNotasFiscais from "./pages/cliente/financeiro/ClienteFinanceiroNotasFiscais";
import ClienteFinanceiroDespesasFixas from "./pages/cliente/financeiro/ClienteFinanceiroDespesasFixas";
import ClienteFinanceiroCompras from "./pages/cliente/financeiro/ClienteFinanceiroCompras";
import ClienteFinanceiroPlanejamento from "./pages/cliente/financeiro/ClienteFinanceiroPlanejamento";
import ClienteFinanceiroInvestimentos from "./pages/cliente/financeiro/ClienteFinanceiroInvestimentos";
import ClienteImpostos from "./pages/cliente/ClienteImpostos";
import ClienteDeclaracoes from "./pages/cliente/ClienteDeclaracoes";
import ClienteDocumentos from "./pages/cliente/ClienteDocumentos";
import ClienteSolicitacoes from "./pages/cliente/ClienteSolicitacoes";
import ClientePerfil from "./pages/cliente/ClientePerfil";
import ClienteProcessos from "./pages/cliente/ClienteProcessos";
import ClienteDespesas from "./pages/cliente/ClienteDespesas";
import PDVLayout from "./pages/cliente/pdv/PDVLayout";
import PDVConfiguracoes from "./pages/cliente/pdv/PDVConfiguracoes";
import PDVSincronizacao from "./pages/cliente/pdv/PDVSincronizacao";
import PDVClientes from "./pages/cliente/pdv/PDVClientes";
import ClienteClientes from "./pages/cliente/ClienteClientes";
import ClienteLogistica from "./pages/cliente/ClienteLogistica";
import ClienteGestaoArmazem from "./pages/cliente/ClienteGestaoArmazem";
import ClienteRelatorioGerencial from "./pages/cliente/ClienteRelatorioGerencial";
import ClienteRescisao from "./pages/cliente/ClienteRescisao";
import ClienteServicos from "./pages/cliente/ClienteServicos";
import ClienteContratos from "./pages/cliente/ClienteContratos";


import ClienteSite from "./pages/cliente/ClienteSite";
import ClienteFuncionarioDetalhe from "./pages/cliente/ClienteFuncionarioDetalhe";
import RhDashboard from "./pages/cliente/rh/RhDashboard";
import RhFuncionarios from "./pages/cliente/rh/RhFuncionarios";
import RhSalarios from "./pages/cliente/rh/RhSalarios";
import RhSalariosFolha from "./pages/cliente/rh/RhSalariosFolha";
import RhSalariosDiarias from "./pages/cliente/rh/RhSalariosDiarias";
import RhComissaoDetalhamento from "./pages/cliente/rh/RhComissaoDetalhamento";
import RhMetas from "./pages/cliente/rh/RhMetas";
import RhAdiantamentos from "./pages/cliente/rh/RhAdiantamentos";
import RhContratos from "./pages/cliente/rh/RhContratos";
import RhFolhaRecibos from "./pages/cliente/rh/RhFolhaRecibos";
import ClienteVendedores from "./pages/cliente/ClienteVendedores";
import ClienteDemandas from "./pages/cliente/ClienteDemandas";
import ClienteGestaoPedidos from "./pages/cliente/ClienteGestaoPedidos";
import PedidosKanbanPage from "./components/cliente/pedidos/PedidosKanbanPage";
import ClienteFiliais from "./pages/cliente/ClienteFiliais";
import LojaPublica from "./pages/loja/LojaPublica";
import LojaProdutoDetalhe from "./pages/loja/LojaProdutoDetalhe";
import LojaCarrinho from "./pages/loja/LojaCarrinho";
import LojaMeusPedidos from "./pages/loja/LojaMeusPedidos";
import StoreWrapper from "./components/loja/StoreWrapper";
import FoodStore from "./pages/food/FoodStore";
import LavaJatoApp from "./pages/lavajato/app/LavaJatoApp";
import LavaJatoGestao from "./pages/lavajato/LavaJatoGestao";
import LavaJatoDashboardAnalytics from "./pages/lavajato/LavaJatoDashboardAnalytics";
import LavaJatoErrorBoundary from "./components/lavajato/LavaJatoErrorBoundary";

import FoodOrderTracking from "./pages/food/FoodOrderTracking";
import FoodConfig from "./pages/food/FoodConfig";
import { AccessLogger } from "@/components/AccessLogger";
import { RealtimeCacheSync } from "@/components/RealtimeCacheSync";

import { MediaViewerProvider } from "@/components/ui/MediaViewer";

// Cache global: mostra o cache instantaneamente, mas sempre revalida com o banco.
// Após qualquer gravação (mutation), todas as consultas ativas são revalidadas,
// para que nenhuma tela fique com dados antigos.
const queryClient: QueryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSettled: () => {
      void queryClient.invalidateQueries();
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 1000,
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: true,
      refetchOnMount: true,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
});


const App = () => {
  const desktopPdv = isDesktopPdv();
  const Router = desktopPdv ? HashRouter : BrowserRouter;
  const [showSplash, setShowSplash] = useState(() => {
    return !desktopPdv && window.matchMedia("(display-mode: standalone)").matches;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <MediaViewerProvider>
          <LanguageProvider>
            <ClientThemeProvider>
              {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
              {!desktopPdv && <InstallPrompt />}
              <UpdateNotification />
              <Router>
                <AuthProvider>
                  <AccessLogger />
                  <RealtimeCacheSync />

                  <TenantProvider>
                    <ClientProvider>
                      {!desktopPdv && <PWARedirect />}
                      {desktopPdv ? <DesktopPdvRoutes /> : (
                      <Routes>
                        {/* Public Routes */}
                        <Route element={<PublicLayout />}>
                          <Route path="/" element={<Index />} />
                          <Route path="/planos" element={<Planos />} />
                          <Route path="/produtos" element={<Produtos />} />
                          <Route path="/download" element={<Download />} />
                          <Route path="/certificados-digitais" element={<CertificadosDigitais />} />
                          <Route path="/segmentos" element={<Segmentos />} />
                          <Route path="/segmentos/:slug" element={<SegmentoDetalhe />} />
                          <Route path="/conteudos" element={<Conteudos />} />
                          <Route path="/conteudos/:slug" element={<ConteudoDetalhe />} />
                          <Route path="/sobre-nos" element={<SobreNos />} />
                          <Route path="/contato" element={<Contato />} />
                          <Route path="/cadastro-funcionario" element={<CadastroFuncionario />} />
                          <Route path="/manual" element={<ManualSistema />} />
                          <Route path="/manual/:slug" element={<TutorialDetalhe />} />
                        </Route>

                        <Route path="/auth" element={<Auth />} />
                        <Route path="/auth/callback" element={<AuthCallback />} />

                        {/* App Layout Routes */}
                        <Route path="/app" element={<AppLayout />}>
                          <Route index element={<Navigate to="/app/dashboard" replace />} />
                          <Route path="dashboard" element={<AppDashboard />} />
                          <Route path="usuarios" element={<ModuleRoute moduleId="usuarios"><Usuarios /></ModuleRoute>} />
                          <Route path="empresas" element={<ModuleRoute moduleId="empresas"><Empresas /></ModuleRoute>} />
                          <Route path="empresas/:id" element={<ModuleRoute moduleId="empresas"><EmpresaDetalhe /></ModuleRoute>} />
                          <Route path="minhas-empresas" element={<ModuleRoute moduleId="minhas-empresas"><MinhasEmpresas /></ModuleRoute>} />
                          <Route path="minhas-tarefas" element={<MinhasTarefas />} />
                          <Route path="processual" element={<ModuleRoute moduleId="processual"><Processual /></ModuleRoute>} />
                          <Route path="fiscal" element={<ModuleRoute moduleId="fiscal"><Fiscal /></ModuleRoute>} />
                          <Route path="fiscal/pendencias" element={<ModuleRoute moduleId="fiscal"><FiscalPendencias /></ModuleRoute>} />
                          <Route path="financeiro" element={<ModuleRoute moduleId="financeiro"><FinanceiroVisaoGeral /></ModuleRoute>} />
                          <Route path="financeiro/producao" element={<ModuleRoute moduleId="financeiro"><FinanceiroProducao /></ModuleRoute>} />
                          <Route path="financeiro/pedidos" element={<ModuleRoute moduleId="financeiro"><FinanceiroPedidos /></ModuleRoute>} />
                          <Route path="financeiro/extrato" element={<ModuleRoute moduleId="financeiro"><FinanceiroExtrato /></ModuleRoute>} />
                          <Route path="financeiro/contas-receber" element={<ModuleRoute moduleId="financeiro"><FinanceiroContasReceber /></ModuleRoute>} />
                          <Route path="financeiro/adiantamentos" element={<ModuleRoute moduleId="financeiro"><FinanceiroAdiantamentos /></ModuleRoute>} />
                          <Route path="financeiro/contas-pagar" element={<ModuleRoute moduleId="financeiro"><FinanceiroContasPagar /></ModuleRoute>} />
                          <Route path="financeiro/centros-custo" element={<ModuleRoute moduleId="financeiro"><FinanceiroCentrosCusto /></ModuleRoute>} />
                          <Route path="financeiro/configuracoes" element={<ModuleRoute moduleId="financeiro"><FinanceiroConfiguracoes /></ModuleRoute>} />
                          <Route path="financeiro/apresentacao" element={<ModuleRoute moduleId="financeiro"><FinanceiroApresentacao /></ModuleRoute>} />
                          <Route path="gestao-financeira-interna" element={<ModuleRoute moduleId="gestao-financeira"><GestaoFinanceiraInterna /></ModuleRoute>} />
                          <Route path="certificados" element={<ModuleRoute moduleId="certificados"><GerenciadorCertificados /></ModuleRoute>} />
                          <Route path="contabil" element={<ModuleRoute moduleId="contabil"><Contabil /></ModuleRoute>} />
                          <Route path="demandas" element={<ModuleRoute moduleId="demandas"><Demandas /></ModuleRoute>} />
                          <Route path="dp" element={<ModuleRoute moduleId="dp"><DP /></ModuleRoute>} />
                          <Route path="configuracoes" element={<ModuleRoute moduleId="configuracoes"><Configuracoes /></ModuleRoute>} />
                          <Route path="integracao-spedy" element={<ModuleRoute moduleId="configuracoes"><IntegracaoSpedy /></ModuleRoute>} />
                          
                          <Route path="ferramentas" element={<ModuleRoute moduleId="ferramentas"><Ferramentas /></ModuleRoute>} />
                          <Route path="estudo-tributario" element={<EstudoTributario />} />
                          <Route path="ferramentas/reducao-base" element={<ModuleRoute moduleId="reducao-base"><CalculoReducaoBase /></ModuleRoute>} />
                          <Route path="ferramentas/consulta-ncm" element={<ModuleRoute moduleId="consulta-ncm"><ConsultaTributariaNCM /></ModuleRoute>} />
                          <Route path="ferramentas/consulta-ncm/base" element={<ModuleRoute moduleId="base-ncm"><NcmBaseManager /></ModuleRoute>} />
                          <Route path="ferramentas/aliquotas-interestaduais" element={<ModuleRoute moduleId="aliquotas"><TabelaAliquotasICMS /></ModuleRoute>} />
                          <Route path="ferramentas/proposta-servico" element={<ModuleRoute moduleId="proposta-servico"><PropostaServico /></ModuleRoute>} />
                          <Route path="ferramentas/rescisao" element={<ModuleRoute moduleId="rescisao"><ClienteRescisao /></ModuleRoute>} />

                          <Route path="conversas" element={<ModuleRoute moduleId="conversas"><Conversas /></ModuleRoute>} />
                          <Route path="central-sefaz" element={<ModuleRoute moduleId="central-sefaz"><CentralSefaz /></ModuleRoute>} />
                          <Route path="mensagens" element={<ModuleRoute moduleId="central-mensagens"><CentralMensagens /></ModuleRoute>} />
                           <Route path="agenda" element={<ModuleRoute moduleId="agenda"><Agenda /></ModuleRoute>} />
                            <Route path="viabilidade" element={<ModuleRoute moduleId="viabilidade"><ViabilidadeList /></ModuleRoute>} />
                            <Route path="viabilidade/nova" element={<ModuleRoute moduleId="viabilidade"><NovaViabilidade /></ModuleRoute>} />
                            <Route path="viabilidade/:id" element={<ModuleRoute moduleId="viabilidade"><NovaViabilidade /></ModuleRoute>} />
                            <Route path="viabilidade/config" element={<ModuleRoute moduleId="viabilidade"><ConfiguracaoViabilidade /></ModuleRoute>} />
                          <Route path="manual" element={<ManualSistema />} />
                          <Route path="manual/novo" element={<TutorialEditor />} />
                          <Route path="manual/:slug/editar" element={<TutorialEditor />} />
                          <Route path="manual/:slug" element={<TutorialDetalhe />} />

                        </Route>

                        {/* Admin Routes */}
                        <Route path="/admin" element={<AppLayout />}>
                          <Route path="escritorios" element={<ModuleRoute moduleId="escritorios"><Escritorios /></ModuleRoute>} />
                          <Route path="escritorios/:id" element={<ModuleRoute moduleId="escritorios"><EscritorioDetalhe /></ModuleRoute>} />
                        </Route>

                        {/* Cliente Layout Routes */}
                        <Route path="/cliente" element={<ClientLayout />}>
                          <Route index element={<ClienteDashboard />} />
                          <Route path="meu-cadastro" element={<ClienteMeuCadastro />} />
                          <Route path="financeiro" element={<ClienteFinanceiroVisaoGeral />} />
                          <Route path="financeiro/producao" element={<ClienteFinanceiroProducao />} />
                          {/* Pedidos: quadro Kanban (com alternância para Lista) dentro do Financeiro */}
                          <Route path="financeiro/pedidos" element={<PedidosKanbanPage />} />
                          <Route path="financeiro/notas-fiscais" element={<ClienteFinanceiroNotasFiscais />} />
                          <Route path="financeiro/despesas-fixas" element={<ClienteFinanceiroDespesasFixas />} />
                          <Route path="financeiro/compras" element={<ClienteFinanceiroCompras />} />
                          <Route path="financeiro/planejamento" element={<ClienteFinanceiroPlanejamento />} />
                          <Route path="financeiro/investimentos" element={<ClienteFinanceiroInvestimentos />} />
                          <Route path="financeiro/extrato" element={<ClienteFinanceiroExtrato />} />
                          <Route path="financeiro/contas-receber" element={<ClienteFinanceiroContasReceber />} />
                          <Route path="financeiro/adiantamentos" element={<ClienteFinanceiroAdiantamentos />} />
                          <Route path="financeiro/contas-pagar" element={<ClienteFinanceiroContasPagar />} />
                          <Route path="financeiro/centros-custo" element={<ClienteFinanceiroCentrosCusto />} />
                          <Route path="financeiro/configuracoes" element={<ClienteFinanceiroConfiguracoes />} />
                          <Route path="impostos" element={<ClienteImpostos />} />
                          <Route path="declaracoes" element={<ClienteDeclaracoes />} />
                          <Route path="documentos" element={<ClienteDocumentos />} />
                          <Route path="solicitacoes" element={<ClienteSolicitacoes />} />
                          <Route path="perfil" element={<ClientePerfil />} />
                          <Route path="processos" element={<ClienteProcessos />} />
                          <Route path="despesas" element={<ClienteDespesas />} />
                          <Route path="pdv" element={<PDVLayout />} />
                          <Route path="pdv/configuracoes" element={<PDVConfiguracoes />} />
                          <Route path="pdv/sincronizacao" element={<PDVSincronizacao />} />
                          <Route path="pdv/clientes" element={<ClienteClientes />} />
                          <Route path="clientes" element={<ClienteClientes />} />
                          <Route path="clientes/ciclo-de-vida" element={<ClienteClientes />} />
                          <Route path="clientes/templates-whatsapp" element={<ClienteClientes />} />
                          <Route path="clientes/disparo-em-massa" element={<ClienteClientes />} />
                          <Route path="logistica" element={<ClienteLogistica />} />
                          <Route path="armazem" element={<ClienteGestaoArmazem />} />
                          <Route path="relatorio-gerencial" element={<ClienteRelatorioGerencial />} />
                          <Route path="rescisao" element={<ClienteRescisao />} />
                          <Route path="servicos" element={<ClienteServicos />} />
                          <Route path="contratos" element={<ClienteContratos />} />
                          <Route path="lavajato" element={<LavaJatoGestao />} />
                          <Route path="lavajato/gestao" element={<LavaJatoGestao />} />
                          <Route path="lavajato/dashboard" element={<LavaJatoDashboardAnalytics />} />


                          <Route path="site" element={<ClienteSite />} />
                          <Route path="site/:submoduleKey" element={<ClienteSite />} />
                          <Route path="funcionarios" element={<RhFuncionarios />} />
                          <Route path="funcionarios/:id" element={<ClienteFuncionarioDetalhe />} />
                          <Route path="salarios" element={<RhSalarios />} />
                          <Route path="rh" element={<RhDashboard />} />
                          <Route path="rh/funcionarios" element={<RhFuncionarios />} />
                          <Route path="rh/salarios" element={<RhSalarios />} />
                          <Route path="rh/salarios/folha" element={<RhSalariosFolha />} />
                          <Route path="rh/salarios/diarias" element={<RhSalariosDiarias />} />
                          <Route path="rh/salarios/comissao" element={<RhComissaoDetalhamento />} />
                          <Route path="salarios/folha" element={<RhSalariosFolha />} />
                          <Route path="salarios/diarias" element={<RhSalariosDiarias />} />
                          <Route path="salarios/comissao" element={<RhComissaoDetalhamento />} />
                          <Route path="rh/metas" element={<RhMetas />} />
                          <Route path="rh/adiantamentos" element={<RhAdiantamentos />} />
                          <Route path="rh/contratos" element={<RhContratos />} />
                          <Route path="rh/folha-recibos" element={<RhFolhaRecibos />} />
                          <Route path="vendedores" element={<ClienteVendedores />} />
                          <Route path="demandas" element={<ClienteDemandas />} />
                          <Route path="pedidos" element={<ClienteGestaoPedidos />} />
                          <Route path="filiais" element={<ClienteFiliais />} />
                          <Route path="configuracoes" element={<PDVConfiguracoes />} />
                          <Route path="manual" element={<ManualSistema />} />
                          <Route path="manual/:slug" element={<TutorialDetalhe />} />
                        </Route>

                        {/* Loja Routes */}
                        <Route path="/loja/:slug" element={<StoreWrapper><Outlet /></StoreWrapper>}>
                          <Route index element={<LojaPublica />} />
                          <Route path="produto/:productId" element={<LojaProdutoDetalhe />} />
                          <Route path="kit/:kitId" element={<LojaProdutoDetalhe />} />
                          <Route path="carrinho" element={<LojaCarrinho />} />
                          <Route path="meus-pedidos" element={<LojaMeusPedidos />} />
                        </Route>

                        {/* App mobile do Lava-Jato */}
                        <Route path="/lj/:slug" element={<LavaJatoErrorBoundary><LavaJatoApp /></LavaJatoErrorBoundary>} />

                        {/* Food (cardápio digital) */}
                        <Route path="/food/:slug" element={<FoodStore />} />

                        <Route path="/food/:slug/pedido/:id" element={<FoodOrderTracking />} />
                        <Route path="/app/food-config" element={<FoodConfig />} />

                        {/* Catch-all */}
                        <Route path="*" element={<NotFound />} />
                      </Routes>
                      )}
                    </ClientProvider>
                  </TenantProvider>
                </AuthProvider>
              </Router>
              <Toaster />
              <Sonner />
            </ClientThemeProvider>
          </LanguageProvider>
        </MediaViewerProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
