import { GenericSitePanel } from "./GenericSitePanel";

const LandingPanel = () => (
  <GenericSitePanel
    submoduleKey="site_landing"
    pathPrefix="/site/landing/"
    title="Landing Page"
    description="Página de conversão focada em uma oferta ou campanha."
    customFields={[
      { key: "headline", label: "Headline principal", placeholder: "A solução definitiva para..." },
      { key: "subheadline", label: "Subheadline", type: "textarea" },
      { key: "beneficios", label: "Benefícios (um por linha)", type: "textarea" },
      { key: "prova_social", label: "Prova social / depoimentos", type: "textarea" },
      { key: "oferta", label: "Descrição da oferta", type: "textarea" },
      { key: "cta_label", label: "Texto do CTA", placeholder: "Quero começar" },
      { key: "cta_link", label: "Link do CTA", type: "url" },
      { key: "video_url", label: "URL do vídeo (YouTube/Vimeo)", type: "url" },
    ]}
  />
);

export default LandingPanel;
