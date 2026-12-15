import { GenericSitePanel } from "./GenericSitePanel";

const CatalogoPanel = () => (
  <GenericSitePanel
    submoduleKey="site_catalogo"
    pathPrefix="/site/catalogo/"
    title="Catálogo Digital"
    description="Catálogo de produtos para consulta e orçamento (sem carrinho de compras)."
    customFields={[
      { key: "descricao", label: "Descrição do catálogo", type: "textarea" },
      { key: "categorias_visiveis", label: "Categorias a exibir (uma por linha)", type: "textarea" },
      { key: "mostrar_preco", label: "Mostrar preço (sim/não)", placeholder: "sim" },
      { key: "cta_orcamento", label: "Texto do CTA de orçamento", placeholder: "Solicitar orçamento" },
      { key: "whatsapp_orcamento", label: "WhatsApp para orçamento" },
    ]}
  />
);

export default CatalogoPanel;
