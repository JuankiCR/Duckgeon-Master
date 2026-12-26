import { z } from "zod";

export const AlignmentDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  orderAxis: z.enum(["Legal", "Neutral", "Caótico"]),
  moralAxis: z.enum(["Bueno", "Neutral", "Malvado"]),
  summary: z.string().min(1),
  creed: z.string().min(1),
});
export type AlignmentDefinition = z.infer<typeof AlignmentDefinitionSchema>;

export const BUILTIN_ALIGNMENTS: readonly AlignmentDefinition[] = [
  {
    id: "legal-bueno",
    name: "Legal Bueno",
    title: "El Cruzado Justiciero",
    orderAxis: "Legal",
    moralAxis: "Bueno",
    summary: "Honor, disciplina y respeto a leyes justas para proteger a los indefensos.",
    creed: "«La ley existe para proteger a quienes no pueden defenderse.»",
  },
  {
    id: "neutral-bueno",
    name: "Neutral Bueno",
    title: "El Benefactor Altruista",
    orderAxis: "Neutral",
    moralAxis: "Bueno",
    summary: "Antepone el bienestar ajeno sin atarse ciegamente a normas ni rebeldías.",
    creed: "«Ayudo porque es lo correcto.»",
  },
  {
    id: "caotico-bueno",
    name: "Caótico Bueno",
    title: "El Rebelde Compasivo",
    orderAxis: "Caótico",
    moralAxis: "Bueno",
    summary: "Lucha por la libertad individual y el bien común frente a tiranos.",
    creed: "«La verdadera libertad y la compasión residen en el alma indomable.»",
  },
  {
    id: "legal-neutral",
    name: "Legal Neutral",
    title: "El Juez Imparcial",
    orderAxis: "Legal",
    moralAxis: "Neutral",
    summary: "Prioriza el orden, el deber y la tradición por encima de lo emocional.",
    creed: "«Sin leyes ni disciplina solo queda el caos.»",
  },
  {
    id: "neutral-autentico",
    name: "Neutral Auténtico",
    title: "El Custodio del Equilibrio",
    orderAxis: "Neutral",
    moralAxis: "Neutral",
    summary: "Evita los extremos; busca sentido común, equilibrio y supervivencia.",
    creed: "«El cosmos sobrevive gracias al equilibrio de todas las fuerzas.»",
  },
  {
    id: "caotico-neutral",
    name: "Caótico Neutral",
    title: "El Espíritu Libre",
    orderAxis: "Caótico",
    moralAxis: "Neutral",
    summary: "Valora su independencia por encima de todo; sigue sus impulsos.",
    creed: "«Mi vida me pertenece a mí y a nadie más.»",
  },
  {
    id: "legal-malvado",
    name: "Legal Malvado",
    title: "El Tirano Metódico",
    orderAxis: "Legal",
    moralAxis: "Malvado",
    summary: "Usa contratos, jerarquías y normas para acumular poder y dominio.",
    creed: "«La ley es el instrumento definitivo del poder.»",
  },
  {
    id: "neutral-malvado",
    name: "Neutral Malvado",
    title: "El Depredador Pragmático",
    orderAxis: "Neutral",
    moralAxis: "Malvado",
    summary: "Egoísmo frío sin escrúpulos; coopera o traiciona según conveniencia.",
    creed: "«El mundo se divide en cazadores y presas.»",
  },
  {
    id: "caotico-malvado",
    name: "Caótico Malvado",
    title: "El Heraldo de la Destrucción",
    orderAxis: "Caótico",
    moralAxis: "Malvado",
    summary: "Guiado por impulsos violentos, codicia y desprecio por el orden.",
    creed: "«El miedo es la única verdad.»",
  },
];

export function findAlignment(nameOrId: string): AlignmentDefinition {
  const norm = nameOrId.toLowerCase().trim();
  return (
    BUILTIN_ALIGNMENTS.find(
      (a) => a.name.toLowerCase() === norm || a.id.toLowerCase() === norm
    ) ?? BUILTIN_ALIGNMENTS[1]!
  );
}
