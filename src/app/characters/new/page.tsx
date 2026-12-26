import { Suspense } from "react";
import { CharacterWizardClient } from "@/components/characters/CharacterWizardClient";

export default function NewCharacterPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          Cargando creador de personajes...
        </main>
      }
    >
      <CharacterWizardClient />
    </Suspense>
  );
}
