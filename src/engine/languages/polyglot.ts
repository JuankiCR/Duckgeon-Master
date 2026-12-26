import { ModuleRegistry } from "../extensibility/registry";

export type LanguageType = "standard" | "exotic" | "secret";

export type ScriptFamily =
  | "Común"
  | "Dethek"
  | "Espriano"
  | "Iokharic"
  | "Barazhad"
  | "Celestial"
  | "Jerga"
  | "Druídico"
  | "Profundo"
  | (string & {});

export interface LanguageDefinition {
  id: string; // slug normalizado
  name: string;
  type: LanguageType;
  script: ScriptFamily;
  typicalSpeakers: string;
  description: string;
  runes: readonly string[];
}

export const RUNIC_ALPHABETS: Record<string, readonly string[]> = {
  Común: [
    "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
    "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
  ],
  Dethek: [
    "ᚨ", "ᛒ", "ᚲ", "ᛞ", "ᛖ", "ᚠ", "ᚷ", "ᚺ", "ᛁ", "ᛃ", "ᚴ", "ᛚ", "ᛗ",
    "ᚾ", "ᛟ", "ᛈ", "ᛩ", "ᚱ", "ᛊ", "ᛏ", "ᛢ", "ᚡ", "ᚹ", "ᛪ", "ᛦ", "ᛉ",
  ],
  Espriano: [
    "ᚫ", "ᛐ", "ᛑ", "ᛓ", "ᛔ", "ᛕ", "ᛖ", "ᛗ", "ᛘ", "ᛙ", "ᛚ", "ᛛ", "ᛜ",
    "ᛝ", "ᛞ", "ᛟ", "ᚪ", "ᚬ", "ᚭ", "ᚮ", "ᚯ", "ᚰ", "ᚱ", "ᚷ", "ᚹ", "ᛡ",
  ],
  Iokharic: [
    "⌬", "⏣", "⎔", "⍟", "⎚", "⌗", "⏢", "⌖", "⍎", "⍕", "⍡", "⍢", "⍣",
    "⍤", "⍥", "⍨", "⍩", "⎈", "⎇", "⌥", "⎄", "⍰", "⍲", "⍱", "⍶", "⍷",
  ],
  Barazhad: [
    "⛧", "⛥", "⛦", "⚚", "⚕", "⚝", "⚞", "⚟", "☠", "☣", "☢", "⚔", "⚡",
    "𐌰", "𐌱", "𐌲", "𐌳", "𐌴", "𐌵", "𐌶", "𐌷", "𐌸", "𐌹", "𐌺", "𐌻", "𐌼",
  ],
  Celestial: [
    "✧", "✦", "◈", "⟡", "☍", "☌", "☉", "☽", "☾", "♁", "♃", "♄", "♅",
    "♆", "♇", "♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒",
  ],
  Jerga: [
    "⚑", "⚐", "✂", "✁", "✄", "✃", "⚖", "🗝", "🗡", "⚔", "⛏", "⚓", "⚙",
    "⚰", "⚱", "⚡", "✕", "✖", "✗", "✘", "✦", "☩", "⚚", "⚖", "⚲", "♟",
  ],
  Druídico: [
    "☘", "⚘", "ꕤ", "❀", "✿", "❁", "❃", "❋", "❊", "❉", "᯽", "ꕥ", "✵",
    "✹", "✸", "✷", "✶", "֍", "֎", "𖡡", "𖡢", "𖡣", "𖣔", "𖣘", "𖤓", "𖤍",
  ],
  Profundo: [
    "𖠁", "𖠂", "𖠃", "𖠄", "𖠅", "𖠆", "𖠇", "𖠈", "𖠉", "𖠊", "𖠋", "𖠌", "𖠍",
    "𖠎", "𖠏", "𖠐", "𖠑", "𖠒", "𖠓", "𖠔", "𖠕", "𖠖", "𖠗", "𖠘", "𖠙", "𖠚",
  ],
};

export const BUILTIN_LANGUAGES: readonly LanguageDefinition[] = [
  { id: "comun", name: "Común", type: "standard", script: "Común", typicalSpeakers: "Humanos y razas civilizadas", description: "Lengua franca universal.", runes: RUNIC_ALPHABETS.Común! },
  { id: "elfico", name: "Élfico", type: "standard", script: "Espriano", typicalSpeakers: "Elfos, semielfos, feéricos", description: "Lengua melódica y poética.", runes: RUNIC_ALPHABETS.Espriano! },
  { id: "enano", name: "Enano", type: "standard", script: "Dethek", typicalSpeakers: "Enanos", description: "Lengua gutural grabada en piedra.", runes: RUNIC_ALPHABETS.Dethek! },
  { id: "gigante", name: "Gigante", type: "standard", script: "Dethek", typicalSpeakers: "Ogros, gigantes, ettins", description: "Dialecto arcaico emparentado con el Dethek.", runes: RUNIC_ALPHABETS.Dethek! },
  { id: "gnomo", name: "Gnomo", type: "standard", script: "Dethek", typicalSpeakers: "Gnomos", description: "Rápido y rico en términos técnicos.", runes: RUNIC_ALPHABETS.Dethek! },
  { id: "trasgo", name: "Trasgo", type: "standard", script: "Dethek", typicalSpeakers: "Goblins, osgos, hobgoblins", description: "Lengua áspera y cortante.", runes: RUNIC_ALPHABETS.Dethek! },
  { id: "mediano", name: "Mediano", type: "standard", script: "Común", typicalSpeakers: "Medianos", description: "Lengua hogareña de tradición oral.", runes: RUNIC_ALPHABETS.Común! },
  { id: "orco", name: "Orco", type: "standard", script: "Dethek", typicalSpeakers: "Orcos y semiorcos", description: "Consonantes duras y ritmos de guerra.", runes: RUNIC_ALPHABETS.Dethek! },
  { id: "draconido", name: "Dracónico", type: "exotic", script: "Iokharic", typicalSpeakers: "Dragones, dracónidos, kobolds", description: "Lengua arcana antigua de glifos Iokharic.", runes: RUNIC_ALPHABETS.Iokharic! },
  { id: "infernal", name: "Infernal", type: "exotic", script: "Barazhad", typicalSpeakers: "Diablos, tieflings", description: "Lengua precisa y legalista.", runes: RUNIC_ALPHABETS.Barazhad! },
  { id: "abisal", name: "Abisal", type: "exotic", script: "Barazhad", typicalSpeakers: "Demonios y seres del Abismo", description: "Lengua disonante y caótica.", runes: RUNIC_ALPHABETS.Barazhad! },
  { id: "celestial", name: "Celestial", type: "exotic", script: "Celestial", typicalSpeakers: "Ángeles, devas, aasimar", description: "Lengua armónica de los Planos Superiores.", runes: RUNIC_ALPHABETS.Celestial! },
  { id: "primordial", name: "Primordial", type: "exotic", script: "Dethek", typicalSpeakers: "Elementales y genasíes", description: "Voz de piedra, fuego, viento y agua.", runes: RUNIC_ALPHABETS.Dethek! },
  { id: "silvano", name: "Silvano", type: "exotic", script: "Espriano", typicalSpeakers: "Hadas, dríadas, seres feéricos", description: "Lengua etérea de los bosques antiguos.", runes: RUNIC_ALPHABETS.Espriano! },
  { id: "infracomun", name: "Infracomún", type: "exotic", script: "Espriano", typicalSpeakers: "Drow, duergar, habitantes de la Infraoscuridad", description: "Dialecto sombrío subterráneo.", runes: RUNIC_ALPHABETS.Espriano! },
  { id: "habla-profundidades", name: "Habla de las Profundidades", type: "exotic", script: "Profundo", typicalSpeakers: "Aboleths, contempladores, aberraciones", description: "Lengua alienígena y vibratoria.", runes: RUNIC_ALPHABETS.Profundo! },
  { id: "jerga-ladrones", name: "Jerga de Ladrones", type: "secret", script: "Jerga", typicalSpeakers: "Pícaros y contrabandistas", description: "Marcas y dobles sentidos gremiales.", runes: RUNIC_ALPHABETS.Jerga! },
  { id: "druidico", name: "Druídico", type: "secret", script: "Druídico", typicalSpeakers: "Druidas iniciados", description: "Lengua secreta de los círculos sagrados.", runes: RUNIC_ALPHABETS.Druídico! },
];

export type LanguageRegistry = ModuleRegistry<string, LanguageDefinition>;

export function createDefaultLanguageRegistry(): LanguageRegistry {
  return new ModuleRegistry<string, LanguageDefinition>(BUILTIN_LANGUAGES);
}

const DEFAULT_LANGUAGE_REGISTRY = createDefaultLanguageRegistry();

export function normalizeLanguageName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function findLanguage(
  nameOrSlug?: string,
  registry: LanguageRegistry = DEFAULT_LANGUAGE_REGISTRY
): LanguageDefinition | undefined {
  if (!nameOrSlug) return undefined;
  const norm = normalizeLanguageName(nameOrSlug);
  return registry
    .list()
    .find(
      (l) =>
        normalizeLanguageName(l.id) === norm ||
        normalizeLanguageName(l.name) === norm
    );
}

export function canUnderstandLanguage(
  knownLanguages: readonly string[] | undefined,
  targetLanguage?: string
): boolean {
  if (!targetLanguage) return true;
  const normTarget = normalizeLanguageName(targetLanguage);
  if (normTarget === "comun") return true;
  if (!knownLanguages || knownLanguages.length === 0) return false;
  return knownLanguages.some((l) => normalizeLanguageName(l) === normTarget);
}

export function knowsScriptOfLanguage(
  knownLanguages: readonly string[] | undefined,
  targetLanguage?: string,
  registry: LanguageRegistry = DEFAULT_LANGUAGE_REGISTRY
): { knowsScript: boolean; scriptName?: ScriptFamily } {
  if (!targetLanguage) return { knowsScript: true, scriptName: "Común" };
  const targetDef = findLanguage(targetLanguage, registry);
  if (!targetDef) return { knowsScript: false };
  if (targetDef.script === "Común") {
    return { knowsScript: true, scriptName: "Común" };
  }
  if (!knownLanguages || knownLanguages.length === 0) {
    return { knowsScript: false, scriptName: targetDef.script };
  }
  for (const known of knownLanguages) {
    const knownDef = findLanguage(known, registry);
    if (knownDef && knownDef.script === targetDef.script) {
      return { knowsScript: true, scriptName: targetDef.script };
    }
  }
  return { knowsScript: false, scriptName: targetDef.script };
}

/**
 * Cifra texto de forma determinista usando el alfabeto rúnico del idioma.
 * Preserva espacios, números, puntuación y saltos de línea.
 */
export function scrambleText(
  text: string,
  languageName: string,
  registry: LanguageRegistry = DEFAULT_LANGUAGE_REGISTRY
): string {
  if (!text) return "";
  const lang = findLanguage(languageName, registry);
  if (!lang || lang.script === "Común" || lang.runes.length === 0) {
    return text;
  }

  const seed = lang.name
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  let out = "";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const code = ch.charCodeAt(0);
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      const idx = code >= 97 ? code - 97 : code - 65;
      out += lang.runes[(idx + (seed % 7)) % lang.runes.length];
    } else if (code >= 192 && code <= 255) {
      out += lang.runes[(code + seed) % lang.runes.length];
    } else {
      out += ch;
    }
  }
  return out;
}

export interface ProjectMessageInput {
  rawText: string;
  language?: string;
  recipientRole: "dm" | "player";
  recipientKnownLanguages?: readonly string[];
  registry?: LanguageRegistry;
}

export interface ProjectedMessage {
  renderedText: string;
  language?: string;
  understands: boolean;
  knowsScript: boolean;
  scriptName?: ScriptFamily;
}

/**
 * Proyección Zero-Leak de Polyglot 2.0 (para ejecutar en servidor antes de publicar a `player_messages`).
 * Si el destinatario es un jugador que no domina el idioma, el objeto devuelto
 * JAMÁS incluye el texto original sin cifrar.
 */
export function projectMessageForRecipient(
  input: ProjectMessageInput
): ProjectedMessage {
  const registry = input.registry ?? DEFAULT_LANGUAGE_REGISTRY;
  const lang = input.language;

  if (!lang || normalizeLanguageName(lang) === "comun") {
    return {
      renderedText: input.rawText,
      language: lang,
      understands: true,
      knowsScript: true,
      scriptName: "Común",
    };
  }

  const scriptInfo = knowsScriptOfLanguage(
    input.recipientKnownLanguages,
    lang,
    registry
  );

  if (input.recipientRole === "dm") {
    return {
      renderedText: input.rawText,
      language: lang,
      understands: true,
      knowsScript: true,
      scriptName: scriptInfo.scriptName,
    };
  }

  const understands = canUnderstandLanguage(input.recipientKnownLanguages, lang);
  return {
    renderedText: understands
      ? input.rawText
      : scrambleText(input.rawText, lang, registry),
    language: lang,
    understands,
    knowsScript: understands ? true : scriptInfo.knowsScript,
    scriptName: scriptInfo.scriptName,
  };
}

export function getDefaultLanguagesForRace(raceName: string): string[] {
  const norm = normalizeLanguageName(raceName);
  if (norm.includes("elfo") || norm.includes("elf")) return ["Común", "Élfico"];
  if (norm.includes("enano") || norm.includes("dwarf")) return ["Común", "Enano"];
  if (norm.includes("mediano") || norm.includes("halfling")) return ["Común", "Mediano"];
  if (norm.includes("dracon") || norm.includes("dragonborn")) return ["Común", "Dracónico"];
  if (norm.includes("gnomo") || norm.includes("gnome")) return ["Común", "Gnomo"];
  if (norm.includes("orco") || norm.includes("orc")) return ["Común", "Orco"];
  if (norm.includes("tiflin") || norm.includes("tiefling")) return ["Común", "Infernal"];
  return ["Común"];
}

export function getBonusLanguagesCount(
  raceName: string,
  backgroundName: string
): number {
  let count = 0;
  const normRace = normalizeLanguageName(raceName);
  const normBg = normalizeLanguageName(backgroundName);

  if (normRace.includes("humano") || normRace.includes("human")) count += 1;
  if (normRace.includes("alto elfo") || normRace.includes("high elf")) count += 1;

  if (normBg.includes("acolito") || normBg.includes("acolyte")) count += 2;
  if (normBg.includes("sabio") || normBg.includes("erudito") || normBg.includes("sage")) count += 2;
  if (normBg.includes("forastero") || normBg.includes("outlander")) count += 1;
  if (normBg.includes("noble")) count += 1;
  if (normBg.includes("gremio") || normBg.includes("guild")) count += 1;

  return count;
}

export function canSpeakerUseLanguage(params: {
  language?: string | null;
  knownLanguages: readonly string[];
  isDm: boolean;
}): boolean {
  if (params.isDm) return true;
  const lang = params.language?.trim();
  if (!lang || normalizeLanguageName(lang) === "comun") return true;
  return canUnderstandLanguage(params.knownLanguages, lang);
}

export function getAvailableLanguagesForSpeaker(
  knownLanguages: readonly string[],
  isDm: boolean
): readonly LanguageDefinition[] {
  if (isDm) return BUILTIN_LANGUAGES;
  const matched = BUILTIN_LANGUAGES.filter((l) =>
    canUnderstandLanguage(knownLanguages, l.name)
  );
  if (matched.length > 0) return matched;
  const comun = BUILTIN_LANGUAGES.find((l) => l.id === "comun");
  return comun ? [comun] : BUILTIN_LANGUAGES.slice(0, 1);
}
