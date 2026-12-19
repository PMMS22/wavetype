import type { FishRarity, FishSpeciesId } from '../types';

export const FISH_RARITIES: readonly FishRarity[] = ['common', 'rare', 'epic', 'legendary'];

export interface FishRarityConfig {
  readonly id: FishRarity;
  readonly label: string;
  readonly scorePerChar: number;
  readonly waveDip: number;
  readonly crossDurationMinMs: number;
  readonly crossDurationMaxMs: number;
  readonly startWeight: number;
  readonly endWeight: number;
}

export const FISH_RARITY_CONFIG: Readonly<Record<FishRarity, FishRarityConfig>> = {
  common: {
    id: 'common',
    label: 'Común',
    scorePerChar: 15,
    waveDip: 0.07,
    crossDurationMinMs: 4800,
    crossDurationMaxMs: 5800,
    startWeight: 0.68,
    endWeight: 0.48,
  },
  rare: {
    id: 'rare',
    label: 'Raro',
    scorePerChar: 25,
    waveDip: 0.11,
    crossDurationMinMs: 5200,
    crossDurationMaxMs: 6200,
    startWeight: 0.24,
    endWeight: 0.29,
  },
  epic: {
    id: 'epic',
    label: 'Épico',
    scorePerChar: 40,
    waveDip: 0.16,
    crossDurationMinMs: 5500,
    crossDurationMaxMs: 6500,
    startWeight: 0.07,
    endWeight: 0.17,
  },
  legendary: {
    id: 'legendary',
    label: 'Legendario',
    scorePerChar: 60,
    waveDip: 0.24,
    crossDurationMinMs: 5200,
    crossDurationMaxMs: 6200,
    startWeight: 0.01,
    endWeight: 0.06,
  },
};

export interface FishSpecies {
  readonly id: FishSpeciesId;
  readonly name: string;
  readonly rarity: FishRarity;
  readonly description: string;
}

export const FISH_SPECIES: readonly FishSpecies[] = [
  // Common (3)
  {
    id: 'sardina',
    name: 'Sardina',
    rarity: 'common',
    description: 'Ágil y plateada, viaja cerca de la espuma en busca de calma.',
  },
  {
    id: 'pez-payaso',
    name: 'Pez Payaso',
    rarity: 'common',
    description: 'De rayas naranjas brillantes, se asoma curioso entre las olas.',
  },
  {
    id: 'pez-globo',
    name: 'Pez Globo',
    rarity: 'common',
    description: 'Redondo y despistado, se hincha al mínimo sobresalto.',
  },
  // Rare (3)
  {
    id: 'pez-espada',
    name: 'Pez Espada',
    rarity: 'rare',
    description: 'Corta la corriente con su largo pico afilado a gran velocidad.',
  },
  {
    id: 'pez-angel',
    name: 'Pez Ángel',
    rarity: 'rare',
    description: 'Elegante y rayado, planea entre los rayos de luz marina.',
  },
  {
    id: 'manta-raya',
    name: 'Manta Raya',
    rarity: 'rare',
    description: 'Desliza sus amplias aletas como si volara bajo la superficie.',
  },
  // Epic (3)
  {
    id: 'pez-linterna',
    name: 'Pez Linterna',
    rarity: 'epic',
    description: 'Trae su propio farol bioluminiscente desde la fosa oscura.',
  },
  {
    id: 'pez-luna',
    name: 'Pez Luna',
    rarity: 'epic',
    description: 'Gigante sereno con aletas altísimas que refleja el cielo.',
  },
  {
    id: 'pez-remo',
    name: 'Pez Remo',
    rarity: 'epic',
    description: 'Cinta plateada de las profundidades con cresta carmesí.',
  },
  // Legendary (3)
  {
    id: 'celacanto',
    name: 'Celacanto',
    rarity: 'legendary',
    description: 'Fósil viviente acorazado de escamas azul zafiro ancestrales.',
  },
  {
    id: 'dragon-de-mar',
    name: 'Dragón de Mar',
    rarity: 'legendary',
    description: 'Danza envuelto en hojas flotantes que brillan como el oro.',
  },
  {
    id: 'koi-celestial',
    name: 'Koi Celestial',
    rarity: 'legendary',
    description: 'Espíritu marino dorado que calma la tormenta a su paso.',
  },
];

const SPECIES_BY_ID: ReadonlyMap<FishSpeciesId, FishSpecies> = new Map(
  FISH_SPECIES.map((species) => [species.id, species]),
);

const SPECIES_BY_RARITY: Readonly<Record<FishRarity, readonly FishSpecies[]>> = {
  common: FISH_SPECIES.filter((s) => s.rarity === 'common'),
  rare: FISH_SPECIES.filter((s) => s.rarity === 'rare'),
  epic: FISH_SPECIES.filter((s) => s.rarity === 'epic'),
  legendary: FISH_SPECIES.filter((s) => s.rarity === 'legendary'),
};

export function getFishSpecies(id: FishSpeciesId): FishSpecies {
  const species = SPECIES_BY_ID.get(id);
  if (!species) {
    throw new Error(`Unknown fish species: ${id}`);
  }
  return species;
}

export function getSpeciesByRarity(rarity: FishRarity): readonly FishSpecies[] {
  return SPECIES_BY_RARITY[rarity];
}

/**
 * Curated long (10–14 letter) Spanish words carrying accents, ñ, or ü,
 * reserved exclusively for Legendary fish targets without altering WORD_BANK_BANDS.
 */
export const LEGENDARY_FISH_WORDS: readonly string[] = [
  'administración',
  'característica',
  'clasificación',
  'comparación',
  'concentración',
  'configuración',
  'consideración',
  'contaminación',
  'coordinación',
  'demostración',
  'determinación',
  'documentación',
  'educación',
  'especialización',
  'especificación',
  'estratégicamente',
  'experimentación',
  'ilustración',
  'identificación',
  'imaginación',
  'implementación',
  'improvisación',
  'comunicación',
  'interpretación',
  'investigación',
  'justificación',
  'manifestación',
  'construcción',
  'multiplicación',
  'organización',
  'participación',
  'planificación',
  'preocupación',
  'presentación',
  'profundización',
  'protagonización',
  'reconstrucción',
  'recuperación',
  'representación',
  'respiración',
  'significación',
  'simplificación',
  'superstición',
  'transformación',
  'verificación',
  'archipiélago',
  'compañerismo',
  'desengañarse',
  'empuñadura',
  'escudriñamiento',
  'heterogéneo',
  'hipopótamo',
  'información',
  'kilométrico',
  'lingüístico',
  'mágicamente',
  'mediterráneo',
  'melancólico',
  'metodología',
  'microscópico',
  'montañista',
  'murciélago',
  'neumático',
  'observación',
  'paralelepípedo',
  'perfección',
  'pingüinera',
  'piragüismo',
  'psicológico',
  'quirúrgico',
  'revolución',
  'simultáneo',
  'subterráneo',
  'tecnológico',
  'telescópico',
  'transatlántico',
  'vergüenza',
];
