import { z } from "zod";
import { ModuleRegistry } from "../extensibility/registry";

export const BackgroundEquipmentItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().int().min(1).default(1),
  weightLbs: z.number().min(0).default(0),
  category: z.string().default("Objeto de Trasfondo"),
  description: z.string().default(""),
});
export type BackgroundEquipmentItem = z.infer<
  typeof BackgroundEquipmentItemSchema
>;

export const BackgroundDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tagline: z.string().default(""),
  description: z.string().default(""),
  skillProficiencies: z.array(z.string().min(1)).default([]),
  toolOrLanguageProficiencies: z.string().default(""),
  bonusLanguagesCount: z.number().int().min(0).max(4).default(0),
  feature: z.object({
    name: z.string().min(1),
    description: z.string().min(1),
  }),
  startingGold: z.number().int().min(0).default(10),
  startingEquipment: z.array(BackgroundEquipmentItemSchema).default([]),
});
export type BackgroundDefinition = z.infer<typeof BackgroundDefinitionSchema>;

/**
 * Los 8 trasfondos oficiales migrados íntegramente de v1 (`characterBackgrounds.ts`).
 * Extensible en tiempo de ejecución vía `BackgroundRegistry` y `/workshop`.
 */
export const BUILTIN_BACKGROUNDS: readonly BackgroundDefinition[] = [
  {
    id: "acolito",
    name: "Acólito",
    tagline: "Servidor devoto de templos, ritos y divinidades",
    description:
      "Has pasado tu juventud enclaustrado en el servicio de un templo, realizando ritos sagrados, entonando oraciones y ofreciendo sacrificios en honor a tu deidad.",
    skillProficiencies: ["Intuición", "Religión"],
    toolOrLanguageProficiencies: "Dos idiomas adicionales a tu elección",
    bonusLanguagesCount: 2,
    feature: {
      name: "Refugio de los Fieles",
      description:
        "Tú y tus compañeros pueden recibir alojamiento, comida y primeros auxilios gratuitos en templos de tu fe.",
    },
    startingGold: 15,
    startingEquipment: [
      { name: "Símbolo sagrado", quantity: 1, weightLbs: 1, category: "Objeto de Trasfondo", description: "Emblema bendecido de tu orden." },
      { name: "Libro de oraciones", quantity: 1, weightLbs: 5, category: "Objeto de Trasfondo", description: "Cánticos sagrados y dogmas." },
      { name: "Varitas de incienso", quantity: 5, weightLbs: 0.1, category: "Consumible", description: "Incienso ceremonial." },
      { name: "Vestiduras sacerdotales", quantity: 1, weightLbs: 4, category: "Ropa", description: "Hábito con los colores de tu religión." },
      { name: "Ropa común", quantity: 1, weightLbs: 3, category: "Ropa", description: "Prendas humildes de viaje." },
      { name: "Bolsita de limosnas", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Bolsa con tus 15 po iniciales." },
    ],
  },
  {
    id: "soldado",
    name: "Soldado",
    tagline: "Veterano templado en la disciplina de la guerra y los ejércitos",
    description:
      "Aprendiste a marchar en formación, a confiar en tus camaradas de armas y a no flaquear ante el choque del acero.",
    skillProficiencies: ["Atletismo", "Intimidación"],
    toolOrLanguageProficiencies: "Un juego de azar y vehículos (terrestres)",
    bonusLanguagesCount: 0,
    feature: {
      name: "Rango Militar",
      description:
        "Conservas influencia sobre soldados leales a tu antiguo ejército y acceso a guarniciones y suministros básicos.",
    },
    startingGold: 10,
    startingEquipment: [
      { name: "Insignia militar de rango", quantity: 1, weightLbs: 0.1, category: "Objeto de Trasfondo", description: "Certifica tu cargo." },
      { name: "Trofeo de enemigo caído", quantity: 1, weightLbs: 0.5, category: "Objeto de Trasfondo", description: "Daga rota o estandarte." },
      { name: "Juego de dados de hueso", quantity: 1, weightLbs: 0.2, category: "Herramienta", description: "Dados de campaña." },
      { name: "Ropa común", quantity: 1, weightLbs: 3, category: "Ropa", description: "Camisa y botas de marcha." },
      { name: "Bolsa de cinto de cuero", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Guarda tus 10 po." },
    ],
  },
  {
    id: "erudito",
    name: "Erudito",
    tagline: "Buscador de secretos arcanos e históricos del multiverso",
    description:
      "Pasaste años en bibliotecas y torres de hechicería descifrando manuscritos sobre magia, historia y cosmología.",
    skillProficiencies: ["Arcanos", "Historia"],
    toolOrLanguageProficiencies: "Dos idiomas adicionales a tu elección",
    bonusLanguagesCount: 2,
    feature: {
      name: "Investigador de Saberes",
      description:
        "Si no conoces un dato arcano o histórico, sabes en qué biblioteca, manuscrito o sabio encontrarlo.",
    },
    startingGold: 10,
    startingEquipment: [
      { name: "Tinta negra y pluma", quantity: 1, weightLbs: 0.5, category: "Herramienta", description: "Para registrar mapas y notas." },
      { name: "Cuchillo para pergamino", quantity: 1, weightLbs: 0.5, category: "Herramienta", description: "Navaja de escriba." },
      { name: "Carta de colega difunto", quantity: 1, weightLbs: 0.1, category: "Objeto de Trasfondo", description: "Un misterio sin resolver." },
      { name: "Ropa común", quantity: 1, weightLbs: 3, category: "Ropa", description: "Ropa sobria de estudioso." },
      { name: "Bolsa de cinto", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Guarda tus 10 po." },
    ],
  },
  {
    id: "criminal",
    name: "Criminal",
    tagline: "Especialista en sortear la ley desde los callejones oscuros",
    description:
      "Has sobrevivido en el bajo mundo mediante sigilo, audacia y una red de contactos clandestinos.",
    skillProficiencies: ["Engaño", "Sigilo"],
    toolOrLanguageProficiencies: "Un juego de azar y herramientas de ladrón",
    bonusLanguagesCount: 0,
    feature: {
      name: "Contacto Criminal",
      description:
        "Tienes un enlace de confianza en la red de ladrones y contrabandistas para enviar o recibir mensajes.",
    },
    startingGold: 15,
    startingEquipment: [
      { name: "Palanca de hierro", quantity: 1, weightLbs: 5, category: "Herramienta", description: "Para forzar cerraduras y trampillas." },
      { name: "Herramientas de ladrón", quantity: 1, weightLbs: 1, category: "Herramienta", description: "Ganzúas y tenazas." },
      { name: "Ropa oscura con capucha", quantity: 1, weightLbs: 3, category: "Ropa", description: "Ideal para sombras nocturnas." },
      { name: "Bolsa oculta", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Esconde tus 15 po." },
    ],
  },
  {
    id: "heroe-del-pueblo",
    name: "Héroe del Pueblo",
    tagline: "Campeón humilde nacido de la gente común frente a la tiranía",
    description:
      "Un acto de valor inquebrantable frente a una amenaza te convirtió en la esperanza del pueblo llano.",
    skillProficiencies: ["Trato con Animales", "Supervivencia"],
    toolOrLanguageProficiencies: "Herramientas de artesano y vehículos (terrestres)",
    bonusLanguagesCount: 0,
    feature: {
      name: "Hospitalidad Rústica",
      description:
        "Los campesinos y aldeanos te albergan, alimentan y ocultan de tiranos cuando lo necesitas.",
    },
    startingGold: 10,
    startingEquipment: [
      { name: "Herramientas de artesano", quantity: 1, weightLbs: 5, category: "Herramienta", description: "Del oficio de tu aldea." },
      { name: "Pala de hierro", quantity: 1, weightLbs: 5, category: "Herramienta", description: "Para acampar o cavar." },
      { name: "Olla de hierro", quantity: 1, weightLbs: 10, category: "Aventura", description: "Cocina de campamento." },
      { name: "Ropa común", quantity: 1, weightLbs: 3, category: "Ropa", description: "Ropa campesina resistente." },
      { name: "Bolsa de cinto", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Guarda tus 10 po." },
    ],
  },
  {
    id: "noble",
    name: "Noble",
    tagline: "Heredero de blasones, alta cuna e influencias políticas",
    description:
      "Creciste entre cortesías palaciegas y la certeza de que tu linaje porta honor, privilegios y deberes.",
    skillProficiencies: ["Historia", "Persuasión"],
    toolOrLanguageProficiencies: "Un juego de mesa y un idioma adicional",
    bonusLanguagesCount: 1,
    feature: {
      name: "Posición de Privilegio",
      description:
        "La alta sociedad te recibe cordialmente y el pueblo común reconoce tu autoridad natural.",
    },
    startingGold: 25,
    startingEquipment: [
      { name: "Ropa fina de seda", quantity: 1, weightLbs: 6, category: "Ropa", description: "Prendas bordadas en oro." },
      { name: "Anillo con sello familiar", quantity: 1, weightLbs: 0.1, category: "Objeto de Trasfondo", description: "Para sellar decretos." },
      { name: "Árbol genealógico", quantity: 1, weightLbs: 0.2, category: "Objeto de Trasfondo", description: "Certifica tu linaje." },
      { name: "Monedero bordado", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Guarda tus 25 po." },
    ],
  },
  {
    id: "forastero",
    name: "Forastero",
    tagline: "Cazador indómito criado en tierras salvajes",
    description:
      "Creciste lejos de las murallas, rastreando bestias y aprendiendo las leyes implacables de la naturaleza.",
    skillProficiencies: ["Atletismo", "Supervivencia"],
    toolOrLanguageProficiencies: "Un instrumento musical y un idioma adicional",
    bonusLanguagesCount: 1,
    feature: {
      name: "Errante de la Naturaleza",
      description:
        "Posees gran memoria topográfica y encuentras alimento y agua para ti y hasta cinco aliados cada día.",
    },
    startingGold: 10,
    startingEquipment: [
      { name: "Bastón de viaje de roble", quantity: 1, weightLbs: 4, category: "Arma", description: "Apoyo de marcha." },
      { name: "Trampa de caza", quantity: 1, weightLbs: 25, category: "Herramienta", description: "Cepo de acero." },
      { name: "Trofeo de caza", quantity: 1, weightLbs: 1, category: "Objeto de Trasfondo", description: "Colmillos o garra." },
      { name: "Ropa de viajero", quantity: 1, weightLbs: 4, category: "Ropa", description: "Pieles y capa de lluvia." },
      { name: "Bolsa de piel", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Guarda tus 10 po." },
    ],
  },
  {
    id: "charlatan",
    name: "Charlatán",
    tagline: "Maestro del engaño, el disfraz y las falsas promesas",
    description:
      "Tienes mil rostros y un talento natural para convencer a otros de creer en tus mentiras más audaces.",
    skillProficiencies: ["Engaño", "Juego de Manos"],
    toolOrLanguageProficiencies: "Kit de disfraz y kit de falsificación",
    bonusLanguagesCount: 0,
    feature: {
      name: "Segunda Identidad Falsa",
      description:
        "Mantienes una identidad alternativa documentada con contactos y papeles para infiltrarte en gremios.",
    },
    startingGold: 15,
    startingEquipment: [
      { name: "Ropa fina elegante", quantity: 1, weightLbs: 6, category: "Ropa", description: "Traje llamativo." },
      { name: "Kit de disfraz", quantity: 1, weightLbs: 3, category: "Herramienta", description: "Pelucas, ceras y tintes." },
      { name: "Herramientas de estafa", quantity: 1, weightLbs: 1, category: "Herramienta", description: "Dados trucados y sellos." },
      { name: "Bolsa disimulada", quantity: 1, weightLbs: 0.5, category: "Contenedor", description: "Guarda tus 15 po." },
    ],
  },
];

export type BackgroundRegistry = ModuleRegistry<string, BackgroundDefinition>;

export function createDefaultBackgroundRegistry(): BackgroundRegistry {
  return new ModuleRegistry<string, BackgroundDefinition>(BUILTIN_BACKGROUNDS);
}

export function findBackground(
  nameOrId: string,
  registry?: BackgroundRegistry
): BackgroundDefinition | undefined {
  const list = registry ? registry.list() : BUILTIN_BACKGROUNDS;
  const norm = nameOrId
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  return list.find((b) => {
    const nName = b.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const nId = b.id.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return nName === norm || nId === norm;
  });
}
