"use client";

import { useMemo, useState } from "react";
import { Backpack, Shield, Sparkles, Swords } from "lucide-react";
import {
  BUILTIN_ITEMS,
  type BackgroundDefinition,
  type Level1SpellRules,
} from "@engine";
import spellsData from "@/data/srd/spells.json";

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function WizardStepGear({
  background,
  selectedArmorId,
  onSelectArmor,
  shieldEquipped,
  onToggleShield,
  selectedWeaponId,
  onSelectWeapon,
  effectiveAc,
}: {
  background: BackgroundDefinition | undefined;
  selectedArmorId: string;
  onSelectArmor: (id: string) => void;
  shieldEquipped: boolean;
  onToggleShield: () => void;
  selectedWeaponId: string;
  onSelectWeapon: (id: string) => void;
  effectiveAc: number;
}) {
  const armors = BUILTIN_ITEMS.filter((i) => i.category === "armor");
  const weapons = BUILTIN_ITEMS.filter((i) => i.category === "weapon");
  const selectedWeapon = weapons.find((w) => w.id === selectedWeaponId);
  const isTwoHanded = Boolean(selectedWeapon?.weaponSpec?.twoHanded);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="flex items-center gap-1 font-semibold text-white">
            <Shield className="h-3.5 w-3.5 text-sky-400" /> Armadura inicial
          </span>
          <select
            value={selectedArmorId}
            onChange={(e) => onSelectArmor(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">Sin armadura (10 + DES)</option>
            {armors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} (CA {a.armorSpec?.baseAc})
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="flex items-center gap-1 font-semibold text-white">
            <Swords className="h-3.5 w-3.5 text-amber-400" /> Arma principal
          </span>
          <select
            value={selectedWeaponId}
            onChange={(e) => onSelectWeapon(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            {weapons.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.weaponSpec?.damageFormula} {w.weaponSpec?.damageType}
                {w.weaponSpec?.twoHanded ? " · 2 manos" : ""})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className={`flex items-center gap-2 ${isTwoHanded ? "cursor-not-allowed text-slate-500" : "text-slate-200"}`}>
            <input
              type="checkbox"
              disabled={isTwoHanded}
              checked={!isTwoHanded && shieldEquipped}
              onChange={onToggleShield}
              className="accent-amber-500"
            />
            Llevar escudo común (+2 CA, sin bono mágico)
          </label>
          <span className="tabular-nums text-sky-300">
            CA resultante: <strong>{effectiveAc}</strong>
          </span>
        </div>
        {isTwoHanded && (
          <p className="text-[11px] text-amber-300">
            {selectedWeapon?.name} requiere dos manos y no puede usarse al mismo tiempo que un escudo.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
        <h4 className="flex items-center gap-1.5 font-semibold text-amber-200">
          <Backpack className="h-3.5 w-3.5" />
          Equipo y oro de trasfondo ({background?.name ?? "Base"})
        </h4>
        <p className="mt-1 text-slate-300">
          Oro inicial: <strong className="tabular-nums text-amber-300">{background?.startingGold ?? 10} po</strong> · Poción de curación (1x)
        </p>
        {background && background.startingEquipment.length > 0 && (
          <ul className="mt-2 grid gap-1 text-[11px] text-slate-400 sm:grid-cols-2">
            {background.startingEquipment.map((item) => (
              <li key={item.name}>• {item.quantity}x {item.name}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function WizardStepSpells({
  className,
  spellRules,
  selectedCantrips,
  selectedLevel1,
  onToggleCantrip,
  onToggleLevel1,
}: {
  className: string;
  spellRules: Level1SpellRules;
  selectedCantrips: readonly string[];
  selectedLevel1: readonly string[];
  onToggleCantrip: (name: string) => void;
  onToggleLevel1: (name: string) => void;
}) {
  const [search, setSearch] = useState("");
  const target = norm(className);
  const q = norm(search);

  const { cantrips, level1 } = useMemo(() => {
    const matchClass = (classes: readonly string[]) =>
      classes.length === 0 || classes.some((c) => norm(c) === target);
    const matchQuery = (name: string) => !q || norm(name).includes(q);
    return {
      cantrips: spellsData.filter((s) => s.level === 0 && matchClass(s.classes) && matchQuery(s.name)),
      level1: spellsData.filter((s) => s.level === 1 && matchClass(s.classes) && matchQuery(s.name)),
    };
  }, [target, q]);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-purple-200">
          <Sparkles className="h-3.5 w-3.5" />
          Conjuros de {className} (Nv. 1 · {spellRules.level1Slots} espacio(s))
        </span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar conjuro..."
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-white outline-none focus:border-purple-400"
        />
      </div>

      <section className="space-y-2">
        <p className="tabular-nums text-slate-300">
          Trucos (Nv. 0): <strong>{selectedCantrips.length}/{spellRules.cantripsKnown}</strong>
        </p>
        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {cantrips.map((s) => {
            const active = selectedCantrips.includes(s.name);
            const disabled = !active && selectedCantrips.length >= spellRules.cantripsKnown;
            return (
              <button
                key={s.slug}
                type="button"
                disabled={disabled}
                onClick={() => onToggleCantrip(s.name)}
                className={`dm-btn-press rounded-full border px-2.5 py-1 text-[11px] ${
                  active
                    ? "border-purple-400 bg-purple-500/25 text-purple-100"
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:border-purple-500/50 disabled:opacity-35"
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <p className="tabular-nums text-slate-300">
          Conjuros Nv. 1: <strong>{selectedLevel1.length}/{spellRules.level1Count}</strong>
        </p>
        <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {level1.map((s) => {
            const active = selectedLevel1.includes(s.name);
            const disabled = !active && selectedLevel1.length >= spellRules.level1Count;
            return (
              <button
                key={s.slug}
                type="button"
                disabled={disabled}
                onClick={() => onToggleLevel1(s.name)}
                className={`dm-btn-press rounded-full border px-2.5 py-1 text-[11px] ${
                  active
                    ? "border-sky-400 bg-sky-500/25 text-sky-100"
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-500/50 disabled:opacity-35"
                }`}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
