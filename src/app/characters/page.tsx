import { Suspense } from "react";
import { CharactersRosterClient } from "@/components/characters/CharactersRosterClient";

export default function CharactersPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          Cargando personajes...
        </main>
      }
    >
      <CharactersRosterClient />
    </Suspense>
  );
}
