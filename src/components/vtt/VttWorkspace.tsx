"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useMapStore } from "@/store/mapStore";
import { useHudStore } from "@/store/hudStore";
import { useSessionHudStore } from "@/store/sessionHudStore";
import { AuthForm } from "@/components/auth/AuthForm";
import { HudOverlay } from "@/components/hud/HudOverlay";
import { VttTopToolbar } from "./VttTopToolbar";
import { VttCanvasHost } from "./VttCanvasHost";
import { DmPromptModal } from "./DmPromptModal";
import { VttSessionPacksModal } from "./VttSessionPacksModal";
import { PlayerCraftProposalModal } from "./PlayerCraftProposalModal";
import { useCampaignVttSync } from "./useCampaignVttSync";

export function VttWorkspace() {
  const params = useSearchParams();
  const campaignId = params.get("campaignId")?.trim() || null;

  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const checkSession = useAuthStore((s) => s.checkSession);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 1280, height: 680 });
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [promptsModalOpen, setPromptsModalOpen] = useState(false);
  const [packsModalOpen, setPacksModalOpen] = useState(false);
  const [craftModalOpen, setCraftModalOpen] = useState(false);

  const undo = useMapStore((s) => s.undo);
  const redo = useMapStore((s) => s.redo);
  const setTool = useMapStore((s) => s.setTool);
  const isDmMode = useMapStore((s) => s.isDmMode);
  const pruneExpiredPings = useMapStore((s) => s.pruneExpiredPings);
  const hydrateFromStorage = useHudStore((s) => s.hydrateFromStorage);
  const reconcileViewport = useHudStore((s) => s.reconcileViewport);

  const sync = useCampaignVttSync(user ? campaignId : null, user?.id ?? null);

  const isWaitingInLobby = Boolean(
    sync.viewerRole === "player" &&
      sync.campaign &&
      sync.campaign.sessionStatus !== "activa"
  );
  const isStageMounted = Boolean(
    initialized && user && campaignId && !sync.loading && !sync.error && !isWaitingInLobby
  );

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (!isStageMounted) return;
    const el = containerRef.current;
    if (!el) return;

    const applyRect = (width: number, height: number) => {
      const next = {
        width: Math.max(320, Math.floor(width)),
        height: Math.max(240, Math.floor(height)),
      };
      setSize(next);
      hydrateFromStorage(next, isDmMode);
      reconcileViewport(next, isDmMode);
    };

    const rect = el.getBoundingClientRect();
    applyRect(rect.width, rect.height);

    const observer = new ResizeObserver((entries) => {
      const entryRect = entries[0]?.contentRect;
      if (entryRect) applyRect(entryRect.width, entryRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isStageMounted, hydrateFromStorage, reconcileViewport, isDmMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setIsSpacePressed(true);
      } else if (e.key === "Escape") {
        setTool("select");
        useSessionHudStore.getState().setArmedAction(null);
        useSessionHudStore.getState().setPendingAoe(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setIsSpacePressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [redo, setTool, undo]);

  useEffect(() => {
    const timer = window.setInterval(() => pruneExpiredPings(), 800);
    return () => window.clearInterval(timer);
  }, [pruneExpiredPings]);

  if (!initialized) {
    return <main className="flex h-screen items-center justify-center bg-[#090d14] text-sm text-slate-400">Verificando sesión...</main>;
  }
  if (!user) {
    return <main className="flex h-screen items-center justify-center bg-[#090d14] px-6"><AuthForm /></main>;
  }
  if (!campaignId) {
    return (
      <main className="flex h-screen flex-col items-center justify-center gap-4 bg-[#090d14] px-6 text-center">
        <h1 className="text-xl font-bold text-white">Selecciona una campaña</h1>
        <p className="max-w-md text-sm text-slate-400">Para entrar a la mesa táctica VTT en tiempo real, crea una campaña o únete con código.</p>
        <Link href="/" className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950">
          <ArrowLeft className="h-4 w-4" /> Ir a mis campañas
        </Link>
      </main>
    );
  }
  if (sync.loading) {
    return <main className="flex h-screen items-center justify-center bg-[#090d14] text-sm text-slate-400">Cargando campaña y conectando Realtime...</main>;
  }
  if (sync.error) {
    return (
      <main className="flex h-screen flex-col items-center justify-center gap-4 bg-[#090d14] px-6 text-center">
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{sync.error}</p>
        <Link href={`/campaigns/${campaignId}`} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-200">
          <ArrowLeft className="h-4 w-4" /> Volver al Lobby
        </Link>
      </main>
    );
  }
  if (isWaitingInLobby) {
    return (
      <main className="dm-page-enter flex h-screen flex-col items-center justify-center gap-4 bg-[#090d14] px-6 text-center">
        <Clock className="h-10 w-10 text-amber-400" />
        <h1 className="text-2xl font-bold text-white">Esperando al Dungeon Master</h1>
        <p className="max-w-md text-sm text-slate-400">
          <strong>{sync.campaign?.name}</strong> está en estado{" "}
          <span className="rounded bg-slate-800 px-2 py-0.5 text-amber-300 uppercase">
            {sync.campaign?.sessionStatus}
          </span>
          . Entrarás automáticamente en cuanto el DM inicie la sesión.
        </p>
        <Link href={`/campaigns/${campaignId}`} className="dm-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50">
          <ArrowLeft className="h-4 w-4" /> Volver al Lobby
        </Link>
      </main>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090d14] text-slate-100">
      <VttTopToolbar
        viewport={size}
        campaignId={campaignId}
        joinCode={sync.viewerRole === "dm" ? sync.campaign?.joinCode : undefined}
        viewerRole={sync.viewerRole}
        sessionStatus={sync.campaign?.sessionStatus}
        realtimeStatus={sync.realtimeStatus}
        onUpdateSessionStatus={sync.updateSessionStatus}
        onSyncAction={sync.syncAction}
        onOpenPromptsModal={() => setPromptsModalOpen(true)}
        onOpenPacksModal={() => setPacksModalOpen(true)}
        onOpenCraftProposalModal={() => setCraftModalOpen(true)}
      />
      <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden">
        <VttCanvasHost
          width={size.width}
          height={size.height}
          isSpacePressed={isSpacePressed}
          onSyncAction={sync.syncAction}
        />
        <HudOverlay viewport={size} onSyncAction={sync.syncAction} />
      </div>
      {sync.viewerRole === "dm" && (
        <>
          <DmPromptModal
            open={promptsModalOpen}
            onClose={() => setPromptsModalOpen(false)}
            onSyncAction={sync.syncAction}
          />
          <VttSessionPacksModal
            open={packsModalOpen}
            campaignId={campaignId}
            enabledPackIds={sync.campaign?.enabledPackIds ?? []}
            onClose={() => setPacksModalOpen(false)}
            onSyncAction={sync.syncAction}
          />
        </>
      )}
      <PlayerCraftProposalModal
        open={craftModalOpen}
        onClose={() => setCraftModalOpen(false)}
        onSyncAction={sync.syncAction}
      />
    </div>
  );
}
