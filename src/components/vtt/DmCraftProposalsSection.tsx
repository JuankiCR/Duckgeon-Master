"use client";

import { useState } from "react";
import { Check, Dices, XCircle } from "lucide-react";
import {
  ABILITY_LABELS_ES,
  DND_SKILLS,
  formatItemCategoryEs,
  type AbilityShort,
  type CharacterSheet,
  type CraftProposalRecord,
  type HomebrewPack,
  type ItemDefinition,
} from "@engine";
import { useEconomyStore } from "@/store/economyStore";
import { usePromptsStore } from "@/store/promptsStore";
import { useWorkshopStore } from "@/store/workshopStore";
import type { VttSyncAction } from "./useCampaignVttSync";

const INPUT_CLS =
  "rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white outline-none focus:border-amber-500";

function ProposalReviewCard(props: {
  proposal: CraftProposalRecord;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}) {
  const { proposal } = props;
  const upsertCraftProposal = usePromptsStore((s) => s.upsertCraftProposal);
  const upsertPrompt = usePromptsStore((s) => s.upsertPrompt);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);
  const upsertPackRecord = useWorkshopStore((s) => s.upsertPackRecord);

  const [costCopper, setCostCopper] = useState(500);
  const [acBonus, setAcBonus] = useState(0);
  const [healFormula, setHealFormula] = useState("");
  const [brightLight, setBrightLight] = useState(0);
  const [darkvision, setDarkvision] = useState(0);
  const [dmNote, setDmNote] = useState("");
  const [ability, setAbility] = useState<AbilityShort>("int");
  const [skillId, setSkillId] = useState("");
  const [dc, setDc] = useState(12);
  const [hideDc, setHideDc] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const buildItemDraft = (): ItemDefinition => {
    const slug =
      proposal.payload.itemName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 32) || `craft_${Date.now().toString(36)}`;
    return {
      id: slug,
      name: proposal.payload.itemName,
      category: proposal.payload.category,
      rarity: "poco_comun",
      baseCostCopper: Math.max(0, Math.round(costCopper) || 0),
      weightLbs: 1,
      equipSlot: "none",
      requiresAttunement: false,
      stackable: proposal.payload.category === "consumable",
      consumeOnUse: proposal.payload.category === "consumable",
      passiveModifiers: [
        ...(acBonus ? [{ kind: "stat_bonus" as const, target: "ac" as const, value: acBonus, reason: proposal.payload.itemName }] : []),
        ...(darkvision > 0 ? [{ kind: "vision_sense" as const, sense: "darkvision" as const, rangeFeet: darkvision, reason: proposal.payload.itemName }] : []),
        ...(brightLight > 0 ? [{ kind: "light_source" as const, brightRadiusFeet: brightLight, dimRadiusFeet: brightLight, reason: proposal.payload.itemName }] : []),
      ],
      useActions: healFormula.trim() ? [{ kind: "heal" as const, formula: healFormula.trim() }] : [],
      description: proposal.payload.description || "Objeto creado durante la sesión.",
    };
  };

  const review = async (decision: "approve_direct" | "require_roll" | "reject") => {
    if (!props.onSyncAction) return;
    setBusy(true);
    setErr(null);
    try {
      const res = (await props.onSyncAction({
        type: "review_craft_proposal",
        proposalId: proposal.id,
        decision,
        dmNote: dmNote.trim() || undefined,
        ...(decision !== "reject" ? { itemDraft: buildItemDraft() } : {}),
        ...(decision === "require_roll"
          ? { rollConfig: { ability, skillId: skillId || undefined, dc, hideDc, rollMode: "normal" } }
          : {}),
      })) as {
        proposal?: CraftProposalRecord;
        prompt?: Parameters<typeof upsertPrompt>[0];
        sessionPack?: HomebrewPack | null;
        updatedSheet?: CharacterSheet | null;
      };
      if (res?.proposal) upsertCraftProposal(res.proposal);
      if (res?.prompt) upsertPrompt(res.prompt);
      if (res?.sessionPack) {
        upsertPackRecord({
          ...res.sessionPack,
          isPublic: false,
          isOwner: true,
          isStarter: false,
        });
      }
      if (res?.updatedSheet) upsertCharacterSheet(res.updatedSheet);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Error procesando propuesta.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-white">
            {proposal.payload.itemName}{" "}
            <span className="text-[10px] font-normal text-amber-300">
              ({formatItemCategoryEs(proposal.payload.category)})
            </span>
          </p>
          <p className="text-[10px] text-slate-400">
            Propuesto por <strong>{proposal.payload.proposerName}</strong>
          </p>
        </div>
        {proposal.payload.decision === "require_roll" && (
          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-200">
            Esperando tirada
          </span>
        )}
      </div>

      {proposal.payload.description && (
        <p className="text-[11px] text-slate-300">{proposal.payload.description}</p>
      )}
      {proposal.payload.proposedMechanicsNote && (
        <p className="rounded border border-purple-500/25 bg-purple-500/10 px-2 py-1 text-[10px] text-purple-200">
          Idea del jugador: {proposal.payload.proposedMechanicsNote}
        </p>
      )}

      {proposal.status === "pending" && proposal.payload.decision !== "require_roll" && (
        <>
          <div className="grid gap-1.5 sm:grid-cols-5">
            <input type="number" min={0} value={costCopper} onChange={(e) => setCostCopper(Number(e.target.value))} placeholder="Coste pc" title="Coste (pc)" className={INPUT_CLS} />
            <input type="number" value={acBonus} onChange={(e) => setAcBonus(Number(e.target.value))} placeholder="CA" title="Bono CA" className={INPUT_CLS} />
            <input value={healFormula} onChange={(e) => setHealFormula(e.target.value)} placeholder="Cura (2d4+2)" className={INPUT_CLS} />
            <input type="number" min={0} value={brightLight} onChange={(e) => setBrightLight(Number(e.target.value))} placeholder="Luz (ft)" title="Luz brillante (ft)" className={INPUT_CLS} />
            <input type="number" min={0} value={darkvision} onChange={(e) => setDarkvision(Number(e.target.value))} placeholder="Visión Osc." title="Visión oscura (ft)" className={INPUT_CLS} />
          </div>

          <div className="grid gap-1.5 sm:grid-cols-4">
            <select value={ability} onChange={(e) => setAbility(e.target.value as AbilityShort)} className={INPUT_CLS}>
              {(Object.entries(ABILITY_LABELS_ES) as Array<[AbilityShort, string]>).map(([id, label]) => (
                <option key={id} value={id}>Atrib. {label}</option>
              ))}
            </select>
            <select value={skillId} onChange={(e) => setSkillId(e.target.value)} className={INPUT_CLS}>
              <option value="">Solo atributo</option>
              {DND_SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input type="number" min={1} max={30} value={dc} onChange={(e) => setDc(Number(e.target.value))} placeholder="CD" className={INPUT_CLS} />
            <label className="flex items-center gap-1 text-[10px] text-slate-300">
              <input type="checkbox" checked={hideDc} onChange={(e) => setHideDc(e.target.checked)} /> Ocultar CD
            </label>
          </div>

          <input value={dmNote} onChange={(e) => setDmNote(e.target.value)} placeholder="Nota del DM (opcional)..." className={`${INPUT_CLS} w-full`} />
          {err && <p className="text-[11px] text-rose-300">{err}</p>}

          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={busy} onClick={() => void review("approve_direct")} className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400">
              <Check className="h-3 w-3" /> Aprobar y entregar
            </button>
            <button type="button" disabled={busy} onClick={() => void review("require_roll")} className="inline-flex items-center gap-1 rounded bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400">
              <Dices className="h-3 w-3" /> Pedir tirada
            </button>
            <button type="button" disabled={busy} onClick={() => void review("reject")} className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/25">
              <XCircle className="h-3 w-3" /> Rechazar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function DmCraftProposalsSection(props: {
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
}) {
  const craftProposals = usePromptsStore((s) => s.craftProposals);
  const pending = craftProposals.filter((p) => p.status === "pending");

  return (
    <div className="space-y-3">
      {pending.length === 0 ? (
        <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-500">
          No hay propuestas de crafteo pendientes de los jugadores.
        </p>
      ) : (
        pending.map((p) => (
          <ProposalReviewCard key={p.id} proposal={p} onSyncAction={props.onSyncAction} />
        ))
      )}
    </div>
  );
}
