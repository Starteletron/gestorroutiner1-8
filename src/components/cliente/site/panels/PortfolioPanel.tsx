import { GenericSitePanel } from "./GenericSitePanel";

const PortfolioPanel = () => (
  <GenericSitePanel
    submoduleKey="site_portfolio"
    pathPrefix="/site/portfolio/"
    title="Portfólio"
    description="Vitrine dos seus trabalhos e projetos."
    customFields={[
      { key: "profissao", label: "Profissão / Área", placeholder: "Designer, Fotógrafo..." },
      { key: "resumo", label: "Resumo profissional", type: "textarea" },
      { key: "projetos", label: "Projetos (um por linha: Título | URL da imagem)", type: "textarea" },
      { key: "clientes", label: "Clientes atendidos (um por linha)", type: "textarea" },
    ]}
  />
);

export default PortfolioPanel;
