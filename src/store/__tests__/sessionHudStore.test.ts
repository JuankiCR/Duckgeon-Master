import { beforeEach, describe, expect, it } from "vitest";
import { useMapStore } from "../mapStore";
import { useSessionHudStore } from "../sessionHudStore";

describe("sessionHudStore y mortalidad en mapStore", () => {
  beforeEach(() => {
    useMapStore.getState().resetDemoState();
    useSessionHudStore.getState().resetSessionHud();
  });

  it("gestiona combate, rondas y turnos en ciclo", () => {
    const tokens = useMapStore
      .getState()
      .tokens.filter((t) => t.sceneId === "scene-tavern");
    useSessionHudStore.getState().startCombat(tokens);
    expect(useSessionHudStore.getState().inCombat).toBe(true);
    expect(useSessionHudStore.getState().initiativeOrder).toHaveLength(tokens.length);

    for (let i = 0; i < tokens.length; i++) {
      useSessionHudStore.getState().nextTurn();
    }
    expect(useSessionHudStore.getState().round).toBe(2);
    expect(useSessionHudStore.getState().activeTurnIndex).toBe(0);

    useSessionHudStore.getState().endCombat();
    expect(useSessionHudStore.getState().inCombat).toBe(false);
  });

  it("añade mensajes y alterna objetivos de misiones", () => {
    const initialCount = useSessionHudStore.getState().messages.length;
    useSessionHudStore.getState().addMessage({
      sender: "Elara",
      channel: "language",
      language: "Élfico",
      rawText: "Cuidado con el bosque.",
    });
    expect(useSessionHudStore.getState().messages).toHaveLength(initialCount + 1);

    useSessionHudStore.getState().toggleQuestObjective("q-runes", "o-4");
    const quest = useSessionHudStore
      .getState()
      .quests.find((q) => q.id === "q-runes");
    expect(quest?.objectives[0]?.done).toBe(true);
  });

  it("aplica daño y curación usando la máquina de mortalidad en mapStore", () => {
    // Enemigo (monstruo) cae directamente a dead en 0 PG
    useMapStore.getState().adjustTokenHp("tok-goblin-t", -7);
    let goblin = useMapStore
      .getState()
      .tokens.find((t) => t.id === "tok-goblin-t")!;
    expect(goblin.currentHp).toBe(0);
    expect(goblin.mortalityState).toBe("dead");

    useMapStore.getState().adjustTokenHp("tok-goblin-t", 4);
    goblin = useMapStore.getState().tokens.find((t) => t.id === "tok-goblin-t")!;
    expect(goblin.currentHp).toBe(4);
    expect(goblin.mortalityState).toBe("alive");

    // PJ (character) entra en dying (tiradas contra la muerte) en 0 PG
    useMapStore.getState().adjustTokenHp("tok-elara", -999);
    const elara = useMapStore
      .getState()
      .tokens.find((t) => t.id === "tok-elara")!;
    expect(elara.currentHp).toBe(0);
    expect(elara.mortalityState).toBe("dead"); // daño masivo >= maxHp
    useMapStore.getState().adjustTokenHp("tok-elara", 24);
    useMapStore.getState().adjustTokenHp("tok-elara", -24);
    const elaraDying = useMapStore
      .getState()
      .tokens.find((t) => t.id === "tok-elara")!;
    expect(elaraDying.currentHp).toBe(0);
    expect(elaraDying.mortalityState).toBe("dying");
  });
});
