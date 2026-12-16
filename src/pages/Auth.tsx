import { PageMeta } from "@/components/seo/PageMeta";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { toast } from "sonner";
import { LogIn, Loader2 } from "lucide-react";
import { useLanguage } from "@/hooks/useLanguage";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { TurnstileWidget } from "@/components/auth/TurnstileWidget";
import { supabase } from "@/integrations/supabase/client";
import { isCaptchaRequired } from "@/lib/captcha";
import { DemoAccess } from "@/components/demo/DemoAccess";
import { WelcomeBranding, ClientLogo } from "@/components/auth/WelcomeBranding";
import { IntellectualPropertyDialog } from "@/components/IntellectualPropertyDialog";

const CAPTCHA_ON = isCaptchaRequired();

const Auth = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextParam = params.get("next");
  const redirectTo =
    nextParam && /^\/(?![\/\\])[^\\\s]*$/.test(nextParam)
      ? nextParam
      : "/";
  const { signIn } = useAuth();
  const { t, language } = useLanguage();
  const [isLoading, setIsLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  // Le splash ne s'affiche qu'une fois par onglet : jamais de retour après la vérification anti-robot.
  const [showSplash, setShowSplash] = useState(() => { try { return sessionStorage.getItem("lumatek.splashSeen") !== "1"; } catch { return true; } });
  const [splashLeaving, setSplashLeaving] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const fieldsFilled = /^\S+@\S+\.\S+$/.test(loginEmail.trim()) && loginPassword.length > 0;
  useEffect(() => { if (!fieldsFilled) setCaptchaToken(null); }, [fieldsFilled]);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [captchaLoadError, setCaptchaLoadError] = useState(false);
  // Anti brute force : délai progressif puis verrouillage temporaire après 5 échecs consécutifs.
  const [failures, setFailures] = useState(() => Number(localStorage.getItem("auth_failures") || 0));
  const [lockUntil, setLockUntil] = useState(() => Number(localStorage.getItem("auth_lock_until") || 0));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (lockUntil <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [lockUntil]);
  const lockRemaining = Math.max(0, Math.ceil((lockUntil - now) / 1000));
  const recordFailure = () => {
    const n = failures + 1;
    setFailures(n); localStorage.setItem("auth_failures", String(n));
    // 5 échecs : 30 s, puis double à chaque nouvel échec (max 15 min) ; avant : 1 s × n.
    const delay = n >= 5 ? Math.min(30_000 * 2 ** (n - 5), 900_000) : n * 1000;
    const until = Date.now() + delay;
    setLockUntil(until); setNow(Date.now()); localStorage.setItem("auth_lock_until", String(until));
  };

  const enter = () => {
    if (splashLeaving) return;
    setSplashLeaving(true);
    try { sessionStorage.setItem("lumatek.splashSeen", "1"); } catch { /* ignore */ }
    setTimeout(() => setShowSplash(false), 700);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockUntil > Date.now()) {
      toast.error(t("Trop de tentatives"), { description: `${t("Réessayez dans")} ${Math.ceil((lockUntil - Date.now()) / 1000)} s` });
      return;
    }
    if (CAPTCHA_ON && !captchaToken) {
      toast.error(t("Veuillez confirmer que vous n'êtes pas un robot"));
      return;
    }
    setIsLoading(true);

    const { data: check, error: checkError } = CAPTCHA_ON
      ? await supabase.functions.invoke("verify-turnstile", { body: { token: captchaToken } })
      : { data: { success: true }, error: null };
    // Un jeton Turnstile n'est utilisable qu'une seule fois : on le régénère.
    if (CAPTCHA_ON) setCaptchaReset((n) => n + 1);
    if (check?.error === "rate_limited" || (checkError as { context?: Response })?.context?.status === 429) {
      toast.error(t("Trop de tentatives"), { description: t("Réessayez dans une minute.") });
      setIsLoading(false);
      return;
    }
    if (checkError || !check?.success) {
      toast.error(t("Vérification anti-robot échouée"), {
        description: t("Veuillez réessayer la vérification."),
      });
      setIsLoading(false);
      return;
    }

    const { error } = await signIn(loginEmail, loginPassword, captchaToken);
    
    if (error) {
      recordFailure();
       toast.error(t("Erreur de connexion"), {
        description: error.message,
      });
    } else {
      setFailures(0); setLockUntil(0);
      localStorage.removeItem("auth_failures"); localStorage.removeItem("auth_lock_until");
       toast.success(t("Connexion réussie"));
      navigate(redirectTo);
    }
    
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <PageMeta title="Connexion" path="/auth" description="Connectez-vous à votre espace de gestion des stations-service : ventes, stocks, livraisons et clôtures journalières." />
      {showSplash && (
        <Button
          variant="ghost"
          aria-label="Entrer"
          onClick={enter}
          className={`fixed inset-0 z-50 flex h-full w-full cursor-pointer flex-col items-center justify-center gap-8 whitespace-normal rounded-none bg-background px-6 py-10 text-center hover:bg-background hover:text-foreground motion-reduce:transition-none transition-opacity duration-700 ${splashLeaving ? "opacity-0" : "opacity-100 animate-fade-in motion-reduce:animate-none"}`}
        >
          <WelcomeBranding />
          <p className="max-w-xl text-lg font-bold italic text-muted-foreground sm:text-xl">Committed To a Data Driven Decision Making.</p>
        </Button>
      )}
      <div className={`w-full max-w-md space-y-6 transition-opacity duration-700 ${showSplash && !splashLeaving ? "opacity-0" : "opacity-100"}`}>
        <div className="flex items-center justify-end gap-2"><DemoAccess /><LanguageSwitcher /></div>
        {/* Logo */}
        <div className="flex flex-col items-center gap-4">
          <ClientLogo workspace={params.get("tenant")} />
          <div className="text-center">
            <h1 className="text-2xl font-display font-bold">
               {t("Gestion des stations-service")}
            </h1>
            <p className="text-sm text-muted-foreground">
               {t("Connectez-vous pour accéder à votre espace")}
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LogIn className="w-5 h-5" />
               {t("Connexion")}
            </CardTitle>
            <CardDescription>
               {t("Connectez-vous avec vos identifiants fournis par l'administrateur.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="votre@email.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                  className="bg-secondary border-border"
                />
              </div>
              <div className="space-y-2">
                 <Label htmlFor="login-password">{t("Mot de passe")}</Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                  className="bg-secondary border-border"
                />
              </div>
              {CAPTCHA_ON && (<div className="space-y-2">
                <Label>{t("Vérification anti-robot")}</Label>
                {!showSplash && !fieldsFilled && (
                  <p className="text-xs text-muted-foreground">
                    {t("Renseignez votre email et votre mot de passe pour lancer la vérification.")}
                  </p>
                )}
                {!showSplash && fieldsFilled && (
                  <TurnstileWidget
                    onToken={setCaptchaToken}
                    resetKey={captchaReset}
                    language={language}
                    onLoadError={() => setCaptchaLoadError(true)}
                  />
                )}
                {captchaLoadError && (
                  <p className="text-xs text-destructive">
                    {t("Impossible de charger la vérification. Vérifiez votre connexion puis rechargez la page.")}
                  </p>
                )}
              </div>)}
              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary/90"
                disabled={isLoading || lockRemaining > 0 || (CAPTCHA_ON && !captchaToken)}
              >
                {lockRemaining > 0 && !isLoading ? (
                  <>{t("Réessayez dans")} {lockRemaining} s</>
                ) : isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                     {t("Connexion...")}
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4 mr-2" />
                     {t("Se connecter")}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Footer */}
        <footer className="text-center text-xs text-muted-foreground">
          <p>Powered by LUMATEK TECHNOLOGY</p>
          <IntellectualPropertyDialog />
        </footer>
      </div>
    </div>
  );
};

export default Auth;
