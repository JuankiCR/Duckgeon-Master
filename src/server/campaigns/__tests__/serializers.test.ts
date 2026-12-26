import { describe, expect, it } from "vitest";
import {
  buildBlankStarterScene,
  decodeTokenEffectsWithConcentration,
  deserializeCampaign,
  deserializeMemorialRow,
  deserializeScene,
  deserializeToken,
  encodeTokenEffectsWithConcentration,
  generateJoinCode,
  serializeSceneData,
  serializeTokenData,
} from "../serializers";
import type { MapTokenState } from "@/store/mapStore";

describe("server/campaigns/serializers", () => {
  it("genera códigos de invitación de 6 caracteres sin caracteres ambiguos", () => {
    const code = generateJoinCode(6);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it("construye escenas iniciales limpias en hex y cuadrada", () => {
    const hexScene = buildBlankStarterScene({
      id: "sc-hex",
      name: "Hex",
      gridType: "hex",
      cols: 8,
      rows: 6,
    });
    expect(hexScene.gridType).toBe("hex");
    expect(Object.keys(hexScene.tiles)).toHaveLength(48);

    const sqScene = buildBlankStarterScene({
      id: "sc-sq",
      name: "Cuadrada",
      gridType: "square",
      cols: 8,
      rows: 6,
    });
    expect(sqScene.gridType).toBe("square");
    expect(sqScene.tiles["0,0"]).toBe("wall_stone");
    expect(sqScene.tiles["2,2"]).toBe("floor_stone");
  });

  it("serializa y deserializa escena, token y campaña de TablesDB", () => {
    const scene = buildBlankStarterScene({
      id: "sc-1",
      name: "Sala Inicial",
      gridType: "hex",
      cols: 6,
      rows: 6,
    });
    const sceneData = serializeSceneData("camp-1", scene);
    const roundtripScene = deserializeScene({ $id: "sc-1", ...sceneData });
    expect(roundtripScene.name).toBe("Sala Inicial");
    expect(roundtripScene.gridType).toBe("hex");
    expect(roundtripScene.tiles).toEqual(scene.tiles);

    const token: MapTokenState = {
      id: "tok-1",
      sceneId: "sc-1",
      name: "Lyra",
      entityType: "character",
      coord: { q: 2, r: 3 },
      sizeCells: 1,
      color: "#38bdf8",
      currentHp: 12,
      maxHp: 12,
      baseAc: 14,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común"],
      activeEffectIds: [],
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      concentratingOn: null,
      isHostile: false,
      reachFeet: 5,
    };
    const tokData = serializeTokenData("camp-1", token);
    const roundtripTok = deserializeToken({ $id: "tok-1", ...tokData });
    expect(roundtripTok.coord).toEqual({ q: 2, r: 3 });
    expect(roundtripTok.name).toBe("Lyra");

    const camp = deserializeCampaign(
      {
        $id: "camp-1",
        name: "Prueba",
        joinCode: "ABC234",
        dmUserId: "u-dm",
        dmName: "DM",
        description: "",
        isPublic: false,
        sessionStatus: "lobby",
        mortalityPolicy: "standard",
        defaultGridType: "hex",
        activeSceneId: "sc-1",
        memberUserIdsJson: JSON.stringify(["u-p1"]),
        enabledPackIdsJson: "[]",
      },
      "u-p1"
    );
    expect(camp.role).toBe("player");
    expect(camp.memberCount).toBe(1);
  });

  it("codifica y decodifica concentratingOn dentro de activeEffectIdsJson", () => {
    const encoded = encodeTokenEffectsWithConcentration(
      ["bendicion", "__conc__:Viejo Conjuro", "__light__:20"],
      "Escudo de Fe",
      40
    );
    expect(encoded).toEqual(["bendicion", "__conc__:Escudo de Fe", "__light__:40"]);

    const decoded = decodeTokenEffectsWithConcentration(encoded);
    expect(decoded.activeEffectIds).toEqual(["bendicion"]);
    expect(decoded.concentratingOn).toBe("Escudo de Fe");
    expect(decoded.lightRadiusFeet).toBe(40);

    const token: MapTokenState = {
      id: "tok-conc",
      sceneId: "sc-1",
      name: "Lyra",
      entityType: "character",
      coord: { q: 1, r: 1 },
      sizeCells: 1,
      color: "#38bdf8",
      currentHp: 18,
      maxHp: 18,
      baseAc: 15,
      speedFeet: 30,
      senses: [{ type: "normal", rangeFeet: 120 }],
      knownLanguages: ["Común"],
      activeEffectIds: ["bendicion"],
      mortalityState: "alive",
      deathSaves: { successes: 0, failures: 0 },
      concentratingOn: "Detectar Magia",
      lightRadiusFeet: 30,
      isHostile: false,
      reachFeet: 5,
    };
    const tokData = serializeTokenData("camp-1", token);
    const roundtrip = deserializeToken({ $id: "tok-conc", ...tokData });
    expect(roundtrip.activeEffectIds).toEqual(["bendicion"]);
    expect(roundtrip.concentratingOn).toBe("Detectar Magia");
    expect(roundtrip.lightRadiusFeet).toBe(30);

    const mem = deserializeMemorialRow({
      $id: "mem-1",
      campaignId: "camp-1",
      characterId: "ch-1",
      characterName: "Bram",
      causeOfDeath: "Daño masivo",
      sessionNumber: 2,
      statsJson: JSON.stringify({ race: "Humano", characterClass: "Guerrero", level: 3, policy: "permadeath", diedAt: "2026-12-25T10:00:00.000Z" }),
    });
    expect(mem.characterName).toBe("Bram");
    expect(mem.policy).toBe("permadeath");
    expect(mem.level).toBe(3);
  });
});
