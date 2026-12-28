"use client";

import { useEffect, useState } from "react";
import { Plus, Save, X } from "lucide-react";
import {
  BUILTIN_LANGUAGES,
  RUNIC_ALPHABETS,
  type EffectTrigger,
  type EquipSlot,
  type HomebrewEntry,
  type ItemCategory,
  type ItemDefinition,
  type SelectableConditionGroups,
  type StatusEffectDefinition,
} from "@engine";
import { buildWorkshopEntry } from "./buildWorkshopEntry";
import {
  ItemExtraModifiersEditor,
  StatusTriggersEditor,
  type ItemExtraModifierDraft,
} from "./WorkshopRulesBuilder";

const LANGUAGE_TYPE_HINTS: Record<"standard" | "exotic" | "secret", string> = {
  standard: "Estándar: idioma común disponible para la mayoría de razas y trasfondos.",
  exotic: "Exótico: idioma poco frecuente (ej. Dracónico, Infernal, Celestial); suele requerir afinidad o trasfondo.",
  secret: "Secreto: jerga o código cerrado (ej. Gremial, Druídico). En campañas, solo lo ven quienes tengan acceso o el DM lo asigne.",
};

const RARITY_LABELS: ReadonlyArray<{ id: ItemDefinition["rarity"]; label: string }> = [
  { id: "comun", label: "Común" },
  { id: "poco_comun", label: "Poco común" },
  { id: "raro", label: "Raro" },
  { id: "muy_raro", label: "Muy raro" },
  { id: "legendario", label: "Legendario" },
];

type EntryTab = HomebrewEntry["kind"];

const TABS: ReadonlyArray<{ id: EntryTab; label: string }> = [
  { id: "item", label: "Objeto" },
  { id: "status_effect", label: "Estado / Visión" },
  { id: "weather", label: "Clima" },
  { id: "language", label: "Idioma" },
  { id: "background", label: "Trasfondo" },
];

const INPUT_CLS =
  "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none transition-[border-color] duration-150 focus:border-amber-500";

export function WorkshopEntryForm(props: {
  editingEntry?: HomebrewEntry | null;
  conditionGroups?: SelectableConditionGroups;
  onCancelEdit?: () => void;
  onSave: (
    entry: HomebrewEntry,
    previousEntryId?: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<EntryTab>("background");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [itemCategory, setItemCategory] = useState<ItemCategory>("magic_item");
  const [itemRarity, setItemRarity] = useState<ItemDefinition["rarity"]>("poco_comun");
  const [itemCostCopper, setItemCostCopper] = useState(5000);
  const [itemHeal, setItemHeal] = useState("");
  const [itemAcBonus, setItemAcBonus] = useState(0);
  const [itemEquipSlot, setItemEquipSlot] = useState<EquipSlot>("none");
  const [itemRequiresAttunement, setItemRequiresAttunement] = useState(false);
  const [itemDarkvisionFeet, setItemDarkvisionFeet] = useState("");
  const [itemBrightLightFeet, setItemBrightLightFeet] = useState("");
  const [itemDimLightFeet, setItemDimLightFeet] = useState("");
  const [itemExtraModifiers, setItemExtraModifiers] = useState<ItemExtraModifierDraft[]>([]);
  const [effectCategory, setEffectCategory] = useState<StatusEffectDefinition["category"]>("debuff");
  const [effectTriggers, setEffectTriggers] = useState<EffectTrigger[]>([]);
  const [visionCap, setVisionCap] = useState("");
  const [darkvisionFeet, setDarkvisionFeet] = useState("");
  const [effectAcBonus, setEffectAcBonus] = useState(0);
  const [attackDisadv, setAttackDisadv] = useState(false);
  const [weatherCap, setWeatherCap] = useState(20);
  const [weatherMoveMult, setWeatherMoveMult] = useState(1.5);
  const [langType, setLangType] = useState<"standard" | "exotic" | "secret">("secret");
  const [langScript, setLangScript] = useState("Barazhad");
  const [bgTagline, setBgTagline] = useState("");
  const [bgSkills, setBgSkills] = useState("Historia, Persuasión");
  const [bgFeatureName, setBgFeatureName] = useState("");
  const [bgFeatureDesc, setBgFeatureDesc] = useState("");
  const [bgGold, setBgGold] = useState(15);
  const [bgBonusLangs, setBgBonusLangs] = useState(1);

  useEffect(() => {
    const entry = props.editingEntry;
    if (!entry) return;
    setTab(entry.kind);
    setName(entry.data.name);
    setDescription(entry.data.description);
    setFeedback(null);

    if (entry.kind === "item") {
      setItemCategory(entry.data.category);
      setItemRarity(entry.data.rarity);
      setItemCostCopper(entry.data.baseCostCopper);
      setItemEquipSlot(entry.data.equipSlot);
      setItemRequiresAttunement(entry.data.requiresAttunement);
      const healAction = entry.data.useActions.find((a) => a.kind === "heal");
      setItemHeal(healAction && "formula" in healAction ? healAction.formula : "");
      const acMod = entry.data.passiveModifiers.find(
        (m) => m.kind === "stat_bonus" && m.target === "ac"
      );
      setItemAcBonus(acMod && "value" in acMod ? acMod.value : 0);
      const dvMod = entry.data.passiveModifiers.find(
        (m) => m.kind === "vision_sense" && m.sense === "darkvision"
      );
      setItemDarkvisionFeet(dvMod && "rangeFeet" in dvMod ? String(dvMod.rangeFeet) : "");
      const lightMod = entry.data.passiveModifiers.find((m) => m.kind === "light_source");
      setItemBrightLightFeet(
        lightMod && "brightRadiusFeet" in lightMod ? String(lightMod.brightRadiusFeet) : ""
      );
      setItemDimLightFeet(
        lightMod && "dimRadiusFeet" in lightMod ? String(lightMod.dimRadiusFeet) : ""
      );
      const extras: ItemExtraModifierDraft[] = [];
      for (const m of entry.data.passiveModifiers) {
        if (m.kind === "save_bonus") {
          extras.push({
            kind: "save_bonus",
            value: m.value,
            ...(m.ability ? { ability: m.ability } : {}),
            ...(m.againstCondition ? { againstCondition: m.againstCondition } : {}),
          });
        } else if (m.kind === "damage_trait" && (m.mode === "resistance" || m.mode === "immunity")) {
          extras.push({ kind: "damage_trait", mode: m.mode, damageType: m.damageType });
        }
      }
      setItemExtraModifiers(extras);
    } else if (entry.kind === "status_effect") {
      setEffectCategory(entry.data.category);
      setEffectTriggers(entry.data.triggers ? [...entry.data.triggers] : []);
      const cap = entry.data.modifiers.find((m) => m.kind === "vision_cap");
      setVisionCap(cap && "maxRangeFeet" in cap ? String(cap.maxRangeFeet) : "");
      const dv = entry.data.modifiers.find(
        (m) => m.kind === "vision_sense" && m.sense === "darkvision"
      );
      setDarkvisionFeet(dv && "rangeFeet" in dv ? String(dv.rangeFeet) : "");
      const ac = entry.data.modifiers.find(
        (m) => m.kind === "stat_bonus" && m.target === "ac"
      );
      setEffectAcBonus(ac && "value" in ac ? ac.value : 0);
      setAttackDisadv(
        entry.data.modifiers.some(
          (m) =>
            m.kind === "roll_modifier" &&
            m.scope === "attack" &&
            m.mode === "disadvantage"
        )
      );
    } else if (entry.kind === "weather") {
      setWeatherCap(entry.data.visionCapFeet ?? 20);
      setWeatherMoveMult(entry.data.movementCostMultiplier);
    } else if (entry.kind === "language") {
      setLangType(entry.data.type);
      setLangScript(entry.data.script);
    } else if (entry.kind === "background") {
      setBgTagline(entry.data.tagline);
      setBgSkills(entry.data.skillProficiencies.join(", "));
      setBgFeatureName(entry.data.feature.name);
      setBgFeatureDesc(entry.data.feature.description);
      setBgGold(entry.data.startingGold);
      setBgBonusLangs(entry.data.bonusLanguagesCount);
    }
  }, [props.editingEntry]);

  const submit = async () => {
    const cleanName = name.trim();
    if (!cleanName) return setFeedback("Escribe un nombre.");
    setSaving(true);
    const built = buildWorkshopEntry({
      tab, name: cleanName, description, itemCategory, itemRarity, itemCostCopper, itemHeal, itemAcBonus,
      itemEquipSlot, itemRequiresAttunement, itemDarkvisionFeet, itemBrightLightFeet,
      itemDimLightFeet, itemExtraModifiers, effectCategory, effectTriggers,
      visionCap, darkvisionFeet, effectAcBonus, attackDisadv, weatherCap, weatherMoveMult,
      langType, langScript, bgTagline, bgSkills, bgFeatureName, bgFeatureDesc, bgGold, bgBonusLangs,
    });
    const res = await props.onSave(built, props.editingEntry?.data.id);
    setSaving(false);
    if (!res.ok) return setFeedback(`Error: ${res.error}`);
    setName("");
    setDescription("");
    setItemExtraModifiers([]);
    setEffectTriggers([]);
    setFeedback(
      props.editingEntry
        ? `Actualizado "${cleanName}".`
        : `Añadido "${cleanName}" y sincronizado.`
    );
    props.onCancelEdit?.();
  };

  const isEditing = Boolean(props.editingEntry);

  return (
    <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
      {isEditing && (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs text-sky-200">
          <span>Editando: <strong>{props.editingEntry?.data.name}</strong></span>
          <button
            type="button"
            onClick={() => props.onCancelEdit?.()}
            className="inline-flex items-center gap-1 text-[11px] text-sky-100 hover:text-white"
          >
            <X className="h-3.5 w-3.5" /> Cancelar
          </button>
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id); setFeedback(null); }}
            className={`dm-btn-press rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === t.id
                ? "bg-amber-500 text-slate-950"
                : "border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/40"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div key={tab} className="dm-step-enter grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-slate-300">
          Nombre
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Navegante de las Nieblas" className={INPUT_CLS} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-300">
          Descripción
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Resumen mecánico o narrativo" className={INPUT_CLS} />
        </label>

        {tab === "item" && (
          <>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Categoría
              <select value={itemCategory} onChange={(e) => setItemCategory(e.target.value as ItemCategory)} className={INPUT_CLS}>
                <option value="magic_item">Objeto mágico</option>
                <option value="consumable">Consumible</option>
                <option value="weapon">Arma</option>
                <option value="gear">Equipo</option>
                <option value="quest">Misión</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Rareza
              <select value={itemRarity} onChange={(e) => setItemRarity(e.target.value as ItemDefinition["rarity"])} className={INPUT_CLS}>
                {RARITY_LABELS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Coste (pc)
              <input type="number" value={itemCostCopper} onChange={(e) => setItemCostCopper(Number(e.target.value))} className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Curación (ej. 2d4+2)
              <input value={itemHeal} onChange={(e) => setItemHeal(e.target.value)} placeholder="2d4+2" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Bonus CA pasivo
              <input type="number" value={itemAcBonus} onChange={(e) => setItemAcBonus(Number(e.target.value))} className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Ranura de equipo
              <select value={itemEquipSlot} onChange={(e) => setItemEquipSlot(e.target.value as EquipSlot)} className={INPUT_CLS}>
                <option value="none">Ninguna (auto)</option>
                <option value="amulet">Amuleto / Reliquia</option>
                <option value="head">Cabeza</option>
                <option value="ring_1">Anillo (cualquier ranura)</option>
                <option value="cloak">Capa</option>
                <option value="boots">Botas</option>
                <option value="main_hand">Mano principal</option>
                <option value="off_hand">Mano secundaria</option>
                <option value="armor">Armadura</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Visión Oscura (pies)
              <input type="number" min={0} value={itemDarkvisionFeet} onChange={(e) => setItemDarkvisionFeet(e.target.value)} placeholder="Ej. 60" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Luz brillante (pies)
              <input type="number" min={0} value={itemBrightLightFeet} onChange={(e) => setItemBrightLightFeet(e.target.value)} placeholder="Ej. 30" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Penumbra adicional (pies)
              <input type="number" min={0} value={itemDimLightFeet} onChange={(e) => setItemDimLightFeet(e.target.value)} placeholder="Ej. 30" className={INPUT_CLS} />
            </label>
            <label className="flex items-center gap-2 pt-2 text-xs text-slate-200 sm:col-span-2">
              <input type="checkbox" checked={itemRequiresAttunement} onChange={(e) => setItemRequiresAttunement(e.target.checked)} className="accent-purple-500" />
              Requiere sintonización (Attunement)
            </label>
            <ItemExtraModifiersEditor
              modifiers={itemExtraModifiers}
              conditionGroups={props.conditionGroups}
              onChange={setItemExtraModifiers}
            />
          </>
        )}

        {tab === "status_effect" && (
          <>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Categoría
              <select value={effectCategory} onChange={(e) => setEffectCategory(e.target.value as StatusEffectDefinition["category"])} className={INPUT_CLS}>
                <option value="debuff">Maldición / Debuff</option>
                <option value="buff">Bendición / Buff</option>
                <option value="condition">Condición</option>
                <option value="spell">Efecto de conjuro</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Límite visión (pies)
              <input type="number" value={visionCap} onChange={(e) => setVisionCap(e.target.value)} placeholder="Ej. 10" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Visión Oscura (pies)
              <input type="number" value={darkvisionFeet} onChange={(e) => setDarkvisionFeet(e.target.value)} placeholder="Ej. 60" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Modificador de CA
              <input type="number" value={effectAcBonus} onChange={(e) => setEffectAcBonus(Number(e.target.value))} className={INPUT_CLS} />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-200 sm:col-span-2">
              <input type="checkbox" checked={attackDisadv} onChange={(e) => setAttackDisadv(e.target.checked)} className="accent-amber-500" />
              Desventaja permanente en ataques (déjalo desmarcado si solo aplica al fallar una salvación de turno)
            </label>
            <StatusTriggersEditor
              triggers={effectTriggers}
              conditionGroups={props.conditionGroups}
              onChange={setEffectTriggers}
            />
          </>
        )}

        {tab === "weather" && (
          <>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Límite visión (pies)
              <input type="number" value={weatherCap} onChange={(e) => setWeatherCap(Number(e.target.value))} className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Multiplicador movimiento
              <input type="number" step="0.5" min="1" value={weatherMoveMult} onChange={(e) => setWeatherMoveMult(Number(e.target.value))} className={INPUT_CLS} />
            </label>
          </>
        )}

        {tab === "language" && (
          <>
            <div className="space-y-1.5">
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                Tipo de idioma
                <select value={langType} onChange={(e) => setLangType(e.target.value as "standard" | "exotic" | "secret")} className={INPUT_CLS}>
                  <option value="standard">Estándar</option>
                  <option value="exotic">Exótico</option>
                  <option value="secret">Secreto</option>
                </select>
              </label>
              <p className="rounded border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-400">
                {LANGUAGE_TYPE_HINTS[langType]}
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="flex flex-col gap-1 text-xs text-slate-300">
                Alfabeto rúnico
                <select value={langScript} onChange={(e) => setLangScript(e.target.value)} className={INPUT_CLS}>
                  {Object.keys(RUNIC_ALPHABETS).map((script) => (
                    <option key={script} value={script}>{script}</option>
                  ))}
                </select>
              </label>
              <div className="rounded border border-purple-500/25 bg-purple-500/5 px-2.5 py-1.5 text-[11px] text-slate-300">
                <p className="font-serif tracking-widest text-purple-200">
                  {(RUNIC_ALPHABETS[langScript] ?? []).slice(0, 10).join(" ")}
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  En Polyglot 2.0, quien conozca otro idioma con este alfabeto reconoce las runas pero no traduce el significado.
                  {" "}Idiomas que usan <strong>{langScript}</strong>:{" "}
                  {BUILTIN_LANGUAGES.filter((l) => l.script === langScript)
                    .map((l) => l.name)
                    .join(", ") || "Ninguno built-in (propio)"}.
                </p>
              </div>
            </div>
          </>
        )}

        {tab === "background" && (
          <>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Subtítulo
              <input value={bgTagline} onChange={(e) => setBgTagline(e.target.value)} placeholder="Ej. Veterano de mares oscuros" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Competencias (separadas por coma)
              <input value={bgSkills} onChange={(e) => setBgSkills(e.target.value)} placeholder="Atletismo, Percepción" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Nombre del rasgo especial
              <input value={bgFeatureName} onChange={(e) => setBgFeatureName(e.target.value)} placeholder="Ej. Paso de Puerto" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Descripción del rasgo
              <input value={bgFeatureDesc} onChange={(e) => setBgFeatureDesc(e.target.value)} placeholder="Alojamiento y rutas en puertos" className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Oro inicial (po)
              <input type="number" min={0} value={bgGold} onChange={(e) => setBgGold(Number(e.target.value))} className={INPUT_CLS} />
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Idiomas extra
              <input type="number" min={0} max={4} value={bgBonusLangs} onChange={(e) => setBgBonusLangs(Number(e.target.value))} className={INPUT_CLS} />
            </label>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-emerald-300">{feedback ?? "Validado con Zod antes de registrar."}</span>
        <div className="flex gap-2">
          {isEditing && (
            <button
              type="button"
              onClick={() => props.onCancelEdit?.()}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300"
            >
              Cancelar
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void submit()}
            className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {isEditing ? <Save className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {saving ? "Guardando..." : isEditing ? "Guardar cambios" : "Añadir al Pack"}
          </button>
        </div>
      </div>
    </div>
  );
}
