import { ReactNode } from "react";
import { DadosMinhaEmpresaForm } from "./DadosMinhaEmpresaForm";
import { AcessosGovForm } from "./AcessosGovForm";
import { CertificadoDigitalForm } from "./CertificadoDigitalForm";
import { HonorariosForm } from "./HonorariosForm";
import { CodigosExternosForm } from "./CodigosExternosForm";
import { IBPTIntegrationForm } from "./IBPTIntegrationForm";
import { ObservacoesForm } from "./ObservacoesForm";
import { ModulosHabilitacaoForm } from "./ModulosHabilitacaoForm";
import { PlanoConfigCard } from "../PlanoConfigCard";
import { ResponsaveisTab } from "../ResponsaveisTab";
import { ImpostosTab } from "../ImpostosTab";
import { ObrigacoesTab } from "../ObrigacoesTab";
import { ParcelamentosTab } from "../ParcelamentosTab";
import { DiretoriosTab } from "../DiretoriosTab";
import { FiliaisTab } from "../FiliaisTab";
import { FiscalEmissaoTab } from "../FiscalEmissaoTab";
import { PlanoAcessosTab } from "../PlanoAcessosTab";
import { TaxRatesConfig } from "../TaxRatesConfig";
import { CompetenciaManager } from "../CompetenciaManager";
import { EmployeesList } from "../../dp/EmployeesList";
import { DocumentosTab } from "../DocumentosTab";
import { RoutinesPanel } from "@/components/routines/RoutinesPanel";
import { ConfiguracaoImpostosTab } from "../fiscal/ConfiguracaoImpostosTab";
import ServiceInvoiceSettingsCard from "@/components/fiscal/ServiceInvoiceSettingsCard";
import ServiceCatalogManager from "@/components/fiscal/ServiceCatalogManager";
import { EnvioConfigForm } from "./EnvioConfigForm";



export interface ConfigItem {
  id: string;
  n: number;
  label: string;
  render?: (ctx: { empresa: any; companyId: string; refetch: () => void }) => ReactNode;
}

export interface ConfigCategory {
  key: string;
  label: string;
  items: ConfigItem[];
}

const Placeholder = ({ label }: { label: string }) => (
  <div className="rounded-md border border-dashed border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
    <p className="font-medium text-foreground mb-1">{label}</p>
    <p>Em breve — este módulo ainda não está disponível.</p>
  </div>
);

export const CONFIG_CATEGORIES: ConfigCategory[] = [
  {
    key: "principais",
    label: "Principais",
    items: [
      { id: "dados", n: 1, label: "Dados da Minha Empresa", render: ({ empresa, companyId, refetch }) => <DadosMinhaEmpresaForm empresa={empresa} companyId={companyId} onSaved={refetch} /> },
      { id: "responsaveis", n: 2, label: "Responsáveis", render: ({ companyId }) => <ResponsaveisTab companyId={companyId} /> },
      { id: "acessos", n: 3, label: "Acessos ao Portal", render: ({ companyId, empresa }) => <PlanoAcessosTab companyId={companyId} empresa={empresa as any} /> },
      { id: "diretorios", n: 4, label: "Diretórios", render: ({ companyId, empresa, refetch }) => <DiretoriosTab companyId={companyId} empresa={empresa as any} onSuccess={refetch} /> },
      { id: "filiais", n: 5, label: "Filiais", render: ({ companyId, empresa }) => <FiliaisTab companyId={companyId} empresa={empresa as any} /> },
      { id: "rh", n: 6, label: "RH / Funcionários", render: ({ companyId, empresa }) => <EmployeesList companyId={companyId} companyName={empresa?.razao_social} /> },
      { id: "documentos", n: 7, label: "Documentos", render: ({ companyId, empresa }) => <DocumentosTab companyId={companyId} diretorioRaiz={empresa?.diretorio_raiz} /> },
      { id: "plano", n: 8, label: "Plano e Configurações", render: ({ companyId, empresa }) => <PlanoConfigCard companyId={companyId} empresa={empresa} activeCount={0} /> },
      { id: "config-impostos", n: 9, label: "Configuração de Impostos", render: ({ companyId, empresa }) => <ConfiguracaoImpostosTab companyId={companyId} empresa={empresa} /> },
      { id: "config-envio", n: 10, label: "Configuração de Envio", render: ({ companyId }) => <EnvioConfigForm companyId={companyId} /> },

    ],
  },
  {
    key: "financas",
    label: "Finanças",
    items: [
      { id: "obrigacoes", n: 1, label: "Obrigações", render: ({ companyId }) => <ObrigacoesTab companyId={companyId} /> },
      { id: "rotina", n: 2, label: "Rotina", render: ({ companyId }) => <RoutinesPanel companyId={companyId} /> },
      { id: "impostos", n: 3, label: "Impostos", render: ({ companyId, empresa }) => <ImpostosTab companyId={companyId} isMei={empresa?.regime_tributario?.toLowerCase() === "mei"} /> },
      { id: "parcelamentos", n: 4, label: "Parcelamentos", render: ({ companyId }) => <ParcelamentosTab companyId={companyId} /> },
      { id: "fiscal-emissao", n: 5, label: "Emissão Fiscal", render: ({ companyId }) => <FiscalEmissaoTab companyId={companyId} /> },
      { id: "nfse-config", n: 6, label: "Configuração de NFS-e", render: ({ companyId }) => <ServiceInvoiceSettingsCard companyId={companyId} /> },
      { id: "catalogo-servicos", n: 7, label: "Catálogo de Serviços (fiscal)", render: ({ companyId }) => <ServiceCatalogManager companyId={companyId} mode="accounting" /> },
      { id: "aliquotas", n: 8, label: "Alíquotas de Impostos", render: ({ companyId }) => <TaxRatesConfig companyId={companyId} /> },
      { id: "competencias", n: 9, label: "Competências Fiscais", render: () => <CompetenciaManager /> },
      { id: "honorarios", n: 10, label: "Honorários e Vencimento", render: ({ empresa, refetch }) => <HonorariosForm empresa={empresa} onSaved={refetch} /> },

    ],
  },
  {
    key: "acessos-integracoes",
    label: "Acessos & Integrações",
    items: [
      { id: "gov", n: 1, label: "Acessos Governamentais (Portais)", render: ({ empresa, companyId, refetch }) => <AcessosGovForm empresa={empresa} companyId={companyId} onSaved={refetch} /> },
      { id: "certificado", n: 2, label: "Certificado Digital", render: ({ empresa, refetch }) => <CertificadoDigitalForm empresa={empresa} onSaved={refetch} /> },
      { id: "codigos", n: 3, label: "Códigos Externos (Domínio, DIEF, Drive)", render: ({ empresa, refetch }) => <CodigosExternosForm empresa={empresa} onSaved={refetch} /> },
      { id: "ibpt", n: 4, label: "Integração IBPT – De Olho no Imposto", render: ({ empresa, refetch }) => <IBPTIntegrationForm empresa={empresa} onSaved={refetch} /> },
    ],
  },
  {
    key: "administrativo",
    label: "Administrativo",
    items: [
      { id: "modulos", n: 1, label: "Módulos Habilitados", render: ({ empresa, companyId, refetch }) => <ModulosHabilitacaoForm empresa={empresa} companyId={companyId} onSaved={refetch} /> },
      { id: "observacoes", n: 2, label: "Situação e Observações Internas", render: ({ empresa, refetch }) => <ObservacoesForm empresa={empresa} onSaved={refetch} /> },
    ],
  },
];

export const renderItemContent = (item: ConfigItem, ctx: { empresa: any; companyId: string; refetch: () => void }): ReactNode => {
  if (item.render) return item.render(ctx);
  return <Placeholder label={item.label} />;
};
