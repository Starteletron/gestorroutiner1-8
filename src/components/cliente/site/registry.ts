import { lazy, ComponentType } from "react";
import {
  Globe, ShoppingCart, UtensilsCrossed, Calendar, Hotel, GraduationCap,
  Dumbbell, Car, Home, Briefcase, Ticket, CreditCard, Package, Smartphone,
  BookOpen, MessageCircle, Palette, Newspaper, Droplets, LucideIcon,
} from "lucide-react";
import { SiteSubmoduleKey } from "@/lib/client-modules";
import LavaJatoPanel from "./panels/LavaJatoPanel";

const EcommercePanel = lazy(() => import("./panels/EcommercePanel"));
const FoodPanel = lazy(() => import("./panels/FoodPanel"));
const InstitucionalPanel = lazy(() => import("./panels/InstitucionalPanel"));
const AgendamentoPanel = lazy(() => import("./panels/AgendamentoPanel"));
const LandingPanel = lazy(() => import("./panels/LandingPanel"));
const LinkBioPanel = lazy(() => import("./panels/LinkBioPanel"));
const PortfolioPanel = lazy(() => import("./panels/PortfolioPanel"));
const CardapioPanel = lazy(() => import("./panels/CardapioPanel"));
const CatalogoPanel = lazy(() => import("./panels/CatalogoPanel"));
const BlogPanel = lazy(() => import("./panels/BlogPanel"));
const ComingSoonPanelLazy = lazy(() => import("./panels/ComingSoonPanel").then(m => ({ default: m.ComingSoonPanel })));

export interface SiteSubmoduleRegistryEntry {
  key: SiteSubmoduleKey;
  label: string;
  icon: LucideIcon;
  component: ComponentType<any>;
  props?: Record<string, any>;
  implemented: boolean;
}

const comingSoon = (
  key: SiteSubmoduleKey,
  title: string,
  description: string,
  features: string[],
): { component: ComponentType<any>; props: Record<string, any> } => ({
  component: ComingSoonPanelLazy,
  props: { submoduleKey: key, title, description, features },
});

export const SITE_SUBMODULE_REGISTRY: SiteSubmoduleRegistryEntry[] = [
  { key: "site_institucional", label: "Site Institucional", icon: Globe, component: InstitucionalPanel, implemented: true },
  { key: "site_ecommerce", label: "E-commerce", icon: ShoppingCart, component: EcommercePanel, implemented: true },
  { key: "site_food", label: "Food / Delivery", icon: UtensilsCrossed, component: FoodPanel, implemented: true },
  { key: "site_agendamento", label: "Agendamento", icon: Calendar, component: AgendamentoPanel, implemented: true },
  { key: "site_landing", label: "Landing Page", icon: Smartphone, component: LandingPanel, implemented: true },
  { key: "site_linkbio", label: "Link na Bio", icon: MessageCircle, component: LinkBioPanel, implemented: true },
  { key: "site_portfolio", label: "Portfólio", icon: Palette, component: PortfolioPanel, implemented: true },
  { key: "site_cardapio", label: "Cardápio Digital", icon: BookOpen, component: CardapioPanel, implemented: true },
  { key: "site_catalogo", label: "Catálogo Digital", icon: Package, component: CatalogoPanel, implemented: true },
  { key: "site_blog", label: "Blog", icon: Newspaper, component: BlogPanel, implemented: true },
  { key: "site_lavajato", label: "Lava-Jato", icon: Droplets, component: LavaJatoPanel, implemented: true },
  {
    key: "site_hotelaria", label: "Hotelaria", icon: Hotel, implemented: false,
    ...comingSoon("site_hotelaria", "Hotelaria", "Reservas de quartos, calendário de disponibilidade e integração com PMS.",
      ["Cadastro de quartos e tarifas", "Motor de reservas online", "Calendário de disponibilidade", "Regras de estadia mínima", "Integração com channel manager"]),
  } as any,
  {
    key: "site_educacao", label: "Educação / EAD", icon: GraduationCap, implemented: false,
    ...comingSoon("site_educacao", "Educação / EAD", "Catálogo de cursos, matrículas, aulas em vídeo e certificados.",
      ["Catálogo de cursos", "Matrícula online", "Player de aulas", "Provas e certificados", "Área do aluno"]),
  } as any,
  {
    key: "site_academia", label: "Academia", icon: Dumbbell, implemented: false,
    ...comingSoon("site_academia", "Academia", "Planos, agenda de aulas, check-in por QR e assinaturas recorrentes.",
      ["Planos e mensalidades", "Agenda de aulas", "Check-in via QR", "Ficha de treino", "Gestão de alunos"]),
  } as any,
  {
    key: "site_locacao", label: "Locação", icon: Car, implemented: false,
    ...comingSoon("site_locacao", "Locação", "Reserva de veículos, máquinas e equipamentos por período.",
      ["Cadastro de itens locáveis", "Calendário de reservas", "Cálculo por diária/hora", "Contratos e cauções", "Vistoria com fotos"]),
  } as any,
  {
    key: "site_imobiliaria", label: "Imobiliária", icon: Home, implemented: false,
    ...comingSoon("site_imobiliaria", "Imobiliária", "Portal de imóveis com busca por localização, filtros e propostas.",
      ["Cadastro de imóveis", "Busca por localização", "Filtros avançados", "Envio de propostas", "Integração com portais"]),
  } as any,
  {
    key: "site_marketplace", label: "Marketplace", icon: Briefcase, implemented: false,
    ...comingSoon("site_marketplace", "Marketplace", "Multi-lojistas com split de pagamento e comissões.",
      ["Cadastro de sellers", "Split de pagamento", "Comissões por categoria", "Painel do lojista", "Curadoria de produtos"]),
  } as any,
  {
    key: "site_eventos", label: "Eventos / Ingressos", icon: Ticket, implemented: false,
    ...comingSoon("site_eventos", "Eventos / Ingressos", "Venda de ingressos, check-in com QR e mapa de assentos.",
      ["Cadastro de eventos", "Venda de ingressos", "Check-in por QR", "Mapa de assentos", "Cortesias e cupons"]),
  } as any,
  {
    key: "site_assinaturas", label: "Assinaturas", icon: CreditCard, implemented: false,
    ...comingSoon("site_assinaturas", "Assinaturas", "Clubes, SaaS e recorrências com gestão de ciclo de vida.",
      ["Planos recorrentes", "Trials e cupons", "Retenção e churn", "Área do assinante", "Faturas automáticas"]),
  } as any,
];

export const getRegistryEntry = (key: string) =>
  SITE_SUBMODULE_REGISTRY.find((e) => e.key === key);
