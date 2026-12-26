import { describe, expect, it } from "vitest";
import {
  applyHomebrewPackToRegistries,
  applyShortRest,
  calculateLineOfSight,
  cellKey,
  consumeTurnMovement,
  consumeTurnResource,
  createDefaultEngineRegistries,
  createDefaultItemRegistry,
  createDefaultLanguageRegistry,
  createDefaultTerrainRegistry,
  createGridGeometry,
  createLootableCorpseChest,
  createMemorialEntry,
  createStarterCrimsonCryptPack,
  createTurnEconomy,
  deriveEffectiveCharacterStats,
  evaluateDialogueChoice,
  executeChestLoot,
  executeShopPurchase,
  findPath,
  projectActorIdentityForViewer,
  projectMessageForRecipient,
  resolveAoeEffect,
  resolveAttack,
  revealIdentityToAll,
  unlockChest,
  walletToCopper,
  type ActorIdentityRecord,
  type CharacterSheet,
  type Chest,
  type Shop,
} from "@/engine";

function makeRng(values: number[]) {
  let idx = 0;
  return () => {
    const v = values[idx % values.length]!;
    idx += 1;
    return v;
  };
}

function makeElara(): CharacterSheet {
  return {
    id: "pc-elara",
    userId: "user-elara",
    campaignId: "camp-ojo-carmesi",
    name: "Elara",
    race: "Elfo",
    characterClass: "Explorador",
    background: "Forastero",
    level: 3,
    xp: 900,
    abilities: { str: 10, dex: 16, con: 14, int: 12, wis: 15, cha: 10 },
    maxHp: 24,
    currentHp: 24,
    tempHp: 0,
    baseSpeedFeet: 30,
    hitDice: { face: 10, total: 3, available: 3 },
    spellSlots: [{ level: 1, total: 3, used: 0 }],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común", "Élfico", "Dracónico"],
    activeEffectIds: ["vision_en_la_oscuridad_60"],
    mortalityState: "alive",
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 100, ppt: 0 }, // 10,000 pc
    inventory: [
      {
        instanceId: "el-bow",
        definitionId: "arco_corto",
        quantity: 1,
        equippedSlot: "main_hand",
        attuned: false,
      },
      {
        instanceId: "el-arm",
        definitionId: "cuero_tachonado",
        quantity: 1,
        equippedSlot: "armor",
        attuned: false,
      },
    ],
  };
}

function makeBorin(): CharacterSheet {
  return {
    id: "pc-borin",
    userId: "user-borin",
    campaignId: "camp-ojo-carmesi",
    name: "Borin",
    race: "Humano",
    characterClass: "Guerrero",
    background: "Soldado",
    level: 3,
    xp: 900,
    abilities: { str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 10 },
    maxHp: 30,
    currentHp: 30,
    tempHp: 0,
    baseSpeedFeet: 30,
    hitDice: { face: 10, total: 3, available: 3 },
    spellSlots: [],
    senses: [{ type: "normal", rangeFeet: 120 }],
    knownLanguages: ["Común", "Enano"],
    activeEffectIds: [],
    mortalityState: "alive",
    deathSaves: { successes: 0, failures: 0 },
    sheetLocked: false,
    wallet: { pc: 0, pp: 0, pe: 0, po: 100, ppt: 0 },
    inventory: [
      {
        instanceId: "bo-gafas",
        definitionId: "gafas_noche",
        quantity: 1,
        equippedSlot: "head",
        attuned: false,
      },
      {
        instanceId: "bo-espada",
        definitionId: "espada_larga",
        quantity: 1,
        equippedSlot: "main_hand",
        attuned: false,
      },
    ],
  };
}

describe("E2E One-Shot: La Cripta del Ojo Carmesí", () => {
  it("ejecuta las 4 escenas integrando economía, Zero-Leak, hex/cuadrada, combate, permamuerte y homebrew", () => {
    const items = createDefaultItemRegistry();
    const engine = createDefaultEngineRegistries();
    const languages = createDefaultLanguageRegistry();
    const terrain = createDefaultTerrainRegistry();

    let elara = makeElara();
    let borin = makeBorin();

    // ── ESCENA 1: Taberna del Jabalí Tuerto ──────────────────────────────────
    const gromShop: Shop = {
      id: "shop-grom",
      campaignId: "camp-ojo-carmesi",
      name: "Taberna del Jabalí Tuerto",
      buyMultiplier: 1,
      sellMultiplier: 0.5,
      stock: [{ definitionId: "pocion_curacion", quantity: 3 }],
    };

    const purchase = executeShopPurchase({
      sheet: borin,
      shop: gromShop,
      definitionId: "pocion_curacion",
      quantity: 1,
      itemRegistry: items,
    });
    expect(purchase.ok).toBe(true);
    if (!purchase.ok) return;
    borin = purchase.sheet;
    expect(walletToCopper(borin.wallet)).toBe(10000 - 5000);
    expect(purchase.shop.stock[0]?.quantity).toBe(2);
    expect(purchase.ledgerEntry.copperDelta).toBe(-5000);

    // Diálogo con Persuasión exitosa que otorga pista
    const dialogueOutcome = evaluateDialogueChoice({
      choice: {
        id: "persuadir-grom",
        label: "¿Dónde se esconden los cultistas?",
        nextNodeId: "pista-bosque",
        skillCheck: { skill: "Persuasión", dc: 12, failureNodeId: "rechazo" },
        consequences: [
          { kind: "unlock_quest", questId: "q-relicario" },
          { kind: "grant_clue", questId: "q-relicario", clueId: "clue-sendero" },
        ],
      },
      skillBonus: 4,
      rng: makeRng([0.7]), // natural 15 + 4 = 19 >= 12
    });
    expect(dialogueOutcome.checkResult?.success).toBe(true);
    expect(dialogueOutcome.triggeredConsequences).toHaveLength(2);

    // Mensaje secreto de Grom en Enano (Zero-Leak)
    const dwarfSecret = "La entrada oculta está bajo el roble partido";
    const msgForBorin = projectMessageForRecipient({
      rawText: dwarfSecret,
      language: "Enano",
      recipientRole: "player",
      recipientKnownLanguages: borin.knownLanguages,
      registry: languages,
    });
    const msgForElara = projectMessageForRecipient({
      rawText: dwarfSecret,
      language: "Enano",
      recipientRole: "player",
      recipientKnownLanguages: elara.knownLanguages,
      registry: languages,
    });
    expect(msgForBorin.understands).toBe(true);
    expect(msgForBorin.renderedText).toBe(dwarfSecret);
    expect(msgForElara.understands).toBe(false);
    expect(msgForElara.renderedText).not.toContain("roble");

    // Identidad oculta de Malakor (Zero-Leak)
    let malakorIdentity: ActorIdentityRecord = {
      entityId: "npc-malakor",
      campaignId: "camp-ojo-carmesi",
      publicProfile: {
        displayName: "Figura Encapuchada",
        title: "Desconocido",
        disposition: "mysterious",
      },
      trueProfile: {
        trueName: "Malakor el Nigromante",
        role: "Cultista Líder",
        faction: "Ojo Carmesí",
        disposition: "hostile",
        secretNotes: "Usa niebla mágica en fase 2.",
      },
      revealedToAll: false,
      revealedToUserIds: [],
    };

    const playerViewHidden = projectActorIdentityForViewer({
      record: malakorIdentity,
      viewerRole: "player",
      viewerUserId: borin.userId,
    });
    expect(playerViewHidden.displayName).toBe("Figura Encapuchada");
    expect(playerViewHidden.trueName).toBeUndefined();
    expect(playerViewHidden.secretNotes).toBeUndefined();

    const dmView = projectActorIdentityForViewer({
      record: malakorIdentity,
      viewerRole: "dm",
    });
    expect(dmView.trueName).toBe("Malakor el Nigromante");

    // ── ESCENA 2: Sendero de los Susurros (Hex + Oscuridad + Niebla) ─────────
    const hexGeo = createGridGeometry({
      gridType: "hex",
      hexOrientation: "pointy",
      squareDiagonalRule: "5e_standard",
    });
    const forestTiles: Record<string, string> = {
      [cellKey({ q: 2, r: 2 })]: "wall",
      [cellKey({ q: 2, r: 3 })]: "mud",
    };

    const humanNoAttune = deriveEffectiveCharacterStats(borin, items, engine, {
      lighting: "darkness",
    });
    expect(humanNoAttune.effectiveVision.effectiveRangeFeet).toBe(0);

    // Sintonizar Gafas de la noche activa Darkvision 60 pies
    const borinAttuned: CharacterSheet = {
      ...borin,
      inventory: borin.inventory.map((i) =>
        i.definitionId === "gafas_noche" ? { ...i, attuned: true } : i
      ),
    };
    const humanAttuned = deriveEffectiveCharacterStats(
      borinAttuned,
      items,
      engine,
      { lighting: "darkness" }
    );
    expect(humanAttuned.effectiveVision.effectiveRangeFeet).toBe(60);

    // Elfo con darkvision vs Niebla Densa (cap 15 pies) vs Cegado (0 pies)
    const elfDark = calculateLineOfSight({
      geometry: hexGeo,
      origin: { q: 4, r: 4 },
      cols: 12,
      rows: 12,
      tiles: forestTiles,
      terrainRegistry: terrain,
      baseSenses: elara.senses,
      activeEffects: [engine.statusEffects.getOrThrow("vision_en_la_oscuridad_60")],
      environment: { lighting: "darkness" },
    });
    expect(elfDark.vision.effectiveRangeFeet).toBe(60);

    const elfFog = calculateLineOfSight({
      geometry: hexGeo,
      origin: { q: 4, r: 4 },
      cols: 12,
      rows: 12,
      tiles: forestTiles,
      terrainRegistry: terrain,
      baseSenses: elara.senses,
      activeEffects: [engine.statusEffects.getOrThrow("vision_en_la_oscuridad_60")],
      environment: {
        lighting: "darkness",
        weather: engine.weathers.getOrThrow("niebla_densa"),
      },
    });
    expect(elfFog.vision.effectiveRangeFeet).toBe(15);

    const elfBlind = calculateLineOfSight({
      geometry: hexGeo,
      origin: { q: 4, r: 4 },
      cols: 12,
      rows: 12,
      tiles: forestTiles,
      terrainRegistry: terrain,
      baseSenses: elara.senses,
      activeEffects: [
        engine.statusEffects.getOrThrow("vision_en_la_oscuridad_60"),
        engine.statusEffects.getOrThrow("cegado"),
      ],
      environment: { lighting: "bright" },
    });
    expect(elfBlind.vision.effectiveRangeFeet).toBe(0);

    // Pathfinding hex detectando ataque de oportunidad de Goblin emboscado
    const pathRes = findPath({
      geometry: hexGeo,
      cols: 10,
      rows: 10,
      tiles: forestTiles,
      terrainRegistry: terrain,
      start: { q: 1, r: 2 },
      goal: { q: 4, r: 2 },
      hostileThreatZones: [
        { tokenId: "goblin-1", coord: { q: 1, r: 3 }, reachFeet: 5 },
      ],
    });
    expect(pathRes.reachable).toBe(true);
    expect(pathRes.opportunityAttackThreats.length).toBeGreaterThanOrEqual(1);
    expect(pathRes.opportunityAttackThreats[0]?.fromTokenId).toBe("goblin-1");

    // Cofre de la Carreta Saqueada (anti-duplicación)
    const cartChest: Chest = {
      id: "chest-carreta",
      campaignId: "camp-ojo-carmesi",
      sceneId: "scene-bosque",
      title: "Carreta Saqueada",
      isLocked: true,
      lockDc: 12,
      isOpened: false,
      copper: 1500, // 15 po (ágata)
      items: [{ definitionId: "flechas", quantity: 10 }],
    };
    const unlocked = unlockChest({ chest: cartChest, rollTotal: 14 });
    expect(unlocked.ok).toBe(true);

    const loot1 = executeChestLoot({
      sheet: elara,
      chest: unlocked.chest,
      itemRegistry: items,
    });
    expect(loot1.ok).toBe(true);
    if (!loot1.ok) return;
    elara = loot1.sheet;
    expect(loot1.chest.copper).toBe(0);
    expect(loot1.chest.items).toHaveLength(0);

    const duplicateLoot = executeChestLoot({
      sheet: elara,
      chest: loot1.chest,
      itemRegistry: items,
    });
    expect(duplicateLoot.ok).toBe(false);

    // ── ESCENA 3: Cámara de los Espejos (Cuadrada 5-10-5 + Dracónico + Rest) ─
    const squareGeo = createGridGeometry({
      gridType: "square",
      hexOrientation: "pointy",
      squareDiagonalRule: "5_10_5",
    });
    expect(squareGeo.distanceFeet({ q: 0, r: 0 }, { q: 2, r: 2 })).toBe(15);

    const draconicClue = "Sol -> Fuego -> Agua";
    const elaraDraconic = projectMessageForRecipient({
      rawText: draconicClue,
      language: "Dracónico",
      recipientRole: "player",
      recipientKnownLanguages: elara.knownLanguages,
      registry: languages,
    });
    const borinDraconic = projectMessageForRecipient({
      rawText: draconicClue,
      language: "Dracónico",
      recipientRole: "player",
      recipientKnownLanguages: borin.knownLanguages,
      registry: languages,
    });
    expect(elaraDraconic.understands).toBe(true);
    expect(elaraDraconic.renderedText).toBe(draconicClue);
    expect(borinDraconic.understands).toBe(false);

    // Descanso corto recuperando PG
    const woundedElara: CharacterSheet = { ...elara, currentHp: 14 };
    const rested = applyShortRest(woundedElara, 1, makeRng([0.5])); // 1d10 -> 6 + CON(+2) = 8
    expect(rested.diceSpent).toBe(1);
    expect(rested.healedAmount).toBe(8);
    expect(rested.sheet.currentHp).toBe(22);
    expect(rested.sheet.hitDice.available).toBe(2);

    // ── ESCENA 4: Sanctum del Ojo Carmesí (Combate, Homebrew, Permamuerte) ───
    malakorIdentity = revealIdentityToAll(malakorIdentity);
    const revealedMalakor = projectActorIdentityForViewer({
      record: malakorIdentity,
      viewerRole: "player",
      viewerUserId: borin.userId,
    });
    expect(revealedMalakor.displayName).toBe("Malakor el Nigromante");
    expect(revealedMalakor.isIdentityRevealed).toBe(true);

    // Activar Pack Homebrew de La Cripta del Ojo Carmesí
    const cryptPack = createStarterCrimsonCryptPack();
    applyHomebrewPackToRegistries(cryptPack, { items, engine, languages });
    expect(items.has("amuleto_ojo_carmesi")).toBe(true);
    const miasma = engine.statusEffects.getOrThrow("miasma_carmesi");

    // Economía de turno
    let econ = createTurnEconomy(borin.id, 1, borin.baseSpeedFeet);
    const moveRes = consumeTurnMovement(econ, 15);
    expect(moveRes.ok).toBe(true);
    if (!moveRes.ok) return;
    econ = moveRes.economy;
    const actionRes = consumeTurnResource(econ, "action");
    expect(actionRes.ok).toBe(true);

    // Ataque con cobertura media (+2 CA), resistencia y chequeo de concentración
    const atkRes = resolveAttack({
      attackName: "Infligir Heridas",
      attackBonus: 5,
      damageFormula: "3d10",
      damageType: "necrótico",
      distanceFeet: 5,
      coverBonusAc: 2,
      defenderBaseAc: 13,
      defenderEffects: [miasma],
      defenderHp: 22,
      defenderMaxHp: 24,
      defenderMortalityState: "alive",
      defenderDeathSaves: { successes: 0, failures: 0 },
      defenderConcentratingOn: "Marca del Cazador",
      defenderConSaveBonus: 2,
      policy: "permadeath",
      rng: makeRng([0.8, 0.5, 0.5, 0.5, 0.1]), // atk=17+5=22 vs 15; dmg=6+6+6=18; conc save baja
    });
    expect(atkRes.hit).toBe(true);
    expect(atkRes.effectiveAc).toBe(15);
    expect(atkRes.damage?.concentrationCheck?.maintained).toBe(false);

    // AoE (explosión del Orbe Carmesí) sobre Borin y Elara
    const aoe = resolveAoeEffect({
      name: "Onda del Ojo Carmesí",
      damageFormula: "6d6",
      damageType: "fuego",
      saveDc: 14,
      halfOnSave: true,
      targets: [
        {
          id: elara.id,
          name: elara.name,
          saveBonus: 5,
          currentHp: 22,
          maxHp: 24,
          mortalityState: "alive",
          deathSaves: { successes: 0, failures: 0 },
        },
        {
          id: borin.id,
          name: borin.name,
          saveBonus: 1,
          currentHp: 4,
          maxHp: 30,
          mortalityState: "alive",
          deathSaves: { successes: 0, failures: 0 },
        },
      ],
      policy: "permadeath",
      rng: makeRng([0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.8, 0.1]), // base dmg=36; Elara salva(22>=14 -> 18), Borin falla(4<14 -> 36, sobrante 32 >= maxHp 30 -> permadead)
    });
    expect(aoe.results[0]?.saved).toBe(true);
    expect(aoe.results[0]?.damage.hpDamage).toBe(18);
    expect(aoe.results[1]?.saved).toBe(false);
    expect(aoe.results[1]?.damage.transition.state).toBe("permadead");

    // Permamuerte -> cofre del cadáver + entrada en Salón de los Caídos
    const corpse = createLootableCorpseChest({
      sheet: borinAttuned,
      campaignId: "camp-ojo-carmesi",
      sceneId: "scene-sanctum",
    });
    expect(corpse.copper).toBe(walletToCopper(borinAttuned.wallet));
    expect(corpse.items.some((i) => i.definitionId === "pocion_curacion")).toBe(true);

    const memorial = createMemorialEntry({
      sheet: borinAttuned,
      campaignId: "camp-ojo-carmesi",
      causeOfDeath: "Onda del Ojo Carmesí en el Sanctum",
      sessionNumber: 1,
      policy: "permadeath",
    });
    expect(memorial.characterName).toBe("Borin");
    expect(memorial.policy).toBe("permadeath");
  });
});
