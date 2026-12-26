import { Suspense } from "react";
import { JoinCampaignClient } from "@/components/campaigns/JoinCampaignClient";

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">
          Cargando invitación...
        </main>
      }
    >
      <JoinCampaignClient />
    </Suspense>
  );
}
