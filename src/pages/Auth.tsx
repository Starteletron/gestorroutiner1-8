import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Mail, Lock, ArrowLeft, ShieldCheck, MailCheck } from "lucide-react";
import startcLogo from "@/assets/startc-logo.png";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ensureDeviceToken, getDeviceToken } from "@/lib/trusted-device";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { getAuthenticatedHomePath, isSavedPathAllowedForUser } from "@/lib/auth-routing";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

const loginSchema = z.object({
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z.string().min(1, "Senha é obrigatória"),
});

const Auth = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [step, setStep] = useState<"credentials" | "code" | "done">("credentials");
  const [otpCode, setOtpCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  // Marcado por padrão quando esta máquina já foi autorizada antes.
  const [rememberDevice, setRememberDevice] = useState(() => !!getDeviceToken());

  const { user, profile, roles, loading, isAdmin, isSuperAdmin, isInternalUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const { data: officeLogo } = useQuery({
    queryKey: ["office-logo"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("office_settings")
        .select("value")
        .eq("key", "office_logo_url")
        .maybeSingle();
      if (error) return null;
      return data?.value || null;
    },
  });

  useEffect(() => {
    if (!loading && user) {
      console.log("Auth redirecting - User:", user.email, "Profile type:", profile?.user_type, "Roles:", roles);
      
      const routeState = {
        email: user.email,
        profile,
        roles,
        isAdmin,
        isSuperAdmin,
        isInternalUser,
      };

      // Check if we have a saved path to redirect back to
      const savedPath = sessionStorage.getItem("redirectPath");
      if (isSavedPathAllowedForUser(savedPath, routeState)) {
        console.log("Redirecting to saved path:", savedPath);
        sessionStorage.removeItem("redirectPath");
        navigate(savedPath!, { replace: true });
        return;
      }
      if (savedPath) {
        sessionStorage.removeItem("redirectPath");
      }

      const homePath = getAuthenticatedHomePath(routeState);
      if (homePath) {
        console.log("Redirecting to authenticated home:", homePath);
        navigate(homePath, { replace: true });
        return;
      }

      // Se chegamos aqui, ou o perfil não carregou ou é um usuário novo sem tipo definido
      // Vamos aguardar um pouco mais se o profile ainda estiver nulo, pois pode ser delay de estado
      if (!profile && !isAdmin && !isSuperAdmin && !isInternalUser) {
        console.log("Waiting for profile data before final redirect fallback...");
        const timeout = setTimeout(() => {
          // Re-checa após 3s (aumentado de 1.5s para evitar redirecionamentos errados por delay de rede)
          if (!isAdmin && !isSuperAdmin && !isInternalUser && !profile) {
            console.warn("No profile found after wait. Fallback to client area.");
            console.warn("No profile found after wait. Staying on auth to avoid wrong client redirect.");
            setIsLoading(false);
          }
        }, 3000);
        return () => clearTimeout(timeout);
      }
      
      // Se tem perfil mas não caiu nas condições acima (casos não previstos)
      if (profile) {
        console.warn("Profile found but no specific redirect rule matched. User type:", profile.user_type);
        // Fallback seguro baseado no user_type se existir
        if (profile.user_type === 'internal') {
          navigate("/app/dashboard", { replace: true });
        } else {
          navigate("/cliente", { replace: true });
        }
      }
    }
  }, [user, profile, roles, loading, isAdmin, isSuperAdmin, isInternalUser, navigate, step]);

  // Contagem regressiva para reenvio do código
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const inFlight = useRef<Record<string, boolean>>({});

  const invokeFn = async (name: string, payload: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke(name, { body: payload });
    if (error) {
      let message = "Não foi possível concluir a operação.";
      let retryAfter: number | undefined;
      try {
        const ctx = (error as { context?: Response }).context;
        if (ctx) {
          const parsed = JSON.parse(await ctx.text());
          if (parsed?.error) message = parsed.error;
          if (typeof parsed?.retryAfter === "number") retryAfter = parsed.retryAfter;
        }
      } catch {
        /* mantém mensagem padrão */
      }
      const err = new Error(message) as Error & { retryAfter?: number };
      err.retryAfter = retryAfter;
      throw err;
    }
    return data as Record<string, unknown>;
  };

  const sendCode = async (email: string, password: string) => {
    const deviceToken = rememberDevice ? getDeviceToken() : null;
    const result = await invokeFn("login-2fa-request", { email, password, ...(deviceToken ? { deviceToken } : {}) });
    if (result.requiresTwoFactor !== false) setResendIn(60);
    return result;
  };

  const establishSession = async (tokenHash: string) => {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
    if (error) throw new Error("Não foi possível concluir o acesso.");
  };


  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    const validation = loginSchema.safeParse({ email: loginEmail, password: loginPassword });
    if (!validation.success) {
      toast({
        title: "Erro de validação",
        description: validation.error.errors[0].message,
        variant: "destructive",
      });
      return;
    }

    if (inFlight.current.request) return;
    inFlight.current.request = true;
    setIsLoading(true);
    try {
      const result = await sendCode(validation.data.email, validation.data.password);
      if (result.requiresTwoFactor === false) {
        const tokenHash = result.tokenHash as string | undefined;
        if (!tokenHash) throw new Error("Não foi possível concluir o acesso.");
        await establishSession(tokenHash);
        setStep("done");
        return;
      }
      setStep("code");
      setOtpCode("");
      toast({
        title: "Código enviado",
        description: `Enviamos um código de 6 dígitos para ${validation.data.email}.`,
      });
    } catch (err) {
      // Falha esperada de credenciais/rate-limit: apenas informa o usuário
      console.warn("Login:", err instanceof Error ? err.message : err);
      const retryAfter = (err as { retryAfter?: number })?.retryAfter;
      if (typeof retryAfter === "number") {
        // Um código já foi enviado há pouco: segue para a tela de código
        setStep("code");
        setOtpCode("");
        setResendIn(retryAfter);
        toast({
          title: "Código já enviado",
          description: `Verifique seu e-mail. Você poderá reenviar em ${retryAfter}s.`,
        });
      } else {
        toast({
          title: "Não foi possível entrar",
          description: err instanceof Error ? err.message : "Tente novamente em instantes.",
          variant: "destructive",
        });
      }
    } finally {
      inFlight.current.request = false;
      setIsLoading(false);
    }
  };


  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpCode.replace(/\D/g, "");
    if (code.length < 6) {
      toast({
        title: "Código inválido",
        description: "Informe os 6 dígitos enviados para o seu e-mail.",
        variant: "destructive",
      });
      return;
    }

    if (inFlight.current.verify) return;
    inFlight.current.verify = true;
    setIsLoading(true);
    try {
      const deviceToken = rememberDevice ? ensureDeviceToken() : null;
      const result = await invokeFn("login-2fa-verify", {
        email: loginEmail.trim(),
        code,
        ...(deviceToken ? { rememberDevice: true, deviceToken } : {}),
      });
      const tokenHash = result?.tokenHash as string | undefined;
      if (!tokenHash) throw new Error("Não foi possível concluir o acesso.");

      await establishSession(tokenHash);

      setStep("done");
    } catch (err) {
      console.error("OTP verify error:", err);
      toast({
        title: "Código não validado",
        description: err instanceof Error ? err.message : "Não foi possível validar o código.",
        variant: "destructive",
      });
    } finally {
      inFlight.current.verify = false;
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendIn > 0 || inFlight.current.request) return;
    inFlight.current.request = true;
    setIsLoading(true);
    try {
      await sendCode(loginEmail.trim(), loginPassword);
      setOtpCode("");
      toast({ title: "Novo código enviado", description: "Confira seu e-mail." });
    } catch (err) {
      const retryAfter = (err as { retryAfter?: number })?.retryAfter;
      if (typeof retryAfter === "number") setResendIn(retryAfter);
      toast({
        title: "Não foi possível reenviar",
        description: err instanceof Error ? err.message : "Tente novamente em instantes.",
        variant: "destructive",
      });

    } finally {
      inFlight.current.request = false;
      setIsLoading(false);
    }

  };

  const handleBackToCredentials = () => {
    setStep("credentials");
    setOtpCode("");
    setLoginPassword("");
  };


  return (
    <div className="min-h-screen flex bg-[#0a1628] relative overflow-hidden">
      {/* Ambient background effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div
          className="absolute -top-32 -right-32 w-[500px] h-[500px] rounded-full"
          style={{ background: "radial-gradient(circle, hsla(207, 70%, 35%, 0.2) 0%, transparent 70%)" }}
        />
        <div
          className="absolute -bottom-32 -left-32 w-[400px] h-[400px] rounded-full"
          style={{ background: "radial-gradient(circle, hsla(207, 70%, 30%, 0.15) 0%, transparent 70%)" }}
        />
      </div>

      {/* Left side - Branding (hidden on mobile) */}
      <div className="hidden lg:flex flex-1 flex-col items-center justify-center relative z-10 px-12">
        <img
          src={startcLogo}
          alt="Gestor Routiner"
          className="w-36 h-36 object-contain drop-shadow-[0_0_40px_hsla(207,70%,50%,0.3)] mb-6"
        />
        <h1 className="text-3xl font-bold text-white tracking-tight">
          Gestor <span className="text-sky-400">Routiner</span>
        </h1>
        <p className="text-white/40 text-sm mt-2 tracking-widest uppercase">
          Gestão Contábil Inteligente
        </p>
        <div className="mt-10 max-w-xs text-center">
          <p className="text-white/30 text-sm leading-relaxed">
            Simplifique a gestão do seu escritório contábil com inteligência e eficiência.
          </p>
        </div>
      </div>

      {/* Right side - Login form */}
      <div className="flex-1 flex items-center justify-center relative z-10 px-6 py-12">
        <div className="w-full max-w-sm relative">
          {/* Faded background logo - large */}
          <img
            src={startcLogo}
            alt=""
            aria-hidden
            className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] max-w-none object-contain opacity-[0.05] blur-[2px] -z-10"
          />

          {/* Mobile brand */}
          <div className="flex flex-col items-center mb-8 lg:hidden">
            <img
              src={startcLogo}
              alt="Gestor Routiner"
              className="w-24 h-24 object-contain mb-3 drop-shadow-[0_0_30px_hsla(207,70%,50%,0.35)]"
            />
            <h1 className="text-xl font-bold text-white tracking-tight">
              Gestor <span className="text-sky-400">Routiner</span>
            </h1>
          </div>


          <div className="p-1">
            {step === "credentials" ? (
              <>
                <div className="mb-6">
                  <h2 className="text-2xl font-semibold text-white">Bem-vindo de volta</h2>
                  <p className="text-white/40 text-sm mt-1">Entre com suas credenciais</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-white/60 text-xs font-medium">E-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <Input
                        id="email"
                        type="email"
                        placeholder="seu@email.com"
                        className="pl-10 h-11 bg-transparent border-0 border-b border-white/15 rounded-none text-white placeholder:text-white/20 focus-visible:ring-0 focus:border-sky-400/70"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <Label htmlFor="password" className="text-white/60 text-xs font-medium">Senha</Label>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/30" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="pl-10 pr-10 h-11 bg-transparent border-0 border-b border-white/15 rounded-none text-white placeholder:text-white/20 focus-visible:ring-0 focus:border-sky-400/70"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/60 transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 pt-1">
                    <Checkbox
                      id="remember-device-login"
                      checked={rememberDevice}
                      onCheckedChange={(v) => setRememberDevice(v === true)}
                      className="mt-0.5 border-white/40 data-[state=checked]:bg-sky-500 data-[state=checked]:border-sky-500 data-[state=checked]:text-white"
                    />
                    <Label htmlFor="remember-device-login" className="text-white/70 text-xs leading-relaxed font-normal cursor-pointer">
                      Manter conectado nesta máquina por 1 ano
                      <span className="block text-white/40">Depois de confirmar o código uma vez, não pedimos de novo neste navegador.</span>
                    </Label>
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-11 bg-sky-500 hover:bg-sky-400 text-white font-medium rounded-xl shadow-lg shadow-sky-500/20 transition-all hover:shadow-sky-400/30 mt-4"
                    disabled={isLoading}
                  >
                    {isLoading ? "Verificando..." : "Entrar"}
                  </Button>
                </form>
              </>
            ) : (
              <>
                <div className="mb-6 text-center">
                  <div className="relative inline-flex items-center justify-center mb-4">
                    <span className="relative inline-flex items-center justify-center h-16 w-16 rounded-full bg-sky-500/10 border border-sky-500/30">
                      <MailCheck className="h-7 w-7 text-sky-400" />
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-2 text-sky-400 text-xs font-medium mb-2">
                    <ShieldCheck className="h-4 w-4" />
                    Verificação em duas etapas
                  </div>
                  <h2 className="text-2xl font-semibold text-white">Digite o código enviado</h2>
                  <p className="text-white/50 text-sm mt-2 leading-relaxed">
                    Enviamos um código de 6 dígitos para{" "}
                    <span className="text-white font-medium">{loginEmail}</span>.
                    <br />
                    O código é válido por 10 minutos.
                  </p>
                </div>

                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp" className="text-white/60 text-xs font-medium">
                      Código de verificação
                    </Label>
                    <Input
                      id="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      className="h-12 text-center tracking-[0.6em] text-lg bg-transparent border-0 border-b border-white/15 rounded-none text-white placeholder:text-white/20 focus-visible:ring-0 focus:border-sky-400/70"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      autoFocus
                    />
                  </div>

                  <div className="flex items-start gap-2.5 pt-1">
                    <Checkbox
                      id="remember-device-code"
                      checked={rememberDevice}
                      onCheckedChange={(v) => setRememberDevice(v === true)}
                      className="mt-0.5 border-white/40 data-[state=checked]:bg-sky-500 data-[state=checked]:border-sky-500 data-[state=checked]:text-white"
                    />
                    <Label htmlFor="remember-device-code" className="text-white/70 text-xs leading-relaxed font-normal cursor-pointer">
                      Manter conectado nesta máquina por 1 ano
                      <span className="block text-white/40">Esta máquina fica autorizada e não pede mais o código.</span>
                    </Label>
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-11 bg-sky-500 hover:bg-sky-400 text-white font-medium rounded-xl shadow-lg shadow-sky-500/20 transition-all hover:shadow-sky-400/30"
                    disabled={isLoading || otpCode.length < 6}
                  >
                    {isLoading ? "Validando..." : "Confirmar e entrar"}
                  </Button>
                </form>

                <p className="text-[11px] text-white/30 mt-3 text-center">
                  Não recebeu? Verifique a caixa de spam ou promoções.
                </p>

                <div className="flex items-center justify-between pt-4">
                  <button
                    type="button"
                    onClick={handleBackToCredentials}
                    className="text-xs text-white/40 hover:text-white/70 transition-colors"
                  >
                    Usar outra conta
                  </button>

                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resendIn > 0 || isLoading}
                    className="text-xs text-sky-400 hover:text-sky-300 disabled:text-white/20 transition-colors"
                  >
                    {resendIn > 0 ? `Reenviar em ${resendIn}s` : "Reenviar e-mail"}
                  </button>
                </div>
              </>
            )}

          </div>


          {/* Back link */}
          <div className="text-center mt-6">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs text-white/30 hover:text-white/50 transition-colors"
            >
              <ArrowLeft className="h-3 w-3" />
              Voltar ao site
            </Link>
          </div>

          <p className="text-center text-[11px] text-white/15 mt-4">
            © {new Date().getFullYear()} Gestor Routiner
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
