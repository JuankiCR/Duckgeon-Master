"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, KeyRound } from "lucide-react";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { AuthForm } from "@/components/auth/AuthForm";
import type { CampaignSummary } from "@/server/campaigns/serializers";

export function JoinCampaignClient() {
  const router = useRouter();
  const params = useSearchParams();
  const code = (params.get("code") ?? "").trim().toUpperCase();

  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);

  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const joinNow = useCallback(async () => {
    if (!code) {
      setError("Falta el código de invitación en el enlace.");
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const res = await authFetch("/api/campaigns/join", {
        method: "POST",
        body: JSON.stringify({ joinCode: code }),
      });
      const data = (await res.json()) as { campaign?: CampaignSummary; error?: string };
      if (!res.ok || !data.campaign) {
        throw new Error(data.error || "No se pudo unir a la campaña.");
      }
      router.replace(`/campaigns/${data.campaign.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al unirse.");
      setJoining(false);
    }
  }, [code, router]);

  useEffect(() => {
    if (user && code && !joining && !error) {
      void joinNow();
    }
  }, [user, code, joining, error, joinNow]);

  if (!initialized) {
    return (
      <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
        Verificando sesión...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 py-12">
        <AuthForm
          title={code ? `Invitación: ${code}` : "Unirse a campaña"}
          subtitle={
            code
              ? `Crea tu cuenta o inicia sesión para unirte automáticamente a la campaña con el código ${code}.`
              : "Inicia sesión o regístrate para unirte a una partida."
          }
        />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div className="dm-page-enter w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-[#131a24] p-6 text-center">
        <KeyRound className="mx-auto h-8 w-8 text-sky-400" />
        <h1 className="text-xl font-bold text-white">Uniéndose a la campaña</h1>
        <p className="font-mono text-lg tracking-widest text-amber-300">{code || "—"}</p>
        {error ? (
          <>
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => void joinNow()}
                className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950"
              >
                Reintentar
              </button>
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Inicio
              </Link>
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-400">
            {joining ? "Validando invitación..." : "Preparando lobby..."}
          </p>
        )}
      </div>
    </main>
  );
}
