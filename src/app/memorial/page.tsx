import { Suspense } from "react";
import { MemorialHallClient } from "@/components/memorial/MemorialHallClient";

export default function MemorialPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          Cargando Salón de los Caídos...
        </main>
      }
    >
      <MemorialHallClient />
    </Suspense>
  );
}
