import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, Phone, Instagram } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SITE_CONFIG } from "@/lib/constants";
import startcLogo from "@/assets/startc-logo.png";

const Navbar = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isActive = (path: string) => location.pathname === path;
  const isHome = location.pathname === "/";

  const navLinks = [
    { name: "Início", path: "/" },
    { name: "Produtos", path: "/produtos" },
    { name: "Download", path: "/download" },
    { name: "Sobre Nós", path: "/sobre-nos" },
    { name: "Contato", path: "/contato" },
  ];

  return (
    <header
      className={cn(
        "fixed top-0 z-50 w-full transition-all duration-300",
        isHome
          ? "bg-white/85 backdrop-blur-md border-b border-slate-200/70"
          : scrolled
            ? "glass-strong border-b border-primary/10 shadow-lg shadow-background/50"
            : "bg-transparent"
      )}
    >
      <div className="container flex h-20 items-center justify-between px-4 lg:px-8">
        {/* Logo */}
        <Link to="/" className="flex items-center -gap-2 group">
          <img
            src={startcLogo}
            alt="Gestor Routiner"
            className="h-24 w-24 object-contain transition-all duration-300 group-hover:scale-110 -mr-5"
          />
          <span className={cn("text-xl font-bold tracking-tight", isHome ? "font-display text-slate-900" : "text-white")}>
            Gestor <span className="text-primary">Routiner</span>
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={cn(
                "px-4 py-2 text-sm font-medium rounded-lg transition-all duration-300",
                isActive(link.path)
                  ? "text-primary bg-primary/10 neon-glow"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              {link.name}
            </Link>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden lg:flex items-center gap-4">
          <a 
            href={SITE_CONFIG.instagram} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="p-2 rounded-lg hover:bg-muted/50 transition-colors group"
          >
            <Instagram className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
          </a>
          <Link to="/auth">
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
              Área do Cliente
            </Button>
          </Link>
          <Link to="/auth?mode=internal">
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">
              Portal Interno
            </Button>
          </Link>
          <a href={`https://wa.me/${SITE_CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer">
            <Button size="sm" className="gap-2 btn-primary">
              <Phone className="h-4 w-4" />
              <span className="relative z-10">Contato</span>
            </Button>
          </a>
        </div>

        {/* Mobile Menu Button */}
        <button
          className="lg:hidden p-2 rounded-lg hover:bg-muted/50 transition-colors"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden glass-strong border-t border-primary/10 animate-slide-down">
          <nav className="container flex flex-col py-6 px-4 gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "px-4 py-3 text-sm font-medium rounded-xl transition-all",
                  isActive(link.path)
                    ? "text-primary bg-primary/10 border border-primary/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                {link.name}
              </Link>
            ))}
            <div className="mt-4 pt-4 border-t border-primary/10 flex flex-col gap-3">
              <Link to="/auth" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="ghost" className="w-full text-muted-foreground hover:text-foreground">
                  Área do Cliente
                </Button>
              </Link>
              <Link to="/auth?mode=internal" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="ghost" className="w-full text-muted-foreground hover:text-foreground">
                  Portal Interno
                </Button>
              </Link>
              <a href={`https://wa.me/${SITE_CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer">
                <Button className="w-full gap-2 btn-primary">
                  <Phone className="h-4 w-4" />
                  <span className="relative z-10">Fale Conosco</span>
                </Button>
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
