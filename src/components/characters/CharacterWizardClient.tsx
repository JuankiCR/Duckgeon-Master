"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import {
  BUILTIN_BACKGROUNDS,
  BUILTIN_ITEMS,
  BUILTIN_LANGUAGES,
  calculateArmorClass,
  countRolledAttributes,
  createInitialRollSession,
  getAbilityModifier,
  getClassSkillRule,
  getDefaultLanguagesForRace,
  getHitDieFixedAverage,
  getLevel1SpellRules,
  getProficiencyBonus,
  getRecommendedStandardArray,
  getSpellSlotsForClassLevel,
  getXpThresholdForLevel,
  type AbilityRollSessionState,
  type AbilityScores,
  type CharacterSheet,
  type LanguageDefinition,
} from "@engine";
import races from "@/data/srd/races.json";
import classes from "@/data/srd/classes.json";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import { SHARED_BACKGROUND_REGISTRY, useWorkshopStore } from "@/store/workshopStore";
import type { CampaignSummary } from "@/server/campaigns/serializers";
import { AuthForm } from "@/components/auth/AuthForm";
import { SessionHeader } from "@/components/auth/SessionHeader";
import { WizardStepIdentity } from "./wizard/WizardStepIdentity";
import { WizardStepBackground } from "./wizard/WizardStepBackground";
import { WizardStepAbilities, type StatMethod } from "./wizard/WizardStepAbilities";
import { WizardStepGear, WizardStepSpells } from "./wizard/WizardStepGearAndSpells";

export function CharacterWizardClient() {
  const params = useSearchParams();
  const initialCampaignId = params.get("campaignId")?.trim() || "";
  const editIdParam = params.get("editId")?.trim() || "";

  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);
  const packs = useWorkshopStore((s) => s.packs);
  const loadRemotePacks = useWorkshopStore((s) => s.loadRemotePacks);

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([]);
  const [creationMode, setCreationMode] = useState<"free" | "campaign">(initialCampaignId ? "campaign" : "free");
  const [selectedCampaignId, setSelectedCampaignId] = useState(initialCampaignId);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [startingLevel, setStartingLevel] = useState(1);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [raceSlug, setRaceSlug] = useState(races[0]?.slug ?? "humano");
  const [classSlug, setClassSlug] = useState(classes[0]?.slug ?? "guerrero");
  const [backgroundId, setBackgroundId] = useState(BUILTIN_BACKGROUNDS[0]!.id);
  const [classSkills, setClassSkills] = useState<string[]>([]);
  const [alignment, setAlignment] = useState("Neutral Bueno");
  const [bonusLangs, setBonusLangs] = useState<string[]>([]);
  const [statMethod, setStatMethod] = useState<StatMethod>("standard");
  const [rollSession, setRollSession] = useState<AbilityRollSessionState>(() =>
    createInitialRollSession()
  );
  const [abilities, setAbilities] = useState<AbilityScores>(() => getRecommendedStandardArray(classes[0]?.name ?? "Guerrero"));
  const [armorId, setArmorId] = useState("cuero_tachonado");
  const [shieldEquipped, setShieldEquipped] = useState(false);
  const [weaponId, setWeaponId] = useState("espada_larga");
  const [cantrips, setCantrips] = useState<string[]>([]);
  const [level1Spells, setLevel1Spells] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdMsg, setCreatedMsg] = useState<string | null>(null);

  const hydrateEconomy = useEconomyStore((s) => s.hydrateEconomy);
  const upsertCharacterSheet = useEconomyStore((s) => s.upsertCharacterSheet);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (!user) return;
    void loadRemotePacks();
    void (async () => {
      try {
        const [chRes, cpRes] = await Promise.all([authFetch("/api/characters"), authFetch("/api/campaigns")]);
        if (chRes.ok) {
          const loaded = ((await chRes.json()) as { sheets?: CharacterSheet[] }).sheets ?? [];
          hydrateEconomy({ sheets: loaded });
          if (editIdParam) {
            const target = loaded.find((s) => s.id === editIdParam);
            if (target) startEdit(target);
          }
        }
        if (cpRes.ok) setCampaigns(((await cpRes.json()) as { campaigns?: CampaignSummary[] }).campaigns ?? []);
      } catch {
        // Silencioso
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, hydrateEconomy, loadRemotePacks, editIdParam]);

  const activeCampaign = creationMode === "campaign" ? campaigns.find((c) => c.id === selectedCampaignId) : undefined;
  const availableBackgrounds = useMemo(() => {
    const all = SHARED_BACKGROUND_REGISTRY.list();
    if (!activeCampaign) return all;
    const builtinIds = new Set(BUILTIN_BACKGROUNDS.map((b) => b.id));
    const allowedCustomIds = new Set(
      packs
        .filter((pk) => activeCampaign.enabledPackIds.includes(pk.id))
        .flatMap((pk) => pk.entries.filter((e) => e.kind === "background").map((e) => e.data.id))
    );
    return all.filter((bg) => builtinIds.has(bg.id) || allowedCustomIds.has(bg.id));
  }, [activeCampaign, packs]);

  const availableBonusLanguages = useMemo<LanguageDefinition[]>(() => {
    const map = new Map<string, LanguageDefinition>();
    for (const lang of BUILTIN_LANGUAGES) {
      if (lang.type !== "secret") map.set(lang.name.toLowerCase(), lang);
    }
    const sourcePacks = activeCampaign
      ? packs.filter((pk) => activeCampaign.enabledPackIds.includes(pk.id))
      : packs;
    for (const pk of sourcePacks) {
      for (const entry of pk.entries) {
        if (entry.kind === "language") {
          map.set(entry.data.name.toLowerCase(), entry.data);
        }
      }
    }
    return Array.from(map.values());
  }, [activeCampaign, packs]);

  const selectedRace = races.find((r) => r.slug === raceSlug) ?? races[0]!;
  const selectedClass = classes.find((c) => c.slug === classSlug) ?? classes[0]!;
  const selectedBg = availableBackgrounds.find((b) => b.id === backgroundId) ?? availableBackgrounds[0] ?? BUILTIN_BACKGROUNDS[0]!;
  const classSkillRule = getClassSkillRule(selectedClass.name);
  const racialBonuses: AbilityScores = { str: selectedRace.strBonus, dex: selectedRace.dexBonus, con: selectedRace.conBonus, int: selectedRace.intBonus, wis: selectedRace.wisBonus, cha: selectedRace.chaBonus };
  const finalAbilities: AbilityScores = { str: abilities.str + racialBonuses.str, dex: abilities.dex + racialBonuses.dex, con: abilities.con + racialBonuses.con, int: abilities.int + racialBonuses.int, wis: abilities.wis + racialBonuses.wis, cha: abilities.cha + racialBonuses.cha };
  const spellRules = getLevel1SpellRules(selectedClass.name, finalAbilities);
  const stepLabels = spellRules.isSpellcaster ? ["Identidad", "Trasfondo", "Atributos", "Equipo", "Conjuros", "Resumen"] : ["Identidad", "Trasfondo", "Atributos", "Equipo", "Resumen"];
  const totalSteps = stepLabels.length;
  const safeStep = Math.min(step, totalSteps);
  const defaultLangs = selectedRace.languages?.length ? selectedRace.languages : getDefaultLanguagesForRace(selectedRace.name);
  const bonusLangsAllowed = (selectedRace.name.toLowerCase().includes("humano") ? 1 : 0) + selectedBg.bonusLanguagesCount;
  const armorDef = BUILTIN_ITEMS.find((i) => i.id === armorId);
  const weaponDef = BUILTIN_ITEMS.find((i) => i.id === weaponId);
  const isTwoHandedWeapon = Boolean(weaponDef?.weaponSpec?.twoHanded);
  const effectiveShield = !isTwoHandedWeapon && shieldEquipped;
  const effectiveAc = calculateArmorClass({ abilities: finalAbilities, armorBaseAc: armorDef?.armorSpec?.baseAc ?? null, armorDexCap: armorDef?.armorSpec?.dexCap ?? null, shieldEquipped: effectiveShield });
  const conMod = getAbilityModifier(finalAbilities.con);
  const lvl1Hp = Math.max(1, selectedClass.hitDie + conMod);
  const extraHpPerLevel = Math.max(1, getHitDieFixedAverage(selectedClass.hitDie) + conMod);
  const startingHp = lvl1Hp + (startingLevel - 1) * extraHpPerLevel;
  const startingXp = getXpThresholdForLevel(startingLevel);
  const initMod = getAbilityModifier(finalAbilities.dex);

  const toggle = (list: string[], setter: (v: string[]) => void, item: string, max: number) =>
    list.includes(item) ? setter(list.filter((x) => x !== item)) : list.length < max ? setter([...list, item]) : undefined;

  const validateStep = (s: number): string | null => {
    if (s === 1 && name.trim().length < 2) return "Escribe un nombre de al menos 2 caracteres.";
    if (s === 2) {
      if (classSkills.length < classSkillRule.count) return `Elige ${classSkillRule.count} competencia(s) de ${selectedClass.name}.`;
      if (bonusLangs.length < bonusLangsAllowed) return `Elige ${bonusLangsAllowed} idioma(s) adicional(es).`;
    }
    if (s === 3) {
      if (statMethod === "roll" && countRolledAttributes(rollSession) < 6) {
        return "Completa las tiradas de los 6 atributos antes de continuar.";
      }
      if (statMethod === "pointbuy") {
        const used = [abilities.str, abilities.dex, abilities.con, abilities.int, abilities.wis, abilities.cha].reduce((sum, v) => sum + ({ 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 }[v] ?? 99), 0);
        if (used !== 27) return `En Compra de Puntos debes repartir los 27 puntos exactos (llevas ${used}/27).`;
      }
    }
    return null;
  };

  const handleSave = async () => {
    const err1 = validateStep(1) ?? validateStep(2) ?? validateStep(3);
    if (err1) return setError(err1);
    setSaving(true);
    setError(null);
    setCreatedMsg(null);
    const id = editingId ?? `char-${Date.now().toString(36)}`;
    const inventory: CharacterSheet["inventory"] = [
      { instanceId: `${id}-wpn`, definitionId: weaponId, quantity: 1, equippedSlot: "main_hand", attuned: false },
      { instanceId: `${id}-pot`, definitionId: "pocion_curacion", quantity: 1, attuned: false },
    ];
    if (armorId) inventory.push({ instanceId: `${id}-arm`, definitionId: armorId, quantity: 1, equippedSlot: "armor", attuned: false });
    if (effectiveShield) inventory.push({ instanceId: `${id}-shd`, definitionId: "escudo_comun", quantity: 1, equippedSlot: "off_hand", attuned: false });

    const campaignIdToUse = creationMode === "campaign" && selectedCampaignId ? selectedCampaignId : undefined;
    const draft: CharacterSheet = {
      id, userId: user?.id ?? "", campaignId: campaignIdToUse, name: name.trim(), avatarUrl: avatarUrl || undefined,
      race: selectedRace.name, characterClass: selectedClass.name, background: selectedBg.name, backgroundId: selectedBg.id,
      alignment, skillProficiencies: selectedBg.skillProficiencies, classSkillProficiencies: classSkills,
      selectedSpells: [...cantrips, ...level1Spells],
      backgroundGearNotes: selectedBg.startingEquipment.map((i) => `${i.quantity}x ${i.name}`),
      level: startingLevel, xp: startingXp, abilities: finalAbilities, maxHp: startingHp, currentHp: startingHp, tempHp: 0,
      baseSpeedFeet: selectedRace.speed, hitDice: { face: selectedClass.hitDie, total: startingLevel, available: startingLevel },
      spellSlots: (() => {
        const scaled = getSpellSlotsForClassLevel(selectedClass.name, startingLevel);
        if (scaled.length > 0) return scaled;
        return spellRules.isSpellcaster ? [{ level: 1, total: spellRules.level1Slots, used: 0 }] : [];
      })(),
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: Array.from(new Set([...defaultLangs, ...bonusLangs.slice(0, bonusLangsAllowed)])),
      activeEffectIds: selectedRace.traitsSummary.toLowerCase().includes("oscuridad") ? ["vision_en_la_oscuridad_60"] : [],
      mortalityState: "alive", deathSaves: { successes: 0, failures: 0 }, sheetLocked: false,
      wallet: { pc: 0, pp: 0, pe: 0, po: selectedBg.startingGold, ppt: 0 }, inventory,
    };

    try {
      const res = editingId
        ? await authFetch(`/api/characters/${editingId}`, { method: "PATCH", body: JSON.stringify({ sheet: draft }) })
        : await authFetch("/api/characters", { method: "POST", body: JSON.stringify({ campaignId: campaignIdToUse, sheet: draft }) });
      const json = (await res.json()) as { sheet?: CharacterSheet; error?: string };
      if (!res.ok || !json.sheet) throw new Error(json.error || "No se pudo guardar.");
      upsertCharacterSheet(json.sheet);
      setCreatedMsg(editingId ? `Personaje "${json.sheet.name}" actualizado.` : `Personaje "${json.sheet.name}" creado${campaignIdToUse ? " y token añadido al mapa" : ""}.`);
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error guardando personaje.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (ch: CharacterSheet) => {
    setEditingId(ch.id);
    setName(ch.name);
    setStartingLevel(Math.max(1, Math.min(20, ch.level || 1)));
    setAvatarUrl(ch.avatarUrl ?? "");
    setCreationMode(ch.campaignId ? "campaign" : "free");
    setSelectedCampaignId(ch.campaignId ?? "");
    const r = races.find((x) => x.name === ch.race);
    const c = classes.find((x) => x.name === ch.characterClass);
    if (r) setRaceSlug(r.slug);
    if (c) setClassSlug(c.slug);
    setBackgroundId(ch.backgroundId ?? availableBackgrounds.find((b) => b.name === ch.background)?.id ?? "acolito");
    setClassSkills(ch.classSkillProficiencies ?? []);
    setAlignment(ch.alignment ?? "Neutral Bueno");
    setShieldEquipped(ch.inventory.some((i) => i.definitionId === "escudo_comun" || i.definitionId === "escudo_guardian_1"));
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!initialized) return <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">Verificando sesión...</main>;
  if (!user) return <main className="flex min-h-screen items-center justify-center px-6 py-12"><AuthForm /></main>;

  return (
    <div className="min-h-screen bg-[#0c1017]">
      <SessionHeader />
      <main className="dm-page-enter mx-auto max-w-6xl space-y-6 px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href={selectedCampaignId ? `/campaigns/${selectedCampaignId}` : "/characters"} className="mb-1 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300"><ArrowLeft className="h-3.5 w-3.5" /> {selectedCampaignId ? "Volver al Lobby" : "Volver a Mis Personajes"}</Link>
            <h1 className="text-2xl font-bold text-white">{editingId ? `Editando: ${name}` : "Creador de Personajes"}</h1>
          </div>
          {selectedCampaignId && <Link href={`/vtt?campaignId=${selectedCampaignId}`} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950">Ir a la Mesa VTT <ArrowRight className="h-3.5 w-3.5" /></Link>}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_270px]">
          <section className="space-y-4 rounded-2xl border border-slate-800 bg-[#131a24] p-5">
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {stepLabels.map((label, idx) => (
                  <button key={label} type="button" onClick={() => { setError(null); setStep(idx + 1); }} className={`dm-btn-press rounded-lg px-2.5 py-1.5 font-medium ${safeStep === idx + 1 ? "bg-amber-500 text-slate-950" : "bg-slate-900 text-slate-400 hover:text-white"}`}>{idx + 1}. {label}</button>
                ))}
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-amber-500 transition-[width] duration-300" style={{ width: `${(safeStep / totalSteps) * 100}%` }} /></div>
            </div>

            {error && <p key={error} className="dm-error-shake rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}

            <div key={safeStep} className="dm-step-enter">
              {safeStep === 1 && <WizardStepIdentity name={name} onNameChange={setName} level={startingLevel} onLevelChange={setStartingLevel} avatarUrl={avatarUrl} onAvatarChange={setAvatarUrl} creationMode={creationMode} onModeChange={setCreationMode} campaigns={campaigns} selectedCampaignId={selectedCampaignId} onSelectCampaign={setSelectedCampaignId} onJoinedCampaign={(c) => { setCampaigns((prev) => [c, ...prev.filter((x) => x.id !== c.id)]); setSelectedCampaignId(c.id); }} races={races} selectedRaceSlug={raceSlug} onSelectRace={setRaceSlug} classes={classes} selectedClassSlug={classSlug} onSelectClass={(slug) => { setClassSlug(slug); setClassSkills([]); setCantrips([]); setLevel1Spells([]); }} />}
              {safeStep === 2 && <WizardStepBackground backgrounds={availableBackgrounds} selectedBackgroundId={selectedBg.id} onSelectBackground={(id) => { setBackgroundId(id); setClassSkills([]); }} className={selectedClass.name} classSkillRule={classSkillRule} selectedClassSkills={classSkills} onToggleClassSkill={(s) => toggle(classSkills, setClassSkills, s, classSkillRule.count)} alignment={alignment} onSelectAlignment={setAlignment} defaultLanguages={defaultLangs} bonusLanguagesAllowed={bonusLangsAllowed} selectedBonusLanguages={bonusLangs} onToggleBonusLanguage={(l) => toggle(bonusLangs, setBonusLangs, l, bonusLangsAllowed)} bonusLanguageOptions={availableBonusLanguages} />}
              {safeStep === 3 && <WizardStepAbilities className={selectedClass.name} abilities={abilities} racialBonuses={racialBonuses} method={statMethod} rollSession={rollSession} onMethodChange={setStatMethod} onRollSessionChange={setRollSession} onChangeAbilities={setAbilities} />}
              {safeStep === 4 && <WizardStepGear background={selectedBg} selectedArmorId={armorId} onSelectArmor={setArmorId} shieldEquipped={effectiveShield} onToggleShield={() => setShieldEquipped((v) => !v)} selectedWeaponId={weaponId} onSelectWeapon={(nextId) => { setWeaponId(nextId); if (BUILTIN_ITEMS.find((i) => i.id === nextId)?.weaponSpec?.twoHanded) setShieldEquipped(false); }} effectiveAc={effectiveAc} />}
              {spellRules.isSpellcaster && safeStep === 5 && <WizardStepSpells className={selectedClass.name} spellRules={spellRules} selectedCantrips={cantrips} selectedLevel1={level1Spells} onToggleCantrip={(s) => toggle(cantrips, setCantrips, s, spellRules.cantripsKnown)} onToggleLevel1={(s) => toggle(level1Spells, setLevel1Spells, s, spellRules.level1Count)} />}
              {safeStep === totalSteps && (
                <div className="space-y-3 text-xs text-slate-300">
                  <p className="text-sm font-semibold text-white">{name.trim() || "Sin nombre"} — {selectedRace.name} {selectedClass.name}</p>
                  <p>Trasfondo: <strong className="text-amber-300">{selectedBg.name}</strong> ({selectedBg.feature.name}) · Alineamiento: <strong className="text-sky-300">{alignment}</strong></p>
                  <p>Habilidades: <span className="text-emerald-300">{Array.from(new Set([...selectedBg.skillProficiencies, ...classSkills])).join(", ") || "—"}</span></p>
                  <button type="button" disabled={saving} onClick={() => void handleSave()} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2.5 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"><Sparkles className="h-4 w-4" /> {saving ? "Guardando..." : editingId ? "Guardar cambios" : "Guardar Personaje"}</button>
                  {createdMsg && (
                    <div className="flex flex-wrap items-center gap-3 text-emerald-300">
                      <span>{createdMsg}</span>
                      <Link href="/characters" className="underline hover:text-amber-300">Ver Mis Personajes</Link>
                      {selectedCampaignId && <Link href={`/campaigns/${selectedCampaignId}`} className="underline hover:text-amber-300">Volver al Lobby</Link>}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 pt-3">
              <button type="button" disabled={safeStep === 1} onClick={() => { setError(null); setStep((s) => Math.max(1, s - 1)); }} className="dm-btn-press rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-40">Anterior</button>
              <button type="button" disabled={safeStep === totalSteps} onClick={() => { const err = validateStep(safeStep); if (err) return setError(err); setError(null); setStep((s) => Math.min(totalSteps, s + 1)); }} className="dm-btn-press rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-40">Siguiente</button>
            </div>
          </section>

          <aside className="h-fit space-y-3 rounded-2xl border border-slate-800 bg-[#131a24] p-4 text-xs">
            <h2 className="font-semibold tracking-wide text-amber-300 uppercase">Vista previa</h2>
            <div className="flex items-center gap-3">
              {avatarUrl && <img src={avatarUrl} alt={name} className="h-11 w-11 rounded-full object-cover ring-1 ring-white/10" />}
              <div><p className="text-base font-bold text-white">{name.trim() || "Sin nombre"}</p><p className="text-slate-400">{selectedRace.name} · {selectedClass.name} Nv.{startingLevel}</p></div>
            </div>
            <div className="grid grid-cols-2 gap-2 tabular-nums">
              <div className="rounded-lg bg-slate-950 p-2 text-center"><span className="block text-[10px] text-slate-500">PG</span><strong className="text-lg text-emerald-300">{startingHp}</strong></div>
              <div className="rounded-lg bg-slate-950 p-2 text-center"><span className="block text-[10px] text-slate-500">CA</span><strong className="text-lg text-sky-300">{effectiveAc}</strong></div>
              <div className="rounded-lg bg-slate-950 p-2 text-center"><span className="block text-[10px] text-slate-500">Iniciativa</span><strong className="text-sm text-white">{initMod >= 0 ? `+${initMod}` : initMod}</strong></div>
              <div className="rounded-lg bg-slate-950 p-2 text-center"><span className="block text-[10px] text-slate-500">Comp.</span><strong className="text-sm text-amber-300">+{getProficiencyBonus(startingLevel)}</strong></div>
            </div>
            <p className="text-[11px] text-slate-400">{selectedBg.name} · {selectedBg.startingGold} po · Vel. {selectedRace.speed} pies</p>
          </aside>
        </div>
      </main>
    </div>
  );
}
