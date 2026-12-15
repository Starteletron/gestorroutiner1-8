import { GenericSitePanel } from "./GenericSitePanel";

const BlogPanel = () => (
  <GenericSitePanel
    submoduleKey="site_blog"
    pathPrefix="/site/blog/"
    title="Blog"
    description="Publique conteúdos e artigos para atrair público e SEO."
    customFields={[
      { key: "titulo_blog", label: "Título do blog" },
      { key: "descricao_blog", label: "Descrição / tagline", type: "textarea" },
      { key: "autor_padrao", label: "Autor padrão" },
      { key: "categorias", label: "Categorias (uma por linha)", type: "textarea" },
    ]}
  />
);

export default BlogPanel;
