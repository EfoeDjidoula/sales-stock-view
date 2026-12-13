import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useLanguage } from "@/hooks/useLanguage";
import { getThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { toast } from "sonner";

export const ProfileDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) => {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { t } = useLanguage();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setName(profile?.full_name ?? ""); setPwd(""); setPwd2(""); } }, [open, profile?.full_name]);

  const saveName = async () => {
    const v = name.trim();
    if (v.length < 2 || !user) return toast.error(t("Le nom doit contenir au moins 2 caractères."));
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ full_name: v }).eq("user_id", user.id);
    setBusy(false);
    if (error) return toast.error(t("Impossible d'enregistrer le nom.") + " " + error.message);
    qc.invalidateQueries({ queryKey: ["profile"] });
    toast.success(t("Nom mis à jour."));
  };

  const savePwd = async () => {
    if (pwd.length < 8) return toast.error(t("Le mot de passe doit contenir au moins 8 caractères."));
    if (pwd !== pwd2) return toast.error(t("Les deux mots de passe ne correspondent pas."));
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pwd });
    setBusy(false);
    if (error) return toast.error(t("Impossible de changer le mot de passe.") + " " + error.message);
    setPwd(""); setPwd2("");
    toast.success(t("Mot de passe modifié."));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Mon profil")}</DialogTitle>
          <DialogDescription>{user?.email}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="profile-name">{t("Nom complet")}</Label>
          <div className="flex gap-2">
            <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
            <Button onClick={saveName} disabled={busy}>{t("Enregistrer")}</Button>
          </div>
        </div>
        <div className="space-y-2 border-t pt-4">
          <Label htmlFor="profile-pwd">{t("Nouveau mot de passe")}</Label>
          <Input id="profile-pwd" type="password" autoComplete="new-password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
          <Label htmlFor="profile-pwd2">{t("Confirmer le mot de passe")}</Label>
          <Input id="profile-pwd2" type="password" autoComplete="new-password" value={pwd2} onChange={(e) => setPwd2(e.target.value)} />
          <Button onClick={savePwd} disabled={busy || !pwd} className="w-full">{t("Changer le mot de passe")}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const THEMES: { v: ThemeMode; l: string }[] = [
  { v: "dark", l: "Sombre" },
  { v: "light", l: "Clair" },
  { v: "auto", l: "Automatique (sombre 19h–7h)" },
];

export const SettingsDialog = ({ open, onOpenChange, onOpenCompany }: { open: boolean; onOpenChange: (o: boolean) => void; onOpenCompany?: () => void }) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<ThemeMode>(getThemeMode());
  useEffect(() => { if (open) setMode(getThemeMode()); }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Paramètres")}</DialogTitle>
          <DialogDescription>{t("Préférences d'affichage de votre compte.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>{t("Thème")}</Label>
          <div className="grid gap-2">
            {THEMES.map((o) => (
              <Button key={o.v} variant={mode === o.v ? "default" : "outline"} className="justify-start"
                onClick={() => { setThemeMode(o.v); setMode(o.v); }}>{t(o.l)}</Button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between border-t pt-4">
          <Label>{t("Langue")}</Label>
          <LanguageSwitcher />
        </div>
        {onOpenCompany && (
          <Button variant="secondary" className="w-full" onClick={() => { onOpenChange(false); onOpenCompany(); }}>
            {t("Paramètres client (société)")}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
};
