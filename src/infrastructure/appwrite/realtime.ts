import {
  Channel,
  Query,
  type Realtime,
  type RealtimeResponseEvent,
  type RealtimeSubscription,
} from "appwrite";

export interface CampaignTableSubscriptionOptions<TPayload> {
  databaseId: string;
  tableId: string;
  campaignId: string;
  /**
   * Para tablas Zero-Leak por jugador (`player_messages`, `player_knowledge`, `player_prompts`),
   * filtra en servidor para que solo el destinatario reciba sus eventos Realtime.
   */
  targetUserId?: string;
  extraQueries?: string[];
  onEvent: (event: RealtimeResponseEvent<TPayload>) => void;
}

export type UnsubscribeFn = () => Promise<void>;

/**
 * Gestor de suscripciones Appwrite 2.0 Realtime sobre `TablesDB`.
 * - Usa `Channel.tablesdb(...).table(...).row()` con filtrado server-side mediante `Query`.
 * - Emplea `subscription.unsubscribe()` para desmontar canales individuales sin cerrar
 *   el WebSocket compartido entre widgets del HUD.
 */
export class CampaignRealtimeManager {
  private readonly subscriptions = new Set<RealtimeSubscription>();

  constructor(private readonly realtime: Realtime) {}

  async subscribeCampaignTable<TPayload>(
    options: CampaignTableSubscriptionOptions<TPayload>
  ): Promise<UnsubscribeFn> {
    const channel = Channel.tablesdb(options.databaseId)
      .table(options.tableId)
      .row();

    const queries: string[] = [
      Query.equal("campaignId", [options.campaignId]),
      ...(options.targetUserId
        ? [Query.equal("targetUserId", [options.targetUserId])]
        : []),
      ...(options.extraQueries ?? []),
    ];

    const subscription = await this.realtime.subscribe<TPayload>(
      channel,
      options.onEvent,
      queries
    );

    this.subscriptions.add(subscription);

    let closed = false;
    return async () => {
      if (closed) return;
      closed = true;
      this.subscriptions.delete(subscription);
      await subscription.unsubscribe();
    };
  }

  async unsubscribeAll(): Promise<void> {
    const active = Array.from(this.subscriptions);
    this.subscriptions.clear();
    await Promise.all(active.map((sub) => sub.unsubscribe()));
  }

  async disconnect(): Promise<void> {
    await this.unsubscribeAll();
    await this.realtime.disconnect();
  }

  get activeCount(): number {
    return this.subscriptions.size;
  }
}
