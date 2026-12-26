"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Dices, Send } from "lucide-react";
import {
  getAvailableLanguagesForSpeaker,
  projectMessageForRecipient,
  rollD20,
  rollDiceFormula,
} from "@engine";
import { authFetch } from "@/infrastructure/appwrite/authFetch";
import { useAuthStore } from "@/store/authStore";
import { useEconomyStore } from "@/store/economyStore";
import { useMapStore } from "@/store/mapStore";
import { useSessionHudStore, type ChatChannel } from "@/store/sessionHudStore";

const TABS: ReadonlyArray<{ id: "all" | ChatChannel; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "combat", label: "Combate" },
  { id: "language", label: "Idiomas" },
  { id: "whisper", label: "Susurros" },
];

export function ChatLogWidget() {
  const [tab, setTab] = useState<"all" | ChatChannel>("all");
  const [draft, setDraft] = useState("");
  const [language, setLanguage] = useState("Común");
  const [chatError, setChatError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const messages = useSessionHudStore((s) => s.messages);
  const addMessage = useSessionHudStore((s) => s.addMessage);

  const user = useAuthStore((s) => s.user);
  const sheets = useEconomyStore((s) => s.sheets);
  const activeCampaignId = useMapStore((s) => s.activeCampaignId);
  const tokens = useMapStore((s) => s.tokens);
  const selectedTokenId = useMapStore((s) => s.selectedTokenId);
  const isDmMode = useMapStore((s) => s.isDmMode);

  const viewer = tokens.find((t) => t.id === selectedTokenId);
  const ownSheet = useMemo(
    () =>
      sheets.find(
        (s) =>
          s.id === selectedTokenId ||
          `tok-${s.id}`.slice(0, 36) === selectedTokenId ||
          (user && s.userId === user.id)
      ) ?? null,
    [sheets, selectedTokenId, user]
  );

  const knownLanguages = useMemo(() => {
    if (ownSheet && ownSheet.knownLanguages.length > 0) {
      return ownSheet.knownLanguages;
    }
    return viewer?.knownLanguages ?? ["Común"];
  }, [ownSheet, viewer?.knownLanguages]);

  const availableLanguages = useMemo(
    () => getAvailableLanguagesForSpeaker(knownLanguages, isDmMode),
    [knownLanguages, isDmMode]
  );

  useEffect(() => {
    if (!availableLanguages.some((l) => l.name === language)) {
      setLanguage(availableLanguages[0]?.name ?? "Común");
    }
  }, [availableLanguages, language]);

  const filtered = messages.filter((m) => tab === "all" || m.channel === tab);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [filtered.length, tab]);

  const sendChat = (channel: ChatChannel, rawText: string, lang?: string) => {
    setChatError(null);
    const sender = isDmMode ? "DM" : viewer?.name ?? ownSheet?.name ?? user?.name ?? "Jugador";
    if (activeCampaignId && user) {
      void authFetch("/api/vtt/actions", {
        method: "POST",
        body: JSON.stringify({
          campaignId: activeCampaignId,
          action: { type: "send_message", rawText, channel, language: lang, senderName: sender },
        }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            setChatError(data.error || "No se pudo enviar el mensaje.");
          }
        })
        .catch(() => addMessage({ sender, channel, language: lang, rawText }));
    } else {
      addMessage({ sender, channel, language: lang, rawText });
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    sendChat(
      language !== "Común" ? "language" : "general",
      text,
      language !== "Común" ? language : undefined
    );
    setDraft("");
  };

  return (
    <div className="flex h-full flex-col gap-1.5 p-2 text-xs">
      <div className="flex items-center justify-between gap-1">
        <div className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`dm-btn-press rounded px-1.5 py-0.5 text-[10px] font-medium ${
                tab === t.id
                  ? "bg-amber-500/25 text-amber-200"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => sendChat("general", `d20 = ${rollD20().total}`)}
            className="dm-btn-press flex items-center gap-0.5 rounded border border-slate-700 px-1 text-[10px] text-slate-300 hover:border-amber-400"
          >
            <Dices className="h-2.5 w-2.5" /> d20
          </button>
          <button
            type="button"
            onClick={() => sendChat("combat", `2d6 = ${rollDiceFormula("2d6").breakdown}`)}
            className="dm-btn-press rounded border border-slate-700 px-1 text-[10px] text-slate-300 hover:border-amber-400"
          >
            2d6
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-1.5 overflow-y-auto scroll-smooth pr-1">
        {filtered.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-slate-500">
            Sin eventos todavía.
          </p>
        ) : (
          filtered.map((msg) => {
            const projected = msg.serverProjected
              ? {
                  renderedText: msg.rawText,
                  understands: msg.serverProjected.understands,
                  knowsScript: msg.serverProjected.knowsScript,
                  scriptName: msg.language,
                }
              : projectMessageForRecipient({
                  rawText: msg.rawText,
                  language: msg.language,
                  recipientRole: isDmMode ? "dm" : "player",
                  recipientKnownLanguages: knownLanguages,
                });

            return (
              <div key={msg.id} className="rounded border border-slate-800/80 bg-slate-900/70 px-2 py-1 leading-snug">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-amber-300">{msg.sender}</span>
                  {msg.language && (
                    <span className="rounded bg-purple-500/20 px-1 py-0 text-[9px] text-purple-200">
                      {msg.language}
                    </span>
                  )}
                  {!projected.understands && projected.knowsScript && (
                    <span className="text-[9px] text-sky-300">
                      (reconoces {projected.scriptName})
                    </span>
                  )}
                </div>
                <p className={projected.understands ? "text-slate-200" : "font-serif tracking-wider text-purple-200"}>
                  {projected.renderedText}
                </p>
              </div>
            );
          })
        )}
      </div>

      {chatError && (
        <p className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-200">
          {chatError}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1">
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="h-7 max-w-[96px] rounded border border-slate-700 bg-slate-900 px-1 text-[10px] text-slate-200"
          title={isDmMode ? "Todos los idiomas (DM)" : "Idiomas que domina tu personaje"}
        >
          {availableLanguages.map((l) => (
            <option key={l.id} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Escribir mensaje..."
          className="h-7 min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-2 text-[11px] text-slate-100 outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          className="dm-btn-press flex h-7 w-7 items-center justify-center rounded border border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
          title="Enviar"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
