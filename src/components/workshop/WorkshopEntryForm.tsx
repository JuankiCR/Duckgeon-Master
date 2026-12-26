"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { RUNIC_ALPHABETS, type EquipSlot, type HomebrewEntry, type ItemCategory } from "@engine";
import { buildWorkshopEntry } from "./buildWorkshopEntry";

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
  onAdd: (entry: HomebrewEntry) => { ok: true } | { ok: false; error: string };
}) {
  const [tab, setTab] = useState<EntryTab>("background");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [itemCategory, setItemCategory] = useState<ItemCategory>("magic_item");
  const [itemCostCopper, setItemCostCopper] = useState(5000);
  const [itemHeal, setItemHeal] = useState("");
  const [itemAcBonus, setItemAcBonus] = useState(0);
  const [itemEquipSlot, setItemEquipSlot] = useState<EquipSlot>("none");
  const [itemRequiresAttunement, setItemRequiresAttunement] = useState(false);
  const [itemDarkvisionFeet, setItemDarkvisionFeet] = useState("");
  const [itemBrightLightFeet, setItemBrightLightFeet] = useState("");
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

  const submit = () => {
    const cleanName = name.trim();
    if (!cleanName) return setFeedback("Escribe un nombre.");
    const res = props.onAdd(
      buildWorkshopEntry({
        tab, name: cleanName, description, itemCategory, itemCostCopper, itemHeal, itemAcBonus,
        itemEquipSlot, itemRequiresAttunement, itemDarkvisionFeet, itemBrightLightFeet,
        visionCap, darkvisionFeet, effectAcBonus, attackDisadv, weatherCap, weatherMoveMult,
        langType, langScript, bgTagline, bgSkills, bgFeatureName, bgFeatureDesc, bgGold, bgBonusLangs,
      })
    );
    if (!res.ok) return setFeedback(`Error: ${res.error}`);
    setName("");
    setDescription("");
    setFeedback(`Añadido "${cleanName}" y sincronizado con el Creador/VTT.`);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#131a24] p-4">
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
                <option value="ring">Anillo</option>
                <option value="cloak">Capa</option>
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
            <label className="flex items-center gap-2 pt-5 text-xs text-slate-200">
              <input type="checkbox" checked={itemRequiresAttunement} onChange={(e) => setItemRequiresAttunement(e.target.checked)} className="accent-purple-500" />
              Requiere sintonización (Attunement)
            </label>
          </>
        )}

        {tab === "status_effect" && (
          <>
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
            <label className="flex items-center gap-2 pt-5 text-xs text-slate-200">
              <input type="checkbox" checked={attackDisadv} onChange={(e) => setAttackDisadv(e.target.checked)} className="accent-amber-500" />
              Desventaja en ataques
            </label>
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
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Tipo de idioma
              <select value={langType} onChange={(e) => setLangType(e.target.value as "standard" | "exotic" | "secret")} className={INPUT_CLS}>
                <option value="standard">Estándar</option>
                <option value="exotic">Exótico</option>
                <option value="secret">Secreto</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-300">
              Alfabeto rúnico
              <select value={langScript} onChange={(e) => setLangScript(e.target.value)} className={INPUT_CLS}>
                {Object.keys(RUNIC_ALPHABETS).map((script) => (
                  <option key={script} value={script}>{script}</option>
                ))}
              </select>
            </label>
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
        <button type="button" onClick={submit} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400">
          <Plus className="h-3.5 w-3.5" /> Añadir al Pack
        </button>
      </div>
    </div>
  );
}
