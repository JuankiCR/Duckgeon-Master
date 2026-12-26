import { Suspense } from "react";
import { CampaignStoryClient } from "@/components/story/CampaignStoryClient";

export default function StoryPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          Cargando crónica de campaña...
        </main>
      }
    >
      <CampaignStoryClient />
    </Suspense>
  );
}
