import { describe, expect, it } from "vitest";
import { withResourceLock } from "../resourceLock";

describe("server/economy/resourceLock", () => {
  it("serializa compras concurrentes sobre el mismo recurso (stock = 1)", async () => {
    let stock = 1;
    const events: string[] = [];

    const attemptBuy = (buyer: string, delayMs: number) =>
      withResourceLock("shop:ancla-rota", async () => {
        events.push(`start:${buyer}`);
        const available = stock;
        await new Promise((r) => setTimeout(r, delayMs));
        if (available <= 0) {
          events.push(`fail:${buyer}`);
          return { ok: false, buyer };
        }
        stock = available - 1;
        events.push(`win:${buyer}`);
        return { ok: true, buyer };
      });

    const [a, b] = await Promise.all([
      attemptBuy("Bram", 25),
      attemptBuy("Lyra", 5),
    ]);

    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(stock).toBe(0);
    expect(events).toEqual([
      "start:Bram",
      "win:Bram",
      "start:Lyra",
      "fail:Lyra",
    ]);
  });
});
