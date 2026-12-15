import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Phone, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SEGMENTS, SITE_CONFIG } from "@/lib/constants";

const SegmentoDetalhe = () => {
  const { slug } = useParams();
  const segment = SEGMENTS.find((s) => s.slug === slug);

  if (!segment) {
    return (
      <div className="py-20 container px-4 text-center">
        <h1 className="font-display text-2xl font-bold">Segmento não encontrado</h1>
        <Link to="/segmentos" className="text-accent hover:underline mt-4 inline-block">
          Voltar para segmentos
        </Link>
      </div>
    );
  }

  const handleWhatsApp = () => {
    const message = `Olá! Tenho interesse em contabilidade para ${segment.name}.`;
    window.open(`https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const commonPains = [
    "Dificuldade em manter a contabilidade em dia",
    "Falta de clareza nos relatórios financeiros",
    "Tributação incorreta gerando multas",
    "Falta de planejamento tributário",
  ];

  const solutions = [
    "Contabilidade especializada no seu segmento",
    "Relatórios claros e objetivos",
    "Planejamento tributário para economia de impostos",
    "Suporte dedicado via WhatsApp",
    "Portal do cliente com acesso 24h",
  ];

  return (
    <div className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Back Link */}
        <Link to="/segmentos" className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="h-4 w-4" />
          Voltar para segmentos
        </Link>

        {/* Header */}
        <div className="max-w-3xl mb-12">
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            Contabilidade para {segment.name}
          </h1>
          <p className="text-muted-foreground text-lg">
            {segment.longDescription}
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-12">
          {/* Dores */}
          <div className="bg-destructive/5 rounded-2xl p-8 border border-destructive/20">
            <h2 className="font-display text-xl font-bold text-foreground mb-6">
              Dores comuns do segmento
            </h2>
            <ul className="space-y-4">
              {commonPains.map((pain, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="text-destructive text-lg">✕</span>
                  <span className="text-muted-foreground">{pain}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Soluções */}
          <div className="bg-success/5 rounded-2xl p-8 border border-success/20">
            <h2 className="font-display text-xl font-bold text-foreground mb-6">
              Como a Aliar ajuda
            </h2>
            <ul className="space-y-4">
              {solutions.map((solution, i) => (
                <li key={i} className="flex items-start gap-3">
                  <Check className="h-5 w-5 text-success shrink-0 mt-0.5" />
                  <span className="text-muted-foreground">{solution}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* CTA */}
        <div className="mt-12 text-center">
          <Button onClick={handleWhatsApp} size="lg" className="gap-2 btn-gold">
            <Phone className="h-5 w-5" />
            Falar com um especialista
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SegmentoDetalhe;
