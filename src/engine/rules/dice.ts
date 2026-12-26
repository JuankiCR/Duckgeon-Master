export type RngFn = () => number;

const defaultRng: RngFn = () => Math.random();

function rollDie(sides: number, rng: RngFn): number {
  return Math.floor(rng() * sides) + 1;
}

export interface D20RollOptions {
  mode?: "normal" | "advantage" | "disadvantage";
  modifier?: number;
  rng?: RngFn;
}

export interface D20RollResult {
  natural: number;
  rolls: number[];
  modifier: number;
  total: number;
  isCriticalHit: boolean;
  isCriticalFail: boolean;
}

export function rollD20(options: D20RollOptions = {}): D20RollResult {
  const mode = options.mode ?? "normal";
  const modifier = options.modifier ?? 0;
  const rng = options.rng ?? defaultRng;

  const first = rollDie(20, rng);
  const rolls = [first];
  let natural = first;

  if (mode !== "normal") {
    const second = rollDie(20, rng);
    rolls.push(second);
    natural = mode === "advantage" ? Math.max(first, second) : Math.min(first, second);
  }

  return {
    natural,
    rolls,
    modifier,
    total: natural + modifier,
    isCriticalHit: natural === 20,
    isCriticalFail: natural === 1,
  };
}

export interface DiceTermResult {
  notation: string;
  sign: 1 | -1;
  rolls: number[];
  subtotal: number;
}

export interface DiceFormulaResult {
  formula: string;
  isCrit: boolean;
  terms: DiceTermResult[];
  flatBonus: number;
  total: number;
  breakdown: string;
}

/**
 * Evalúa fórmulas de dados con múltiples términos (ej. "2d6+1d4+3", "1d8-1", "5").
 * En impacto crítico duplica la cantidad de dados de cada término, pero no los bonos fijos.
 */
export function rollDiceFormula(
  formula: string,
  options: { isCrit?: boolean; rng?: RngFn } = {}
): DiceFormulaResult {
  const isCrit = options.isCrit ?? false;
  const rng = options.rng ?? defaultRng;
  const clean = formula.replace(/\s+/g, "");

  if (!clean) {
    throw new Error("La fórmula de dados no puede estar vacía.");
  }

  const tokenRegex = /([+-]?)(\d*d\d+|\d+)/gi;
  const terms: DiceTermResult[] = [];
  let flatBonus = 0;
  let diceTotal = 0;
  let consumedLength = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(clean)) !== null) {
    const rawSign = match[1] ?? "+";
    const body = match[2]!;
    consumedLength += match[0].length;
    const sign: 1 | -1 = rawSign === "-" ? -1 : 1;

    if (body.toLowerCase().includes("d")) {
      const [rawCount, rawSides] = body.toLowerCase().split("d");
      const baseCount = rawCount ? parseInt(rawCount, 10) : 1;
      const sides = parseInt(rawSides ?? "", 10);
      if (!Number.isInteger(baseCount) || baseCount <= 0 || !Number.isInteger(sides) || sides <= 0) {
        throw new Error(`Término de dado inválido en "${formula}".`);
      }
      const count = isCrit ? baseCount * 2 : baseCount;
      const rolls: number[] = [];
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const r = rollDie(sides, rng);
        rolls.push(r);
        sum += r;
      }
      const subtotal = sign * sum;
      diceTotal += subtotal;
      terms.push({
        notation: `${count}d${sides}`,
        sign,
        rolls,
        subtotal,
      });
    } else {
      const flat = parseInt(body, 10);
      flatBonus += sign * flat;
    }
  }

  if (consumedLength !== clean.length) {
    throw new Error(`Fórmula de dados no válida: "${formula}".`);
  }

  const total = Math.max(0, diceTotal + flatBonus);
  const parts: string[] = [];
  for (let i = 0; i < terms.length; i++) {
    const t = terms[i]!;
    const prefix = i === 0 ? (t.sign < 0 ? "-" : "") : t.sign < 0 ? " - " : " + ";
    parts.push(`${prefix}${t.notation}[${t.rolls.join("+")}]`);
  }
  if (flatBonus !== 0 || parts.length === 0) {
    const prefix =
      parts.length === 0 ? "" : flatBonus < 0 ? " - " : " + ";
    parts.push(`${prefix}${Math.abs(flatBonus)}`);
  }

  return {
    formula: clean,
    isCrit,
    terms,
    flatBonus,
    total,
    breakdown: `${parts.join("")} = ${total}`,
  };
}
