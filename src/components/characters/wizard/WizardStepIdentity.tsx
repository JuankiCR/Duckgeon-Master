"use client";

import { useState, type ChangeEvent } from "react";
import { Eye, Sparkles, Upload, User } from "lucide-react";
import { getLevel1SpellRules } from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import type { CampaignSummary } from "@/server/campaigns/serializers";

export interface WizardRaceOption {
  name: string;
  slug: string;
  size: string;
  speed: number;
  strBonus: number;
  dexBonus: number;
  conBonus: number;
  intBonus: number;
  wisBonus: number;
  chaBonus: number;
  traitsSummary: string;
  languages: string[];
}

export interface WizardClassOption {
  name: string;
  slug: string;
  hitDie: number;
  primaryAbility: string;
  savingThrows: string[];
  spellcastingAbility?: string | null;
}

interface Props {
  name: string;
  onNameChange: (v: string) => void;
  level: number;
  onLevelChange: (lvl: number) => void;
  avatarUrl: string;
  onAvatarChange: (url: string) => void;
  creationMode: "free" | "campaign";
  onModeChange: (mode: "free" | "campaign") => void;
  campaigns: readonly CampaignSummary[];
  selectedCampaignId: string;
  onSelectCampaign: (id: string) => void;
  onJoinedCampaign: (camp: CampaignSummary) => void;
  races: readonly WizardRaceOption[];
  selectedRaceSlug: string;
  onSelectRace: (slug: string) => void;
  classes: readonly WizardClassOption[];
  selectedClassSlug: string;
  onSelectClass: (slug: string) => void;
}

function formatBonuses(r: WizardRaceOption): string {
  const parts: string[] = [];
  if (r.strBonus) parts.push(`FUE +${r.strBonus}`);
  if (r.dexBonus) parts.push(`DES +${r.dexBonus}`);
  if (r.conBonus) parts.push(`CON +${r.conBonus}`);
  if (r.intBonus) parts.push(`INT +${r.intBonus}`);
  if (r.wisBonus) parts.push(`SAB +${r.wisBonus}`);
  if (r.chaBonus) parts.push(`CAR +${r.chaBonus}`);
  return parts.length ? parts.join(", ") : "Sin bonos fijos";
}

export function WizardStepIdentity(p: Props) {
  const [uploading, setUploading] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [inlineErr, setInlineErr] = useState<string | null>(null);
  const zeroScores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setInlineErr(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await authFetch("/api/media/avatar", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Error subiendo retrato.");
      p.onAvatarChange(data.url);
    } catch (err) {
      setInlineErr(err instanceof Error ? err.message : "Error de imagen.");
    } finally {
      setUploading(false);
    }
  };

  const handleQuickJoin = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    setInlineErr(null);
    try {
      const res = await authFetch("/api/campaigns/join", {
        method: "POST",
        body: JSON.stringify({ joinCode: code }),
      });
      const data = (await res.json()) as { campaign?: CampaignSummary; error?: string };
      if (!res.ok || !data.campaign) throw new Error(data.error || "Código inválido.");
      p.onJoinedCampaign(data.campaign);
      setJoinCode("");
    } catch (err) {
      setInlineErr(err instanceof Error ? err.message : "Error uniéndose.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs sm:grid-cols-2">
        <div className="flex items-center gap-3">
          {p.avatarUrl ? (
            <img src={p.avatarUrl} alt={p.name || "Avatar"} className="h-14 w-14 rounded-full object-cover ring-1 ring-white/15" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 text-amber-300">
              <User className="h-6 w-6" />
            </div>
          )}
          <div className="space-y-1">
            <label className="dm-btn-press inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-medium text-slate-200 hover:border-amber-500/50">
              <Upload className="h-3.5 w-3.5" /> {uploading ? "Subiendo..." : "Subir retrato"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleUpload(e)} />
            </label>
            <p className="text-[10px] text-slate-500">Se usará en el token del VTT</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex gap-1.5">
            {(["free", "campaign"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => p.onModeChange(m)}
                className={`dm-btn-press flex-1 rounded-md px-2 py-1 font-semibold ${p.creationMode === m ? "bg-sky-500/25 text-sky-100 border border-sky-400/50" : "bg-slate-900 text-slate-400 border border-slate-800"}`}
              >
                {m === "free" ? "Modo Libre" : "Para Campaña"}
              </button>
            ))}
          </div>
          {p.creationMode === "campaign" && (
            <div className="flex flex-wrap gap-1.5">
              <select value={p.selectedCampaignId} onChange={(e) => p.onSelectCampaign(e.target.value)} className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white">
                <option value="">Elegir campaña...</option>
                {p.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Código" className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-white uppercase" />
              <button type="button" onClick={() => void handleQuickJoin()} className="dm-btn-press rounded bg-sky-500 px-2 py-1 font-semibold text-slate-950">Unir</button>
            </div>
          )}
        </div>
      </div>

      {inlineErr && <p className="dm-error-shake rounded border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">{inlineErr}</p>}

      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <label className="block space-y-1 text-xs text-slate-300">
          <span className="font-semibold text-white">Nombre del personaje *</span>
          <input value={p.name} onChange={(e) => p.onNameChange(e.target.value)} placeholder="Ej. Lyra Vientolargo" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500" />
        </label>
        <label className="block space-y-1 text-xs text-slate-300">
          <span className="font-semibold text-white">Nivel inicial</span>
          <select value={p.level} onChange={(e) => p.onLevelChange(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500">
            {Array.from({ length: 20 }, (_, i) => i + 1).map((lvl) => (
              <option key={lvl} value={lvl}>Nivel {lvl}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">Raza ({p.races.length})</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {p.races.map((r) => {
            const active = r.slug === p.selectedRaceSlug;
            const hasDarkvision = r.traitsSummary.toLowerCase().includes("oscuridad");
            return (
              <button key={r.slug} type="button" onClick={() => p.onSelectRace(r.slug)} className={`dm-card-interactive dm-btn-press rounded-xl border p-2.5 text-left ${active ? "border-amber-400 bg-amber-500/12" : "border-slate-800 bg-slate-950/70 hover:border-slate-600"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{r.name}</span>
                  {hasDarkvision && <span className="inline-flex items-center gap-0.5 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-200"><Eye className="h-2.5 w-2.5" /> Oscura</span>}
                </div>
                <p className="mt-0.5 text-[11px] text-amber-300/90">{formatBonuses(r)}</p>
                <p className="text-[10px] text-slate-400">Vel. {r.speed} pies · {r.size}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">Clase ({p.classes.length})</h3>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {p.classes.map((c) => {
            const active = c.slug === p.selectedClassSlug;
            const caster = getLevel1SpellRules(c.name, zeroScores).isSpellcaster;
            return (
              <button key={c.slug} type="button" onClick={() => p.onSelectClass(c.slug)} className={`dm-card-interactive dm-btn-press rounded-xl border p-2.5 text-left ${active ? "border-emerald-400 bg-emerald-500/12" : "border-slate-800 bg-slate-950/70 hover:border-slate-600"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{c.name}</span>
                  {caster && <span className="inline-flex items-center gap-0.5 rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] text-purple-200"><Sparkles className="h-2.5 w-2.5" /> Magia</span>}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-300">Dado d{c.hitDie} · {c.primaryAbility}</p>
                <p className="text-[10px] text-slate-500">Salv.: {c.savingThrows.join(", ") || "—"}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
