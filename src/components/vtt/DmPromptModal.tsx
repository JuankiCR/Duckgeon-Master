"use client";

import { useMemo, useState } from "react";
import { Dices, EyeOff, Send, Trash2, Users, X } from "lucide-react";
import {
  ABILITY_LABELS_ES,
  DND_SKILLS,
  type AbilityShort,
  type CharacterSheet,
  type PlayerPromptKind,
  type PlayerPromptRecord,
} from "@engine";
import { useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useWorkshopStore } from "@/store/workshopStore";
import { VTT_ENGINE_REGISTRIES } from "./useBattlemapDerivedState";
import type { VttSyncAction } from "./useCampaignVttSync";

interface DmPromptModalProps {
  open: boolean;
  onClose: () => void;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}

const INPUT_CLS =
  "w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-500";

export function DmPromptModal({ open, onClose, onSyncAction }: DmPromptModalProps) {
  const sheets = useEconomyStore((s) => s.sheets);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const tokens = useMapStore((s) => s.tokens);
  const activeSceneId = useMapStore((s) => s.activeSceneId);
  const prompts = usePromptsStore((s) => s.prompts);
  const upsertPrompt = usePromptsStore((s) => s.upsertPrompt);
  const autoResolve = usePromptsStore((s) => s.autoResolvePlayerSaves);
  const setAutoResolve = usePromptsStore((s) => s.setAutoResolvePlayerSaves);
  useWorkshopStore((s) => s.enabledPackIds);

  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [kind, setKind] = useState<PlayerPromptKind>("saving_throw");
  const [ability, setAbility] = useState<AbilityShort>("dex");
  const [skillId, setSkillId] = useState("percepcion");
  const [dc, setDc] = useState(13);
  const [hideDc, setHideDc] = useState(false);
  const [rollMode, setRollMode] = useState<"normal" | "advantage" | "disadvantage">("normal");
  const [title, setTitle] = useState("Salvación requerida");
  const [reason, setReason] = useState("");
  const [againstCondition, setAgainstCondition] = useState("");
  const [dmgFormula, setDmgFormula] = useState("");
  const [dmgType, setDmgType] = useState("perforante");
  const [halfOnSave, setHalfOnSave] = useState(true);
  const [failConditionId, setFailConditionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const allEffects = VTT_ENGINE_REGISTRIES.statusEffects.list();
  const conditionEffects = allEffects.filter((e) => e.category === "condition");
  const otherEffects = allEffects.filter((e) => e.category !== "condition");

  const pendingPrompts = useMemo(
    () => prompts.filter((p) => p.status === "pending"),
    [prompts]
  );

  if (!open) return null;

  const toggleChar = (id: string) => {
    setSelectedCharIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllChars = () => {
    setSelectedCharIds(sheets.filter((s) => Boolean(s.userId)).map((s) => s.id));
  };

  const handleSend = async () => {
    if (!onSyncAction) return;
    const targets = sheets.filter((s) => selectedCharIds.includes(s.id) && s.userId);
    if (targets.length === 0) {
      setMsg("Selecciona al menos un personaje jugador.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const payloadList = targets.map((ch) => {
        const tok = tokens.find(
          (t) =>
            t.sceneId === activeSceneId &&
            (t.id === ch.id || t.id === `tok-${ch.id}`.slice(0, 36))
        );
        return {
          targetUserId: ch.userId,
          promptType: kind,
          payload: {
            title: title.trim() || "Tirada solicitada",
            reason: reason.trim(),
            targetCharacterId: ch.id,
            targetTokenId: tok?.id,
            targetName: ch.name,
            ability: kind === "skill_check" ? DND_SKILLS.find((s) => s.id === skillId)?.ability ?? ability : ability,
            ...(kind === "skill_check" ? { skillId } : {}),
            ...(againstCondition ? { againstCondition } : {}),
            dc: kind === "death_save" ? 10 : Math.max(1, Math.min(30, Math.round(dc) || 13)),
            hideDc: kind === "death_save" ? false : hideDc,
            rollMode,
            ...(dmgFormula.trim() ? { onFailDamageFormula: dmgFormula.trim(), onFailDamageType: dmgType.trim() || "daño", halfDamageOnSave: halfOnSave, negateDamageOnSave: !halfOnSave } : {}),
            ...(failConditionId ? { onFailConditionId: failConditionId } : {}),
          },
        };
      });
      const res = (await onSyncAction({
        type: "create_player_prompts",
        prompts: payloadList,
      })) as { prompts?: PlayerPromptRecord[] };
      for (const p of res?.prompts ?? []) upsertPrompt(p);
      setMsg(`Solicitud enviada a ${targets.length} jugador(es).`);
      setReason("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error enviando solicitud.");
    } finally {
      setBusy(false);
    }
  };

  const handleResolveForPlayer = async (prompt: PlayerPromptRecord) => {
    if (!onSyncAction) return;
    setBusy(true);
    try {
      const res = (await onSyncAction({
        type: "resolve_player_prompt",
        promptId: prompt.id,
      })) as { prompt?: PlayerPromptRecord; updatedSheet?: CharacterSheet | null };
      if (res?.prompt) upsertPrompt(res.prompt);
      if (res?.updatedSheet) upsertCharacterSheet(res.updatedSheet);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (promptId: string) => {
    if (!onSyncAction) return;
    setBusy(true);
    try {
      await onSyncAction({ type: "cancel_player_prompt", promptId });
      const found = prompts.find((p) => p.id === promptId);
      if (found) upsertPrompt({ ...found, status: "cancelled" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[820] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0e1522] text-xs shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Dices className="h-4 w-4 text-amber-400" />
            Solicitar Tiradas a Jugadores
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
          {/* Destinatarios */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 font-semibold text-slate-300">
                <Users className="h-3.5 w-3.5 text-sky-400" /> Destinatarios
              </span>
              <button type="button" onClick={selectAllChars} className="text-[11px] text-amber-300 hover:underline">
                Seleccionar todos
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sheets.map((ch) => {
                const active = selectedCharIds.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChar(ch.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] ${
                      active
                        ? "border-amber-400 bg-amber-500/20 text-amber-100"
                        : "border-slate-700 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {active ? "✓ " : ""}{ch.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-400">Título</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLS} />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Tipo</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as PlayerPromptKind)} className={INPUT_CLS}>
                <option value="saving_throw">Salvación</option>
                <option value="skill_check">Prueba de habilidad</option>
                <option value="ability_check">Atributo puro</option>
                <option value="death_save">Salvación muerte</option>
              </select>
            </label>

            {kind === "skill_check" ? (
              <label className="space-y-1">
                <span className="text-slate-400">Habilidad</span>
                <select value={skillId} onChange={(e) => setSkillId(e.target.value)} className={INPUT_CLS}>
                  {DND_SKILLS.map((sk) => (
                    <option key={sk.id} value={sk.id}>{sk.name} ({ABILITY_LABELS_ES[sk.ability]})</option>
                  ))}
                </select>
              </label>
            ) : kind !== "death_save" ? (
              <label className="space-y-1">
                <span className="text-slate-400">Atributo</span>
                <select value={ability} onChange={(e) => setAbility(e.target.value as AbilityShort)} className={INPUT_CLS}>
                  {(Object.entries(ABILITY_LABELS_ES) as Array<[AbilityShort, string]>).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="space-y-1">
              <span className="text-slate-400">CD</span>
              <input type="number" min={1} max={30} disabled={kind === "death_save"} value={kind === "death_save" ? 10 : dc} onChange={(e) => setDc(Number(e.target.value))} className={INPUT_CLS} />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Modo</span>
              <select value={rollMode} onChange={(e) => setRollMode(e.target.value as typeof rollMode)} className={INPUT_CLS}>
                <option value="normal">Normal</option>
                <option value="advantage">Ventaja</option>
                <option value="disadvantage">Desventaja</option>
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-400">Motivo / Narración</span>
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. Trampa de dardos en la puerta" className={INPUT_CLS} />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Contra condición (opcional)</span>
              <select value={againstCondition} onChange={(e) => setAgainstCondition(e.target.value)} className={INPUT_CLS}>
                <option value="">Ninguna</option>
                <optgroup label="SRD 5.1">{conditionEffects.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
                <optgroup label="Pack">{otherEffects.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 text-slate-300">
              <input type="checkbox" checked={hideDc} onChange={(e) => setHideDc(e.target.checked)} className="accent-amber-500" />
              <EyeOff className="h-3.5 w-3.5 text-amber-300" /> Ocultar CD al jugador (Zero-Leak)
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              <input type="checkbox" checked={autoResolve} onChange={(e) => setAutoResolve(e.target.checked)} className="accent-sky-500" />
              Auto-resolver tiradas de PJs (modo prueba rápida)
            </label>
          </div>

          {/* Consecuencias opcionales */}
          <div className="grid gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 sm:grid-cols-4">
            <p className="col-span-full text-[11px] font-semibold text-rose-300">Consecuencia opcional si falla</p>
            <input value={dmgFormula} onChange={(e) => setDmgFormula(e.target.value)} placeholder="Daño (ej. 2d6)" className={INPUT_CLS} />
            <input value={dmgType} onChange={(e) => setDmgType(e.target.value)} placeholder="Tipo daño" className={INPUT_CLS} />
            <select value={failConditionId} onChange={(e) => setFailConditionId(e.target.value)} className={INPUT_CLS}>
              <option value="">Sin condición</option>
              <optgroup label="SRD 5.1">{conditionEffects.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
              <optgroup label="Pack">{otherEffects.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</optgroup>
            </select>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <input type="checkbox" checked={halfOnSave} onChange={(e) => setHalfOnSave(e.target.checked)} /> Mitad al salvar
            </label>
          </div>

          {msg && <p className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-amber-200">{msg}</p>}

          <button type="button" disabled={busy} onClick={() => void handleSend()} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50">
            <Send className="h-3.5 w-3.5" /> Enviar solicitud
          </button>

          {/* Monitor en vivo */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <p className="font-semibold text-slate-200">Pendientes ahora ({pendingPrompts.length})</p>
            {pendingPrompts.length === 0 ? (
              <p className="text-[11px] text-slate-500">No hay tiradas pendientes.</p>
            ) : (
              <ul className="space-y-1.5">
                {pendingPrompts.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-950/70 px-3 py-2">
                    <div>
                      <span className="font-semibold text-white">{p.payload.targetName}</span>
                      <span className="ml-1.5 text-amber-300">{p.payload.title}</span>
                      {p.payload.hideDc && <span className="ml-1.5 text-[10px] text-slate-400">(CD oculta)</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" disabled={busy} onClick={() => void handleResolveForPlayer(p)} className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[10px] text-emerald-200 hover:bg-emerald-500/25">
                        Tirar por él
                      </button>
                      <button type="button" disabled={busy} onClick={() => void handleCancel(p.id)} className="rounded border border-rose-500/40 bg-rose-500/15 p-1 text-rose-200 hover:bg-rose-500/25" title="Cancelar">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
