import { Check, Phone, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CERTIFICATES, SITE_CONFIG } from "@/lib/constants";

const CertificadosDigitais = () => {
  const handleWhatsApp = (message: string) => {
    const url = `https://wa.me/${SITE_CONFIG.whatsapp}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  return (
    <div className="py-20 lg:py-28 bg-background">
      <div className="container px-4">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <Badge variant="outline" className="mb-4 text-accent border-accent/30">
            Certificados Digitais
          </Badge>
          <h1 className="font-display text-3xl md:text-4xl lg:text-5xl font-bold text-foreground mb-4">
            Certificado Digital com a Gestor Routiner
          </h1>
          <p className="text-muted-foreground text-lg">
            Emita seu certificado digital com segurança e praticidade.
            Atendimento personalizado e suporte completo.
          </p>
        </div>

        {/* Certificates Grid */}
        <div className="grid md:grid-cols-2 gap-6 lg:gap-8 max-w-4xl mx-auto">
          {CERTIFICATES.map((cert) => (
            <div
              key={cert.slug}
              className="relative rounded-2xl p-6 lg:p-8 bg-card border border-border card-hover"
            >
              <div className="space-y-6">
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-xl bg-accent/10">
                    <Shield className="h-8 w-8 text-accent" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-bold text-foreground">{cert.name}</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      {cert.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="text-sm text-muted-foreground">R$</span>
                  <span className="font-display text-4xl font-bold text-foreground">{cert.price}</span>
                </div>

                <ul className="space-y-3">
                  {cert.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <Check className="h-5 w-5 shrink-0 mt-0.5 text-accent" />
                      <span className="text-sm text-muted-foreground">{feature}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  onClick={() => handleWhatsApp(cert.whatsappMessage)}
                  className="w-full gap-2 btn-gold"
                >
                  <Phone className="h-4 w-4" />
                  Quero meu certificado
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* Info Section */}
        <div className="mt-16 max-w-3xl mx-auto text-center">
          <h2 className="font-display text-2xl font-bold text-foreground mb-4">
            Por que emitir com a Gestor Routiner?
          </h2>
          <div className="grid sm:grid-cols-3 gap-6 mt-8">
            {[
              { title: "Atendimento Humanizado", desc: "Suporte do início ao fim" },
              { title: "Rapidez", desc: "Emissão ágil e sem burocracia" },
              { title: "Confiança", desc: "Autoridade certificadora reconhecida" },
            ].map((item) => (
              <div key={item.title} className="p-4 rounded-xl bg-muted/50">
                <h3 className="font-semibold text-foreground">{item.title}</h3>
                <p className="text-sm text-muted-foreground mt-1">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CertificadosDigitais;
