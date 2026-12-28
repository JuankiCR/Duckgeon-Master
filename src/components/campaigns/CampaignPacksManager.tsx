"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, Globe, Lock, Package, Plus, Sparkles } from "lucide-react";
import {
  getSessionPackId,
  SRD_BASE_PACK_ID,
  type CharacterSheet,
  type HomebrewEntry,
  type HomebrewPack,
} from "@engine";
import type { WorkshopPackRecord } from "@/store/workshopStore";

interface CampaignPacksManagerProps {
  campaignId: string;
  enabledPackIds: readonly string[];
  availablePacks: readonly WorkshopPackRecord[];
  campaignCharacters: readonly CharacterSheet[];
  onChangeEnabledPackIds: (nextIds: string[]) => void;
  onCreateSessionEntry?: (
    entry: HomebrewEntry,
    deliverToCharacterId?: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onPromoteSessionEntry?: (
    entry: HomebrewEntry,
    targetPackId: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  compact?: boolean;
}

function findAffectedCharactersForPack(
  pack: HomebrewPack,
  characters: readonly CharacterSheet[]
): string[] {
  const itemIds = new Set<string>();
  const langNames = new Set<string>();
  const bgIds = new Set<string>();
  const effIds = new Set<string>();
  for (const e of pack.entries) {
    if (e.kind === "item") itemIds.add(e.data.id);
    else if (e.kind === "language") {
      langNames.add(e.data.id.toLowerCase());
      langNames.add(e.data.name.toLowerCase());
    } else if (e.kind === "background") bgIds.add(e.data.id);
    else if (e.kind === "status_effect") effIds.add(e.data.id);
  }
  const affected: string[] = [];
  for (const ch of characters) {
    const usesItem = ch.inventory.some((i) => itemIds.has(i.definitionId));
    const usesLang = ch.knownLanguages.some((l) => langNames.has(l.toLowerCase()));
    const usesBg = Boolean(ch.backgroundId && bgIds.has(ch.backgroundId));
    const usesEff = ch.activeEffectIds.some((e) => effIds.has(e));
    if (usesItem || usesLang || usesBg || usesEff) {
      affected.push(ch.name);
    }
  }
  return affected;
}

export function CampaignPacksManager(props: CampaignPacksManagerProps) {
  const sessionPackId = getSessionPackId(props.campaignId);
  const [disableWarning, setDisableWarning] = useState<string | null>(null);
  const [sessionMsg, setSessionMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Quick session creator state
  const [quickKind, setQuickKind] = useState<"item" | "status_effect">("item");
  const [quickName, setQuickName] = useState("");
  const [quickDesc, setQuickDesc] = useState("");
  const [quickCostCopper, setQuickCostCopper] = useState(500);
  const [quickHeal, setQuickHeal] = useState("");
  const [quickAc, setQuickAc] = useState(0);
  const [quickDarkvision, setQuickDarkvision] = useState("");
  const [quickLight, setQuickLight] = useState("");
  const [deliverCharId, setDeliverCharId] = useState("");
  const [promoteTargetId, setPromoteTargetId] = useState("");

  const basePacks = useMemo(
    () => props.availablePacks.filter((p) => p.packType === "base" && p.id !== SRD_BASE_PACK_ID),
    [props.availablePacks]
  );
  const expansions = useMemo(
    () => props.availablePacks.filter((p) => (p.packType ?? "expansion") === "expansion"),
    [props.availablePacks]
  );
  const myOwnedExpansions = useMemo(
    () => expansions.filter((p) => Boolean(p.isOwner && !p.isStarter)),
    [expansions]
  );
  const sessionPack = useMemo(
    () =>
      props.availablePacks.find(
        (p) => p.id === sessionPackId || (p.packType === "session" && p.campaignId === props.campaignId)
      ) ?? null,
    [props.availablePacks, sessionPackId, props.campaignId]
  );

  const activeBaseId = useMemo(() => {
    const found = basePacks.find((b) => props.enabledPackIds.includes(b.id));
    return found ? found.id : SRD_BASE_PACK_ID;
  }, [basePacks, props.enabledPackIds]);

  const handleBaseChange = (nextBaseId: string) => {
    const baseIds = new Set(basePacks.map((b) => b.id));
    const withoutBases = props.enabledPackIds.filter((id) => !baseIds.has(id));
    const next = nextBaseId === SRD_BASE_PACK_ID ? withoutBases : [nextBaseId, ...withoutBases];
    props.onChangeEnabledPackIds(next);
  };

  const handleToggleExpansion = (pack: WorkshopPackRecord) => {
    setDisableWarning(null);
    const active = props.enabledPackIds.includes(pack.id);
    if (active) {
      const affected = findAffectedCharactersForPack(pack, props.campaignCharacters);
      if (affected.length > 0) {
        setDisableWarning(
          `Aviso: "${pack.name}" está siendo usado por: ${affected.join(", ")}. Sus objetos o rasgos no se borrarán, pero dejarán de aplicar sus bonos hasta reactivarlo.`
        );
      }
      props.onChangeEnabledPackIds(props.enabledPackIds.filter((id) => id !== pack.id));
    } else {
      props.onChangeEnabledPackIds([...props.enabledPackIds, pack.id]);
    }
  };

  const handleQuickCreate = async () => {
    if (!props.onCreateSessionEntry || !quickName.trim()) return;
    setBusy(true);
    setSessionMsg(null);
    const slug =
      quickName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 32) || `sess_${Date.now().toString(36)}`;

    let entry: HomebrewEntry;
    if (quickKind === "item") {
      const dv = Number(quickDarkvision);
      const lt = Number(quickLight);
      entry = {
        kind: "item",
        data: {
          id: slug,
          name: quickName.trim(),
          category: quickHeal.trim() ? "consumable" : "magic_item",
          rarity: "poco_comun",
          baseCostCopper: Math.max(0, Math.round(quickCostCopper) || 0),
          weightLbs: 1,
          equipSlot: "none",
          requiresAttunement: false,
          stackable: Boolean(quickHeal.trim()),
          consumeOnUse: Boolean(quickHeal.trim()),
          passiveModifiers: [
            ...(quickAc ? [{ kind: "stat_bonus" as const, target: "ac" as const, value: quickAc, reason: quickName.trim() }] : []),
            ...(dv > 0 ? [{ kind: "vision_sense" as const, sense: "darkvision" as const, rangeFeet: Math.round(dv), reason: quickName.trim() }] : []),
            ...(lt > 0 ? [{ kind: "light_source" as const, brightRadiusFeet: Math.round(lt), dimRadiusFeet: Math.round(lt), reason: quickName.trim() }] : []),
          ],
          useActions: quickHeal.trim() ? [{ kind: "heal" as const, formula: quickHeal.trim() }] : [],
          description: quickDesc.trim() || "Creado en vivo durante la sesión.",
        },
      };
    } else {
      const dv = Number(quickDarkvision);
      entry = {
        kind: "status_effect",
        data: {
          id: slug,
          name: quickName.trim(),
          category: "debuff",
          description: quickDesc.trim() || "Estado improvisado durante la sesión.",
          icon: "sparkles",
          stackable: false,
          modifiers: [
            ...(quickAc ? [{ kind: "stat_bonus" as const, target: "ac" as const, value: quickAc, reason: quickName.trim() }] : []),
            ...(dv > 0 ? [{ kind: "vision_sense" as const, sense: "darkvision" as const, rangeFeet: Math.round(dv), reason: quickName.trim() }] : []),
          ],
        },
      };
    }

    const res = await props.onCreateSessionEntry(
      entry,
      quickKind === "item" && deliverCharId ? deliverCharId : undefined
    );
    setBusy(false);
    if (!res.ok) {
      setSessionMsg({ ok: false, text: res.error });
      return;
    }
    setQuickName("");
    setQuickDesc("");
    setQuickHeal("");
    setQuickAc(0);
    setQuickDarkvision("");
    setQuickLight("");
    setDeliverCharId("");
    setSessionMsg({ ok: true, text: `"${entry.data.name}" añadido al Pack de Sesión.` });
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 1. Pack Base */}
      <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
        <label className="block font-semibold text-sky-300">
          1. Pack Base de la Partida
        </label>
        <select
          value={activeBaseId}
          onChange={(e) => handleBaseChange(e.target.value)}
          className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
        >
          <option value={SRD_BASE_PACK_ID}>SRD 5.1 ES Oficial (15 condiciones, climas, idiomas)</option>
          {basePacks.map((bp) => (
            <option key={bp.id} value={bp.id}>
              {bp.name} ({bp.entries.length} ent.)
            </option>
          ))}
        </select>
      </div>

      {/* 2. Expansiones */}
      <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
        <p className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Package className="h-3.5 w-3.5 text-emerald-400" />
          2. Expansiones Activas
        </p>
        {expansions.length === 0 && (
          <p className="text-[11px] text-slate-500">No hay expansiones disponibles.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {expansions.map((pack) => {
            const active = props.enabledPackIds.includes(pack.id);
            const reqBase = pack.basePackId ?? SRD_BASE_PACK_ID;
            const compatible = reqBase === activeBaseId || reqBase === SRD_BASE_PACK_ID;
            return (
              <button
                key={pack.id}
                type="button"
                onClick={() => handleToggleExpansion(pack)}
                className={`dm-btn-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                  active
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-100"
                    : "border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500"
                }`}
              >
                {active ? "✓" : "+"} {pack.name} ({pack.entries.length})
                {pack.isPublic ? <Globe className="h-2.5 w-2.5 opacity-70" /> : <Lock className="h-2.5 w-2.5 opacity-70" />}
                {!compatible && <AlertTriangle className="h-3 w-3 text-amber-400" />}
              </button>
            );
          })}
        </div>
        {disableWarning && (
          <p className="flex items-start gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{disableWarning}</span>
          </p>
        )}
      </div>

      {/* 3. Pack de Sesión */}
      <div className="space-y-2.5 rounded-lg border border-purple-500/30 bg-slate-950/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 font-semibold text-purple-200">
            <Sparkles className="h-3.5 w-3.5" />
            3. Pack de Sesión (En vivo · Privado)
          </p>
          <span className="text-[10px] text-slate-400">
            {sessionPack?.entries.length ?? 0} entrada(s)
          </span>
        </div>

        {props.onCreateSessionEntry && (
          <div className="space-y-2 rounded border border-slate-800 bg-slate-900/70 p-2.5">
            <div className={`grid gap-1.5 ${props.compact ? "grid-cols-2" : "sm:grid-cols-4"}`}>
              <select value={quickKind} onChange={(e) => setQuickKind(e.target.value as "item" | "status_effect")} className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white">
                <option value="item">Objeto rápido</option>
                <option value="status_effect">Estado rápido</option>
              </select>
              <input value={quickName} onChange={(e) => setQuickName(e.target.value)} placeholder="Nombre (ej. Daga de Sal)" className="col-span-2 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
              {quickKind === "item" && (
                <select value={deliverCharId} onChange={(e) => setDeliverCharId(e.target.value)} className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white">
                  <option value="">Solo al pack</option>
                  {props.campaignCharacters.map((c) => (
                    <option key={c.id} value={c.id}>Dar a {c.name}</option>
                  ))}
                </select>
              )}
              <input value={quickDesc} onChange={(e) => setQuickDesc(e.target.value)} placeholder="Descripción corta..." className="col-span-2 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
              {quickKind === "item" && (
                <input value={quickHeal} onChange={(e) => setQuickHeal(e.target.value)} placeholder="Curación (2d4+2)" className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
              )}
              <input type="number" value={quickAc} onChange={(e) => setQuickAc(Number(e.target.value))} placeholder="CA" title="Bono CA" className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
              {quickKind === "item" && (
                <>
                  <input type="number" min={0} value={quickCostCopper} onChange={(e) => setQuickCostCopper(Number(e.target.value))} placeholder="Coste (pc)" className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
                  <input type="number" min={0} value={quickLight} onChange={(e) => setQuickLight(e.target.value)} placeholder="Luz (ft)" className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
                </>
              )}
              <input type="number" min={0} value={quickDarkvision} onChange={(e) => setQuickDarkvision(e.target.value)} placeholder="Visión Osc. (ft)" className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white" />
            </div>
            <button
              type="button"
              disabled={busy || !quickName.trim()}
              onClick={() => void handleQuickCreate()}
              className="inline-flex items-center gap-1 rounded bg-purple-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-purple-400 disabled:opacity-50"
            >
              <Plus className="h-3 w-3" /> {busy ? "Creando..." : "Crear en Pack de Sesión"}
            </button>
          </div>
        )}

        {sessionMsg && (
          <p className={`rounded border px-2 py-1 text-[11px] ${sessionMsg.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-rose-500/40 bg-rose-500/10 text-rose-200"}`}>
            {sessionMsg.text}
          </p>
        )}

        {sessionPack && sessionPack.entries.length > 0 && (
          <ul className="space-y-1.5">
            {sessionPack.entries.map((entry) => (
              <li key={`${entry.kind}-${entry.data.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/60 px-2.5 py-1.5">
                <div className="min-w-0">
                  <span className="font-semibold text-white">{entry.data.name}</span>
                  <span className="ml-1.5 text-[10px] text-slate-400">({entry.kind})</span>
                  <p className="truncate text-[10px] text-slate-400">{entry.data.description}</p>
                </div>
                {props.onPromoteSessionEntry && myOwnedExpansions.length > 0 && (
                  <div className="flex items-center gap-1">
                    <select
                      value={promoteTargetId || myOwnedExpansions[0]?.id || ""}
                      onChange={(e) => setPromoteTargetId(e.target.value)}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-200"
                    >
                      {myOwnedExpansions.map((exp) => (
                        <option key={exp.id} value={exp.id}>{exp.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const target = promoteTargetId || myOwnedExpansions[0]?.id;
                        if (!target) return;
                        void props.onPromoteSessionEntry?.(entry, target).then((res) =>
                          setSessionMsg(
                            res.ok
                              ? { ok: true, text: `"${entry.data.name}" promovido a tu Taller.` }
                              : { ok: false, text: res.error }
                          )
                        );
                      }}
                      className="inline-flex items-center gap-0.5 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200 hover:bg-amber-500/25"
                    >
                      <ArrowUpRight className="h-3 w-3" /> Promover
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
