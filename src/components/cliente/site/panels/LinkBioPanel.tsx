import { GenericSitePanel } from "./GenericSitePanel";

const LinkBioPanel = () => (
  <GenericSitePanel
    submoduleKey="site_linkbio"
    pathPrefix="/site/bio/"
    title="Link na Bio"
    description="Sua página única com todos os links importantes."
    customFields={[
      { key: "nome_exibicao", label: "Nome de exibição" },
      { key: "bio", label: "Bio curta", type: "textarea" },
      { key: "links", label: "Links (um por linha: Texto | URL)", type: "textarea", placeholder: "Meu site | https://...\nInstagram | https://instagram.com/..." },
    ]}
  />
);

export default LinkBioPanel;
