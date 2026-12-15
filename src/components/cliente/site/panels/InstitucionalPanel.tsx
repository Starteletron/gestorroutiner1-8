import { GenericSitePanel } from "./GenericSitePanel";

const InstitucionalPanel = () => (
  <GenericSitePanel
    submoduleKey="site_institucional"
    pathPrefix="/site/institucional/"
    title="Site Institucional"
    description="Página de apresentação da sua empresa com hero, sobre, serviços e contato."
    customFields={[
      { key: "hero_titulo", label: "Título do Hero", placeholder: "Bem-vindo à nossa empresa" },
      { key: "hero_subtitulo", label: "Subtítulo do Hero", type: "textarea" },
      { key: "hero_cta_label", label: "Texto do botão CTA", placeholder: "Fale conosco" },
      { key: "hero_cta_link", label: "Link do botão CTA", type: "url", placeholder: "https://wa.me/..." },
      { key: "sobre", label: "Texto Sobre Nós", type: "textarea" },
      { key: "servicos", label: "Serviços (um por linha)", type: "textarea", placeholder: "Consultoria\nProjetos\nSuporte" },
      { key: "endereco", label: "Endereço" },
      { key: "cidade_uf", label: "Cidade/UF" },
    ]}
  />
);

export default InstitucionalPanel;
