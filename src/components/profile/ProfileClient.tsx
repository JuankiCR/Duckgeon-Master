"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Save, Upload, User } from "lucide-react";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionHeader } from "@/components/auth/SessionHeader";
import { PasswordInput } from "@/components/ui/PasswordInput";

export function ProfileClient() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const changePassword = useAuthStore((s) => s.changePassword);

  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setAvatarUrl(user.avatarUrl ?? "");
    }
  }, [user]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setProfileMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await authFetch("/api/media/avatar", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "No se pudo subir la imagen.");
      setAvatarUrl(data.url);
      setProfileMsg({ ok: true, text: "Imagen subida. Pulsa Guardar perfil para confirmar." });
    } catch (err) {
      setProfileMsg({ ok: false, text: err instanceof Error ? err.message : "Error subiendo imagen." });
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    const res = await updateProfile({ name: name.trim(), avatarUrl: avatarUrl || null });
    setProfileMsg(
      res.ok
        ? { ok: true, text: "Perfil actualizado correctamente." }
        : { ok: false, text: res.error }
    );
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPassword !== confirmPassword) {
      setPwdMsg({ ok: false, text: "Las contraseñas nuevas no coinciden." });
      return;
    }
    const res = await changePassword(currentPassword, newPassword);
    if (res.ok) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwdMsg({ ok: true, text: "Contraseña actualizada." });
    } else {
      setPwdMsg({ ok: false, text: res.error });
    }
  };

  if (!initialized) {
    return <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">Verificando sesión...</main>;
  }
  if (!user) {
    return <main className="flex min-h-screen items-center justify-center px-6 py-12"><AuthForm /></main>;
  }

  return (
    <div className="min-h-screen bg-[#0c1017]">
      <SessionHeader />
      <main className="dm-page-enter mx-auto max-w-4xl space-y-6 px-6 py-8">
        <div>
          <Link href="/" className="mb-1.5 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300">
            <ArrowLeft className="h-3.5 w-3.5" /> Volver a mis campañas
          </Link>
          <h1 className="text-2xl font-bold text-white">Mi Perfil</h1>
          <p className="text-sm text-slate-400">{user.email}</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={handleSaveProfile} className="space-y-4 rounded-2xl border border-slate-800 bg-[#131a24] p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <User className="h-4 w-4 text-amber-400" /> Nombre y Avatar
            </h2>

            <div className="flex items-center gap-4">
              {avatarUrl ? (
                <img src={avatarUrl} alt={name} className="h-16 w-16 rounded-full object-cover ring-1 ring-white/10" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
                  <User className="h-7 w-7" />
                </div>
              )}
              <label className="dm-btn-press inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Subiendo..." : "Subir foto (PNG/JPG/WebP)"}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleAvatarUpload(e)} />
              </label>
            </div>

            <label className="block space-y-1 text-xs text-slate-300">
              <span>Nombre visible</span>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
              />
            </label>

            {profileMsg && (
              <p className={`rounded-lg border px-3 py-2 text-xs ${profileMsg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "dm-error-shake border-rose-500/40 bg-rose-500/10 text-rose-200"}`}>
                {profileMsg.text}
              </p>
            )}

            <button type="submit" disabled={uploading} className="dm-btn-press inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60">
              <Save className="h-4 w-4" /> Guardar perfil
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="space-y-4 rounded-2xl border border-slate-800 bg-[#131a24] p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <KeyRound className="h-4 w-4 text-sky-400" /> Cambiar contraseña
            </h2>

            <div className="space-y-1 text-xs text-slate-300">
              <label htmlFor="cur-pwd">Contraseña actual</label>
              <PasswordInput id="cur-pwd" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <div className="space-y-1 text-xs text-slate-300">
              <label htmlFor="new-pwd">Nueva contraseña (mín. 8 caracteres)</label>
              <PasswordInput id="new-pwd" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div className="space-y-1 text-xs text-slate-300">
              <label htmlFor="cnf-pwd">Confirmar nueva contraseña</label>
              <PasswordInput id="cnf-pwd" required minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </div>

            {pwdMsg && (
              <p className={`rounded-lg border px-3 py-2 text-xs ${pwdMsg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "dm-error-shake border-rose-500/40 bg-rose-500/10 text-rose-200"}`}>
                {pwdMsg.text}
              </p>
            )}

            <button type="submit" className="dm-btn-press inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-500/25">
              Actualizar contraseña
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
