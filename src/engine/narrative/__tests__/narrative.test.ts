import { describe, expect, it } from "vitest";
import {
  ActorIdentityRecordSchema,
  evaluateDialogueChoice,
  hideIdentity,
  projectActorIdentityForViewer,
  projectDialogueNodeForViewer,
  projectQuestForViewer,
  projectTimelineEntryForViewer,
  revealIdentityToAll,
  revealIdentityToPlayer,
  type ActorIdentityRecord,
  type CampaignQuest,
  type DialogueNode,
  type StoryTimelineEntry,
} from "@engine";

const secretNpc: ActorIdentityRecord = {
  entityId: "npc-malakor",
  campaignId: "camp-1",
  publicProfile: {
    displayName: "Figura Encapuchada",
    title: "Desconocido",
    disposition: "mysterious",
  },
  trueProfile: {
    trueName: "Malakor el Nigromante",
    role: "Líder de Culto",
    faction: "Culto del Ojo Carmesí",
    disposition: "hostile",
    secretNotes: "Esconde el relicario bajo el altar.",
  },
  revealedToAll: false,
  revealedToUserIds: [],
};

describe("Identidades ocultas Zero-Leak", () => {
  it("oculta nombre real, facción y notas secretas a jugadores no autorizados", () => {
    const stranger = projectActorIdentityForViewer({
      record: secretNpc,
      viewerRole: "player",
      viewerUserId: "u-stranger",
    });
    expect(stranger.displayName).toBe("Figura Encapuchada");
    expect(stranger.isIdentityRevealed).toBe(false);
    expect("trueName" in stranger).toBe(false);
    expect("faction" in stranger).toBe(false);
    expect("secretNotes" in stranger).toBe(false);

    // Revelación individual solo para u-rogue
    const partial = revealIdentityToPlayer(secretNpc, "u-rogue");
    const rogueView = projectActorIdentityForViewer({
      record: partial,
      viewerRole: "player",
      viewerUserId: "u-rogue",
    });
    expect(rogueView.displayName).toBe("Malakor el Nigromante");
    expect(rogueView.faction).toBe("Culto del Ojo Carmesí");
    expect("secretNotes" in rogueView).toBe(false);

    const otherView = projectActorIdentityForViewer({
      record: partial,
      viewerRole: "player",
      viewerUserId: "u-warrior",
    });
    expect(otherView.displayName).toBe("Figura Encapuchada");

    // Revelación global y posterior ocultación
    const allRec = revealIdentityToAll(partial);
    expect(
      projectActorIdentityForViewer({ record: allRec, viewerRole: "player" })
        .displayName
    ).toBe("Malakor el Nigromante");
    expect(
      projectActorIdentityForViewer({
        record: hideIdentity(allRec),
        viewerRole: "player",
      }).displayName
    ).toBe("Figura Encapuchada");

    // DM siempre ve notas secretas
    const dmView = projectActorIdentityForViewer({
      record: secretNpc,
      viewerRole: "dm",
    });
    expect(dmView.trueName).toBe("Malakor el Nigromante");
    expect(dmView.secretNotes).toBe("Esconde el relicario bajo el altar.");
  });

  it("permite avatarUrl en publicProfile manteniendo Zero-Leak", () => {
    const withAvatar = ActorIdentityRecordSchema.safeParse({
      ...secretNpc,
      publicProfile: {
        ...secretNpc.publicProfile,
        avatarUrl: "https://example.com/npc.png",
      },
    });
    expect(withAvatar.success).toBe(true);
    if (!withAvatar.success) return;
    const view = projectActorIdentityForViewer({
      record: withAvatar.data,
      viewerRole: "player",
      viewerUserId: "u-stranger",
    });
    expect("trueName" in view).toBe(false);
    expect("secretNotes" in view).toBe(false);
  });
});

describe("Misiones, línea temporal y diálogos Polyglot Zero-Leak", () => {
  it("oculta misiones hidden y cifra pistas en idiomas desconocidos", () => {
    const hiddenQuest: CampaignQuest = {
      id: "q-secret",
      campaignId: "camp-1",
      title: "Conjura",
      category: "secreta",
      status: "hidden",
      summary: "Secreta",
      objectives: [],
      clues: [],
      rewardCopper: 0,
    };
    expect(
      projectQuestForViewer({ quest: hiddenQuest, viewerRole: "player" })
    ).toBeNull();
    expect(
      projectQuestForViewer({ quest: hiddenQuest, viewerRole: "dm" })
    ).not.toBeNull();

    const activeQuest: CampaignQuest = {
      ...hiddenQuest,
      id: "q-active",
      status: "active",
      clues: [
        {
          id: "c1",
          title: "Runa",
          rawText: "Abre el sello solar",
          language: "Dracónico",
          unlocked: true,
        },
      ],
    };
    const pjQuest = projectQuestForViewer({
      quest: activeQuest,
      viewerRole: "player",
      knownLanguages: ["Común"],
    });
    expect(pjQuest?.clues[0]?.message.understands).toBe(false);
    expect(pjQuest?.clues[0]?.message.renderedText).not.toContain("sello");

    const entry: StoryTimelineEntry = {
      id: "t1",
      campaignId: "camp-1",
      actNumber: 1,
      sessionNumber: 1,
      title: "Inicio",
      publicSummary: "Resumen público",
      dmSecretSummary: "Espía en la esquina",
      keyDecisions: [],
    };
    expect(
      "dmSecretSummary" in
        projectTimelineEntryForViewer({ entry, viewerRole: "player" })
    ).toBe(false);
  });

  it("proyecta nodos de diálogo y evalúa pruebas de habilidad con consecuencias", () => {
    const node: DialogueNode = {
      id: "start",
      speakerEntityId: "npc-malakor",
      rawText: "El ritual está listo",
      language: "Abisal",
      choices: [
        {
          id: "c1",
          label: "Observar",
          nextNodeId: "revealed",
          skillCheck: { skill: "Perspicacia", dc: 14, failureNodeId: "fail" },
          consequences: [
            { kind: "reveal_identity", entityId: "npc-malakor", scope: "player" },
          ],
        },
      ],
    };

    const view = projectDialogueNodeForViewer({
      node,
      identityRecord: secretNpc,
      viewerRole: "player",
      viewerUserId: "u-1",
      knownLanguages: ["Común"],
    });
    expect(view.speakerDisplayName).toBe("Figura Encapuchada");
    expect(view.message.understands).toBe(false);
    expect(view.message.renderedText).not.toContain("ritual");

    // Fallo (d20=2 + 2 = 4 vs CD 14)
    const fail = evaluateDialogueChoice({
      choice: node.choices[0]!,
      skillBonus: 2,
      rng: () => 0.05,
    });
    expect(fail.nextNodeId).toBe("fail");
    expect(fail.triggeredConsequences).toHaveLength(0);

    // Éxito (d20=15 + 2 = 17 vs CD 14)
    const pass = evaluateDialogueChoice({
      choice: node.choices[0]!,
      skillBonus: 2,
      rng: () => 0.7,
    });
    expect(pass.nextNodeId).toBe("revealed");
    expect(pass.triggeredConsequences).toHaveLength(1);
  });
});
