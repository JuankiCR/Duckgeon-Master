"use client";

import { useState, type FormEvent } from "react";
import { Check, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { PasswordInput } from "@/components/ui/PasswordInput";

interface AuthFormProps {
  title?: string;
  subtitle?: string;
  onAuthenticated?: () => void;
}

export function AuthForm({
  title = "Duckgeon Master 2",
  subtitle = "Inicia sesión o crea tu cuenta para crear campañas como DM o unirte como jugador.",
  onAuthenticated,
}: AuthFormProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const loading = useAuthStore((s) => s.loading);
  const error = useAuthStore((s) => s.error);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const clearError = useAuthStore((s) => s.clearError);

  const passwordValid = password.length >= 8;
  const passwordsMatch =
    confirmPassword.length === 0 || password === confirmPassword;
  const displayError = localError ?? error;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (mode === "register" && password !== confirmPassword) {
      setLocalError("Las contraseñas no coinciden.");
      return;
    }
    const res =
      mode === "login"
        ? await login(email, password)
        : await register(name, email, password);
    if (res.ok) {
      onAuthenticated?.();
    }
  };

  return (
    <div className="dm-page-enter mx-auto w-full max-w-md rounded-2xl border border-slate-800 bg-[#131a24] p-6 shadow-2xl">
      <div className="mb-5 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-amber-300 uppercase">
          <ShieldCheck className="h-3.5 w-3.5" /> Appwrite 2.0 Auth
        </span>
        <h1 className="mt-3 text-balance text-2xl font-bold text-white">
          {title}
        </h1>
        <p className="mt-1.5 text-pretty text-sm text-slate-400">{subtitle}</p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-slate-950 p-1">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setLocalError(null);
            clearError();
          }}
          className={`dm-btn-press flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold ${
            mode === "login"
              ? "bg-amber-500 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <LogIn className="h-3.5 w-3.5" /> Iniciar sesión
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setLocalError(null);
            clearError();
          }}
          className={`dm-btn-press flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold ${
            mode === "register"
              ? "bg-amber-500 text-slate-950"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" /> Crear cuenta
        </button>
      </div>

      <form key={mode} onSubmit={handleSubmit} className="dm-step-enter space-y-3.5">
        {mode === "register" && (
          <label className="block space-y-1 text-xs text-slate-300">
            <span>Nombre de usuario</span>
            <input
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Kevin (DM) o Ana"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition-[border-color] duration-150 focus:border-amber-500"
            />
          </label>
        )}

        <label className="block space-y-1 text-xs text-slate-300">
          <span>Correo electrónico</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="correo@ejemplo.com"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition-[border-color] duration-150 focus:border-amber-500"
          />
        </label>

        <div className="space-y-1 text-xs text-slate-300">
          <label htmlFor="auth-password" className="block">
            Contraseña
          </label>
          <PasswordInput
            id="auth-password"
            required
            minLength={mode === "register" ? 8 : 1}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === "register" ? "Mínimo 8 caracteres" : "Tu contraseña"}
          />
          {mode === "register" && (
            <span
              className={`inline-flex items-center gap-1 pt-0.5 text-[11px] transition-colors duration-150 ${
                passwordValid ? "text-emerald-300" : "text-slate-400"
              }`}
            >
              <Check className={`h-3 w-3 ${passwordValid ? "opacity-100" : "opacity-35"}`} />
              Mínimo 8 caracteres
            </span>
          )}
        </div>

        {mode === "register" && (
          <div className="space-y-1 text-xs text-slate-300">
            <label htmlFor="auth-password-confirm" className="block">
              Confirmar contraseña
            </label>
            <PasswordInput
              id="auth-password-confirm"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite tu contraseña"
            />
            {!passwordsMatch && (
              <p className="text-[11px] text-rose-300">Las contraseñas no coinciden.</p>
            )}
          </div>
        )}

        {displayError && (
          <p
            key={displayError}
            className="dm-error-shake rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {displayError}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="dm-btn-press w-full rounded-lg bg-amber-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
        >
          {loading
            ? "Conectando..."
            : mode === "login"
              ? "Entrar"
              : "Registrarme y entrar"}
        </button>
      </form>
    </div>
  );
}
