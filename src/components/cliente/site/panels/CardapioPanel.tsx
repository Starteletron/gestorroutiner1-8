import { GenericSitePanel } from "./GenericSitePanel";

const CardapioPanel = () => (
  <GenericSitePanel
    submoduleKey="site_cardapio"
    pathPrefix="/site/cardapio/"
    title="Cardápio Digital"
    description="Cardápio somente para visualização (sem checkout). Para vendas com delivery use o módulo Food."
    customFields={[
      { key: "descricao", label: "Descrição do estabelecimento", type: "textarea" },
      { key: "categorias", label: "Categorias (uma por linha)", type: "textarea", placeholder: "Entradas\nPratos principais\nSobremesas" },
      { key: "observacoes", label: "Observações do cardápio", type: "textarea" },
    ]}
  />
);

export default CardapioPanel;
