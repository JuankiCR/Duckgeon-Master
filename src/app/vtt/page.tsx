import { Suspense } from "react";
import { VttWorkspace } from "@/components/vtt/VttWorkspace";

export default function VttPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#090d14] text-sm text-slate-400">
          Cargando mesa táctica VTT...
        </main>
      }
    >
      <VttWorkspace />
    </Suspense>
  );
}
