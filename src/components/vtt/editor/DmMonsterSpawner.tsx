"use client";

import { useEffect, useState } from "react";
import { ImagePlus, Plus, Search } from "lucide-react";
import { offsetToAxial } from "@engine";
import { useMapStore, type SceneState, type TokenRewardConfig } from "@/store/mapStore";
import { getTokenRoleMeta } from "@/ui/hud/roleFrame";
import type { VttSyncAction } from "../useCampaignVttSync";
import { TokenRewardEditor } from "./TokenRewardEditor";
import { uploadTokenAvatarFile } from "./uploadTokenAvatar";

const MONSTER_AVATARS_KEY = "duckgeon_v2_monster_avatars";

interface SrdMonsterHit {
  name: string;
  slug: string;
  type: string;
  size: string;
  armorClass: number;
  hitPoints: number;
  challengeRating: string;
  xp?: number;
}

function readMonsterAvatars(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(MONSTER_AVATARS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveMonsterAvatar(slug: string, url: string) {
  if (typeof window === "undefined" || !slug) return;
  try {
    const next = { ...readMonsterAvatars(), [slug]: url };
    window.localStorage.setItem(MONSTER_AVATARS_KEY, JSON.stringify(next));
  } catch {
    // Ignorar error de cuota
  }
}

interface DmMonsterSpawnerProps {
  scene: SceneState;
  onSyncAction?: (action: VttSyncAction) => Promise<unknown>;
  onFeedback: (msg: string) => void;
}

const SPAWN_OFFSETS = [
  { dq: 0, dr: 0 },
  { dq: 1, dr: 0 },
  { dq: 0, dr: 1 },
  { dq: -1, dr: 0 },
];

export function DmMonsterSpawner({
  scene,
  onSyncAction,
  onFeedback,
}: DmMonsterSpawnerProps) {
  const upsertRemoteToken = useMapStore((s) => s.upsertRemoteToken);
  const setTokenReward = useMapStore((s) => s.setTokenReward);
  const selectToken = useMapStore((s) => s.selectToken);
  const setTool = useMapStore((s) => s.setTool);

  const [query, setQuery] = useState("");
  const [crFilter, setCrFilter] = useState<"all" | "low" | "mid" | "high">("all");
  const [hits, setHits] = useState<SrdMonsterHit[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [avatarCache, setAvatarCache] = useState<Record<string, string>>({});

  const [selectedSlug, setSelectedSlug] = useState("");
  const [name, setName] = useState("");
  const [hp, setHp] = useState(12);
  const [ac, setAc] = useState(12);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [count, setCount] = useState(1);
  const [reward, setReward] = useState<TokenRewardConfig>({
    xpReward: 0,
    lootCopper: 0,
    lootItemIds: [],
  });
  const [busy, setBusy] = useState(false);

  const enemyMeta = getTokenRoleMeta("monster");

  useEffect(() => {
    setAvatarCache(readMonsterAvatars());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setLoadError(null);
      const qs = new URLSearchParams({
        q: query.trim(),
        cr: crFilter,
        limit: "40",
      });
      fetch(`/api/srd/monsters?${qs.toString()}`, { signal: controller.signal })
        .then(async (r) => {
          const data = (await r.json()) as {
            monsters?: SrdMonsterHit[];
            total?: number;
            error?: string;
          };
          if (!r.ok) throw new Error(data.error || "Error cargando monstruos.");
          setHits(data.monsters ?? []);
          setTotal(data.total ?? 0);
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            setLoadError(err instanceof Error ? err.message : "No se pudo cargar el catálogo SRD.");
          }
        })
        .finally(() => setLoading(false));
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, crFilter]);

  const selectMonster = (m: SrdMonsterHit) => {
    setSelectedSlug(m.slug);
    setName(m.name);
    setHp(m.hitPoints);
    setAc(m.armorClass);
    setAvatarUrl(avatarCache[m.slug] ?? "");
    setReward((prev) => ({
      ...prev,
      xpReward: typeof m.xp === "number" && m.xp >= 0 ? m.xp : 0,
    }));
  };

  const handleUploadImage = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await uploadTokenAvatarFile(file);
      setAvatarUrl(url);
      if (selectedSlug) {
        saveMonsterAvatar(selectedSlug, url);
        setAvatarCache((prev) => ({ ...prev, [selectedSlug]: url }));
      }
      onFeedback("Imagen lista para este enemigo.");
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "Error subiendo imagen.");
    } finally {
      setBusy(false);
    }
  };

  const handleSpawn = async () => {
    const clean = name.trim();
    if (!clean) {
      onFeedback("Selecciona o escribe el nombre del enemigo.");
      return;
    }
    setBusy(true);
    const baseCoord =
      scene.gridType === "hex"
        ? offsetToAxial(Math.floor(scene.cols / 2), Math.floor(scene.rows / 2), scene.hexOrientation)
        : { q: Math.floor(scene.cols / 2), r: Math.floor(scene.rows / 2) };
    try {
      const qty = Math.max(1, Math.min(4, count));
      let lastId: string | null = null;
      for (let i = 0; i < qty; i++) {
        const off = SPAWN_OFFSETS[i % SPAWN_OFFSETS.length]!;
        const tokenName = qty > 1 ? `${clean} ${i + 1}` : clean;
        if (onSyncAction) {
          const res = (await onSyncAction({
            type: "spawn_token",
            sceneId: scene.id,
            name: tokenName,
            entityType: "monster",
            coord: { q: baseCoord.q + off.dq, r: baseCoord.r + off.dr },
            maxHp: Math.max(1, hp),
            armorClass: Math.max(1, ac),
            avatarUrl: avatarUrl || undefined,
            xpReward: reward.xpReward,
            lootCopper: reward.lootCopper,
            lootItemIds: reward.lootItemIds,
          })) as { token?: Parameters<typeof upsertRemoteToken>[0] };
          if (res?.token) {
            upsertRemoteToken(res.token);
            if (reward.xpReward > 0 || reward.lootCopper > 0 || reward.lootItemIds.length > 0) {
              setTokenReward(scene.id, res.token.id, reward);
            }
            lastId = res.token.id;
          }
        }
      }
      if (lastId) selectToken(lastId);
      setTool("select");
      onFeedback(`${qty > 1 ? `${qty}× ` : ""}${clean} colocado en el mapa.`);
    } catch (e) {
      onFeedback(e instanceof Error ? e.message : "Error colocando enemigo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1.5 left-2 h-3.5 w-3.5 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar enemigo SRD (ej. Goblin, Dragón)..."
          className="w-full rounded border border-slate-700 bg-slate-950 py-1 pr-2 pl-7 text-[11px] text-slate-100"
        />
      </div>

      <div className="grid grid-cols-4 gap-1">
        {(
          [
            ["all", "Todos"],
            ["low", "VD ≤1"],
            ["mid", "VD 2-4"],
            ["high", "VD 5+"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setCrFilter(id)}
            className={`rounded border py-0.5 text-[9px] font-medium ${
              crFilter === id
                ? "border-rose-400 bg-rose-500/20 text-rose-200"
                : "border-slate-800 bg-slate-900 text-slate-400"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between text-[9px] text-slate-400">
        <span>{loading ? "Cargando bestiario..." : `Mostrando ${hits.length} de ${total}`}</span>
        <button
          type="button"
          onClick={() => {
            setSelectedSlug("");
            setName("");
            setHp(12);
            setAc(12);
            setAvatarUrl("");
            setReward({ xpReward: 0, lootCopper: 0, lootItemIds: [] });
          }}
          className="text-sky-300 hover:underline"
        >
          Personalizado
        </button>
      </div>

      {loadError && (
        <p className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-200">{loadError}</p>
      )}

      <div className="max-h-40 space-y-1 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 p-1">
        {!loading && hits.length === 0 && (
          <p className="py-3 text-center text-[10px] text-slate-500">Sin coincidencias.</p>
        )}
        {hits.map((m) => {
          const thumb = avatarCache[m.slug];
          const isSel = selectedSlug === m.slug;
          return (
            <button
              key={m.slug}
              type="button"
              onClick={() => selectMonster(m)}
              className={`flex w-full items-center gap-1.5 rounded border px-1.5 py-1 text-left text-[10px] transition-colors ${
                isSel
                  ? "border-rose-400 bg-rose-500/15 text-rose-100"
                  : "border-transparent text-slate-300 hover:bg-slate-800/80"
              }`}
            >
              {thumb ? (
                <img src={thumb} alt={m.name} className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-rose-500" />
              ) : (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-[9px] font-bold text-rose-200">
                  {m.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.name}</span>
                <span className="block text-[9px] text-slate-500">
                  {m.type} · VD {m.challengeRating}{m.xp ? ` · ${m.xp} XP` : ""} · {m.hitPoints}PG · CA {m.armorClass}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Formulario de enemigo seleccionado o personalizado */}
      <div className="space-y-1.5 rounded-lg border border-rose-500/35 bg-rose-950/15 p-2">
        <div className="flex items-center gap-2">
          {avatarUrl ? (
            <img src={avatarUrl} alt={name || "Enemigo"} className={`h-10 w-10 shrink-0 rounded-full object-cover ${enemyMeta.ringClass}`} />
          ) : (
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-500/25 text-xs font-bold text-rose-100 ${enemyMeta.ringClass}`}>
              {(name || "EN").slice(0, 2).toUpperCase()}
            </div>
          )}
          <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 py-1.5 text-[10px] font-medium text-sky-200 hover:bg-sky-500/20">
            <ImagePlus className="h-3.5 w-3.5" /> {avatarUrl ? "Cambiar imagen" : "Subir imagen"}
            <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => void handleUploadImage(e.target.files?.[0] ?? null)} />
          </label>
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre del enemigo..." className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-100" />
        <div className="grid grid-cols-3 gap-1">
          <label className="text-[10px] text-slate-400">PG<input type="number" min={1} value={hp} onChange={(e) => setHp(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100" /></label>
          <label className="text-[10px] text-slate-400">CA<input type="number" min={1} value={ac} onChange={(e) => setAc(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100" /></label>
          <label className="text-[10px] text-slate-400">Cant.<input type="number" min={1} max={4} value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-slate-100" /></label>
        </div>
        <TokenRewardEditor value={reward} onChange={setReward} />
        <button type="button" disabled={busy} onClick={() => void handleSpawn()} className="dm-btn-press flex w-full items-center justify-center gap-1 rounded bg-rose-500 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-400 disabled:opacity-50">
          <Plus className="h-3.5 w-3.5" /> Colocar en el mapa
        </button>
      </div>
    </div>
  );
}
