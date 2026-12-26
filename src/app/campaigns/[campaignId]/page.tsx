import { CampaignLobbyClient } from "@/components/campaigns/CampaignLobbyClient";

export default async function CampaignLobbyPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  return <CampaignLobbyClient campaignId={campaignId} />;
}
