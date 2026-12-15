import { useState, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useClient } from "@/contexts/ClientContext";
import { useClientTheme } from "@/contexts/ClientThemeContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { LANGUAGE_OPTIONS } from "@/i18n";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  User,
  Mail,
  Lock,
  Camera,
  Loader2,
  Shield,
  CheckCircle2,
  Menu,
  ChevronRight,
  Globe,
} from "lucide-react";

const ClientePerfil = () => {
  const { profile, refreshProfile, user } = useAuth();
  const { selectedCompany } = useClient();
  const { isDark } = useClientTheme();
  const { t, language, setLanguage } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [isLoading, setIsLoading] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const getInitials = (name: string | null | undefined) => {
    if (!name) return "U";
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  };

  const handleSave = async () => {
    if (!profile?.id) return;
    setIsLoading(true);
    const { error } = await supabase.from("profiles").update({ full_name: fullName }).eq("id", profile.id);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(t.profileUpdated);
      await refreshProfile();
      setIsEditing(false);
    }
    setIsLoading(false);
  };

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    if (!file.type.startsWith("image/")) { toast.error(t.selectValidImage); return; }
    if (file.size > 2 * 1024 * 1024) { toast.error(t.imageMaxSize); return; }
    setIsUploadingAvatar(true);
    try {
      const fileExt = file.name.split(".").pop();
      const filePath = `${user.id}/${user.id}-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from("avatars").upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(filePath);
      const { error: updateError } = await supabase.from("profiles").update({ avatar_url: urlData.publicUrl }).eq("id", user.id);
      if (updateError) throw updateError;
      await refreshProfile();
      toast.success(t.photoUpdated);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) { toast.error(t.passwordMismatch); return; }
    if (newPassword.length < 6) { toast.error(t.passwordTooShort); return; }
    setIsLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(t.passwordChanged);
      setShowPasswordForm(false);
      setNewPassword("");
      setConfirmPassword("");
    }
    setIsLoading(false);
  };

  const handleLanguageChange = async (lang: "pt" | "en" | "zh") => {
    await setLanguage(lang);
    toast.success(t.languageUpdated);
  };

  return (
    <div className="pb-4 max-w-4xl mx-auto -mt-2">
      {/* ── HERO HEADER ── */}
      <div className="bg-[#1e3a5f] -mx-4 -mt-4 px-5 pt-6 pb-8 rounded-b-[2rem] relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/5" />
        <div className="absolute -bottom-14 -left-14 w-52 h-52 rounded-full bg-white/5" />

        <div className="flex items-center justify-between mb-6 relative z-10">
          <div>
            <p className="text-white/70 text-sm">{t.myProfile}</p>
            <p className="text-white/50 text-xs mt-0.5">
              {selectedCompany?.nome_fantasia || selectedCompany?.razao_social}
            </p>
          </div>
          <button
            onClick={() => window.dispatchEvent(new Event("open-client-mobile-menu"))}
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
            aria-label="Menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center relative z-10">
          <div className="relative mb-3">
            <Avatar className="h-24 w-24 cursor-pointer ring-4 ring-white/20 transition-all" onClick={handleAvatarClick}>
              <AvatarImage src={profile?.avatar_url || undefined} alt={profile?.full_name || "Avatar"} />
              <AvatarFallback className="bg-white/20 text-white text-2xl font-bold">
                {getInitials(profile?.full_name)}
              </AvatarFallback>
            </Avatar>
            <button onClick={handleAvatarClick} disabled={isUploadingAvatar} className="absolute bottom-0 right-0 p-2 rounded-full bg-white/20 text-white hover:bg-white/30 transition disabled:opacity-50">
              {isUploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
          </div>
          <p className="text-white font-bold text-lg">{profile?.full_name || "Usuário"}</p>
          <p className="text-white/50 text-xs">{profile?.email}</p>
          <div className="flex items-center gap-1.5 mt-2 bg-emerald-400/20 px-3 py-1 rounded-full">
            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            <span className="text-emerald-300 text-[11px] font-medium">{t.accountVerified}</span>
          </div>
        </div>
      </div>

      {/* ── CONTENT ── */}
      <div className="px-1 pt-5 space-y-3">
        {/* Personal Info */}
        <div className="p-4">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-full bg-[#1e3a5f]/10 flex items-center justify-center">
              <User className="h-4 w-4 text-[#1e3a5f]" />
            </div>
            <span className={cn("text-sm font-bold", isDark ? "text-white" : "text-slate-900")}>{t.personalInfo}</span>
          </div>
          <div className="space-y-3">
            <div className={cn("rounded-xl p-3", isDark ? "bg-white/5" : "bg-slate-50")}>
              <Label className={cn("text-[10px] uppercase tracking-widest", isDark ? "text-slate-500" : "text-slate-400")}>{t.fullName}</Label>
              {isEditing ? (
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t.fullName} className={cn("mt-1 h-9", isDark && "bg-[#0d1520] border-white/10")} />
              ) : (
                <p className={cn("text-sm font-medium mt-0.5", isDark ? "text-white" : "text-slate-900")}>{profile?.full_name || "-"}</p>
              )}
            </div>
            <div className={cn("rounded-xl p-3", isDark ? "bg-white/5" : "bg-slate-50")}>
              <Label className={cn("text-[10px] uppercase tracking-widest flex items-center gap-1", isDark ? "text-slate-500" : "text-slate-400")}>
                <Mail className="h-3 w-3" /> {t.email}
              </Label>
              <p className={cn("text-sm font-medium mt-0.5", isDark ? "text-white" : "text-slate-900")}>{profile?.email}</p>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            {isEditing ? (
              <>
                <Button size="sm" onClick={handleSave} disabled={isLoading} className="bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white rounded-full px-4">
                  {isLoading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                  {t.save}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setIsEditing(false)} className="rounded-full px-4">{t.cancel}</Button>
              </>
            ) : (
              <Button size="sm" onClick={() => setIsEditing(true)} className="rounded-full px-5 bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white font-medium shadow-md shadow-[#1e3a5f]/20">
                {t.editInfo}
              </Button>
            )}
          </div>
        </div>

        {/* Language Section */}
        <div className="p-4">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-full bg-purple-500/10 flex items-center justify-center">
              <Globe className="h-4 w-4 text-purple-500" />
            </div>
            <span className={cn("text-sm font-bold", isDark ? "text-white" : "text-slate-900")}>{t.language}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleLanguageChange(opt.value)}
                className={cn(
                  "flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all",
                  language === opt.value
                    ? isDark
                      ? "border-[#5b9bd5] bg-[#1e3a5f]/30"
                      : "border-[#1e3a5f] bg-[#1e3a5f]/5"
                    : isDark
                      ? "border-white/10 hover:border-white/20 hover:bg-white/5"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                )}
              >
                <span className="text-2xl">{opt.flag}</span>
                <span className={cn(
                  "text-xs font-medium",
                  language === opt.value
                    ? isDark ? "text-[#5b9bd5]" : "text-[#1e3a5f]"
                    : isDark ? "text-slate-400" : "text-slate-600"
                )}>
                  {opt.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Security Section */}
        <div className="p-4">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
              <Shield className="h-4 w-4 text-blue-500" />
            </div>
            <span className={cn("text-sm font-bold", isDark ? "text-white" : "text-slate-900")}>{t.security}</span>
          </div>
          {showPasswordForm ? (
            <div className={cn("rounded-xl p-4 space-y-3", isDark ? "bg-white/5" : "bg-slate-50")}>
              <div>
                <Label className={cn("text-xs", isDark ? "text-slate-400" : "text-slate-500")}>{t.newPassword}</Label>
                <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t.newPassword} className={cn("mt-1 h-9", isDark && "bg-[#0d1520] border-white/10")} />
              </div>
              <div>
                <Label className={cn("text-xs", isDark ? "text-slate-400" : "text-slate-500")}>{t.confirmPassword}</Label>
                <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t.confirmPassword} className={cn("mt-1 h-9", isDark && "bg-[#0d1520] border-white/10")} />
              </div>
              <div className="flex gap-2 pt-1">
                <Button size="sm" onClick={handleChangePassword} disabled={isLoading} className="bg-[#1e3a5f] hover:bg-[#2a4f7f] text-white rounded-full px-4 gap-1.5">
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
                  {t.changePassword}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setShowPasswordForm(false)} className="rounded-full px-4">{t.cancel}</Button>
              </div>
            </div>
          ) : (
            <div
              className={cn("flex items-center justify-between rounded-xl p-3 cursor-pointer transition-colors", isDark ? "bg-white/5 hover:bg-white/10" : "bg-slate-50 hover:bg-slate-100")}
              onClick={() => setShowPasswordForm(true)}
            >
              <div className="flex items-center gap-3">
                <Lock className={cn("h-4 w-4", isDark ? "text-slate-400" : "text-slate-500")} />
                <div>
                  <p className={cn("text-sm font-medium", isDark ? "text-white" : "text-slate-900")}>{t.password}</p>
                  <p className={cn("text-xs", isDark ? "text-slate-500" : "text-slate-400")}>••••••••</p>
                </div>
              </div>
              <ChevronRight className={cn("h-4 w-4", isDark ? "text-slate-600" : "text-slate-300")} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ClientePerfil;
