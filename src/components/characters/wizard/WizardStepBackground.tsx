"use client";

import Link from "next/link";
import { BookOpen, Globe, Plus, ShieldCheck } from "lucide-react";
import {
  BUILTIN_ALIGNMENTS,
  BUILTIN_LANGUAGES,
  type BackgroundDefinition,
  type ClassSkillRule,
  type LanguageDefinition,
} from "@engine";

interface Props {
  backgrounds: readonly BackgroundDefinition[];
  selectedBackgroundId: string;
  onSelectBackground: (id: string) => void;
  className: string;
  classSkillRule: ClassSkillRule;
  selectedClassSkills: readonly string[];
  onToggleClassSkill: (skill: string) => void;
  alignment: string;
  onSelectAlignment: (name: string) => void;
  defaultLanguages: readonly string[];
  bonusLanguagesAllowed: number;
  selectedBonusLanguages: readonly string[];
  onToggleBonusLanguage: (langName: string) => void;
  bonusLanguageOptions?: readonly LanguageDefinition[];
}

export function WizardStepBackground(p: Props) {
  const activeBg =
    p.backgrounds.find((b) => b.id === p.selectedBackgroundId) ?? p.backgrounds[0];
  const bgSkillSet = new Set(activeBg?.skillProficiencies ?? []);
  const activeAlign =
    BUILTIN_ALIGNMENTS.find((a) => a.name === p.alignment) ?? BUILTIN_ALIGNMENTS[1]!;
  const langPool =
    p.bonusLanguageOptions ?? BUILTIN_LANGUAGES.filter((l) => l.type !== "secret");
  const availableBonusLangs = langPool.filter(
    (l) => !p.defaultLanguages.includes(l.name)
  );

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-200 uppercase">
            <BookOpen className="h-3.5 w-3.5 text-amber-400" /> Trasfondo ({p.backgrounds.length})
          </h3>
          <Link href="/workshop" className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 hover:text-emerald-200">
            <Plus className="h-3 w-3" /> Crear trasfondo en el Taller
          </Link>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {p.backgrounds.map((bg) => (
            <button
              key={bg.id}
              type="button"
              onClick={() => p.onSelectBackground(bg.id)}
              className={`dm-card-interactive dm-btn-press rounded-xl border p-2.5 text-left ${
                bg.id === p.selectedBackgroundId
                  ? "border-amber-400 bg-amber-500/12"
                  : "border-slate-800 bg-slate-950/70 hover:border-slate-600"
              }`}
            >
              <p className="text-xs font-semibold text-white">{bg.name}</p>
              <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">{bg.skillProficiencies.join(", ")}</p>
              <p className="mt-1 text-[10px] text-amber-300">
                {bg.startingGold} po{bg.bonusLanguagesCount > 0 ? ` · +${bg.bonusLanguagesCount} id.` : ""}
              </p>
            </button>
          ))}
        </div>

        {activeBg && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <p className="font-semibold text-amber-200">{activeBg.name} — {activeBg.tagline}</p>
            <p className="mt-1 text-slate-300">{activeBg.description}</p>
            <p className="mt-1.5 text-slate-300">
              <strong className="text-white">Rasgo ({activeBg.feature.name}):</strong> {activeBg.feature.description}
            </p>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-200 uppercase">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Competencias de {p.className}
          </h3>
          <span className={`tabular-nums text-[11px] font-semibold ${p.selectedClassSkills.length === p.classSkillRule.count ? "text-emerald-300" : "text-amber-300"}`}>
            Elegidas: {p.selectedClassSkills.length}/{p.classSkillRule.count}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {p.classSkillRule.options.map((skill) => {
            const fromBg = bgSkillSet.has(skill);
            const selected = p.selectedClassSkills.includes(skill);
            const disabled = fromBg || (!selected && p.selectedClassSkills.length >= p.classSkillRule.count);
            return (
              <button
                key={skill}
                type="button"
                disabled={disabled}
                onClick={() => p.onToggleClassSkill(skill)}
                className={`dm-btn-press rounded-full border px-2.5 py-1 text-[11px] ${
                  fromBg
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-200 opacity-80"
                    : selected
                      ? "border-emerald-400 bg-emerald-500/25 text-emerald-100"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/50 disabled:opacity-40"
                }`}
              >
                {skill}{fromBg ? " (trasfondo)" : ""}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-slate-200 uppercase">Alineamiento</h3>
        <div className="grid grid-cols-3 gap-1.5">
          {BUILTIN_ALIGNMENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => p.onSelectAlignment(a.name)}
              className={`dm-btn-press rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                a.name === p.alignment ? "border-sky-400 bg-sky-500/20 text-sky-100" : "border-slate-800 bg-slate-950/60 text-slate-300"
              }`}
            >
              {a.name}
            </button>
          ))}
        </div>
        <p className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-1.5 text-[11px] text-slate-400">
          <strong className="text-sky-200">{activeAlign.title}:</strong> {activeAlign.summary}
        </p>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-200 uppercase">
            <Globe className="h-3.5 w-3.5 text-purple-400" /> Idiomas (Polyglot 2.0)
          </h3>
          <span className="tabular-nums text-[11px] text-purple-200">
            Adicionales: {p.selectedBonusLanguages.length}/{p.bonusLanguagesAllowed}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          {p.defaultLanguages.map((lang) => (
            <span key={lang} className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-emerald-200">
              {lang} (base)
            </span>
          ))}
        </div>
        {p.bonusLanguagesAllowed > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {availableBonusLangs.map((lang) => {
              const selected = p.selectedBonusLanguages.includes(lang.name);
              const disabled = !selected && p.selectedBonusLanguages.length >= p.bonusLanguagesAllowed;
              return (
                <button
                  key={lang.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => p.onToggleBonusLanguage(lang.name)}
                  className={`dm-btn-press rounded-full border px-2.5 py-1 text-[11px] ${
                    selected
                      ? "border-purple-400 bg-purple-500/25 text-purple-100"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-purple-500/50 disabled:opacity-40"
                  }`}
                >
                  {lang.name} <span className="text-[10px] text-slate-500">({lang.script})</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
