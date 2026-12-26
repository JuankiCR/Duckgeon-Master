import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ActorIdentityRecordSchema,
  DialogueTreeSchema,
  evaluateDialogueChoice,
  projectDialogueNodeForViewer,
} from "@engine";

const DialogueStepSchema = z.object({
  tree: DialogueTreeSchema,
  currentNodeId: z.string().min(1),
  choiceId: z.string().min(1),
  identityRecord: ActorIdentityRecordSchema.optional(),
  viewerRole: z.enum(["dm", "player"]).default("player"),
  viewerUserId: z.string().optional(),
  knownLanguages: z.array(z.string()).default(["Común"]),
  skillBonus: z.number().int().default(0),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  const parsed = DialogueStepSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Payload inválido.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const currentNode = d.tree.nodes[d.currentNodeId];
  if (!currentNode) {
    return NextResponse.json(
      { ok: false, error: "Nodo actual no encontrado." },
      { status: 404 }
    );
  }

  const choice = currentNode.choices.find((c) => c.id === d.choiceId);
  if (!choice) {
    return NextResponse.json(
      { ok: false, error: "Opción de diálogo no encontrada." },
      { status: 404 }
    );
  }

  const evaluated = evaluateDialogueChoice({
    choice,
    skillBonus: d.skillBonus,
  });

  const nextNodeRaw = evaluated.nextNodeId
    ? d.tree.nodes[evaluated.nextNodeId]
    : undefined;
  const nextNode = nextNodeRaw
    ? projectDialogueNodeForViewer({
        node: nextNodeRaw,
        identityRecord: d.identityRecord,
        viewerRole: d.viewerRole,
        viewerUserId: d.viewerUserId,
        knownLanguages: d.knownLanguages,
      })
    : null;

  return NextResponse.json({
    ok: true,
    checkResult: evaluated.checkResult,
    triggeredConsequences: evaluated.triggeredConsequences,
    nextNode,
  });
}
