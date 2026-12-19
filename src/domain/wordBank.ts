import type { RandomAdapter } from '../types';

export interface WordBankBand {
  readonly id: 'simple' | 'everyday' | 'accented' | 'complex';
  readonly words: readonly string[];
}

export interface WordBankProgress {
  readonly elapsedMs?: number;
  readonly wordsCompleted?: number;
}

/**
 * Curated offline Spanish Word Bank organized into four distinct difficulty bands:
 * 0: simple   — 3–5 letters, plain Spanish alphabet (no accents, ñ, or ü)
 * 1: everyday — 5–7 letters, mostly plain words with an approachable share of accents and ñ
 * 2: accented — 6–9 letters, majority carrying Spanish accents or ñ
 * 3: complex  — 8–14 letters, all carrying accents, ñ, or ü
 */
export const WORD_BANK_BANDS: readonly WordBankBand[] = [
  {
    id: 'simple',
    words: [
      // 3 letters (55)
      'sol', 'mar', 'ola', 'luz', 'sal', 'pie', 'voz', 'paz', 'pan', 'ver',
      'dar', 'ojo', 'oro', 'oso', 'uva', 'sur', 'dos', 'mes', 'vez', 'ley',
      'rey', 'fin', 'red', 'cal', 'col', 'gas', 'gol', 'par', 'tan', 'sin',
      'con', 'por', 'mal', 'mil', 'uso', 'eco', 'ira', 'ama', 'aro', 'ala',
      'ave', 'tez', 'faz', 'haz', 'son', 'van', 'ser', 'voy', 'hoy', 'muy',
      'feo', 'leo', 'ida', 'era', 'ajo',
      // 4 letters (95)
      'casa', 'luna', 'nube', 'faro', 'agua', 'vela', 'isla', 'mapa', 'aire', 'flor',
      'hoja', 'mesa', 'paso', 'peso', 'mano', 'dedo', 'pelo', 'boca', 'cara', 'codo',
      'piso', 'muro', 'lago', 'pozo', 'ropa', 'bota', 'copa', 'sopa', 'pato', 'gato',
      'lobo', 'toro', 'vaca', 'rana', 'pavo', 'mono', 'foca', 'puma', 'rosa', 'pino',
      'rama', 'loma', 'duna', 'cima', 'pena', 'mina', 'nota', 'tono', 'coro', 'arte',
      'cine', 'foto', 'obra', 'tela', 'lino', 'seda', 'lana', 'pala', 'hilo', 'nudo',
      'arco', 'dado', 'bala', 'dama', 'jefe', 'tapa', 'taza', 'vaso', 'saco', 'caja',
      'cero', 'ocho', 'diez', 'lado', 'zona', 'ruta', 'cola', 'hora', 'poco', 'todo',
      'nada', 'cada', 'otro', 'solo', 'bajo', 'alto', 'caro', 'duro', 'puro', 'sano',
      'vivo', 'rico', 'fino', 'fijo', 'rojo',
      // 5 letters (60)
      'playa', 'brisa', 'arena', 'barco', 'cielo', 'verde', 'tarde', 'noche', 'salto', 'canto',
      'marea', 'costa', 'golfo', 'balsa', 'dique', 'remar', 'nadar', 'pesca', 'perla', 'coral',
      'monte', 'valle', 'selva', 'prado', 'llano', 'campo', 'barro', 'polvo', 'bruma', 'nieve',
      'hielo', 'vapor', 'trigo', 'arroz', 'avena', 'fruta', 'mango', 'fresa', 'queso', 'leche',
      'crema', 'carne', 'huevo', 'pasta', 'caldo', 'dulce', 'salir', 'venir', 'subir', 'bajar',
      'mirar', 'tocar', 'tomar', 'poner', 'hacer', 'decir', 'jugar', 'vivir', 'comer', 'beber',
    ],
  },
  {
    id: 'everyday',
    words: [
      // Plain 5–7 letters (140)
      'lluvia', 'tierra', 'piedra', 'brillo', 'sombra', 'fiesta', 'premio', 'pintar', 'cantar', 'bailar',
      'correr', 'seguir', 'abrir', 'cerrar', 'lavar', 'secar', 'coser', 'carta', 'libro', 'papel',
      'pluma', 'tinta', 'texto', 'frase', 'letra', 'punto', 'plano', 'curva', 'forma', 'color',
      'ruido', 'ritmo', 'baile', 'broma', 'juego', 'regla', 'marco', 'reloj', 'motor', 'cable',
      'pieza', 'rueda', 'llave', 'silla', 'cueva', 'techo', 'fuego', 'cuero', 'siete', 'nueve',
      'viento', 'puerto', 'tiempo', 'camino', 'puente', 'bosque', 'fuente', 'sendero', 'ventana', 'escuela',
      'ciudad', 'pueblo', 'barrio', 'plaza', 'palacio', 'mercado', 'tienda', 'estufa', 'cocina', 'patio',
      'portal', 'cuarto', 'espejo', 'cortina', 'manta', 'armario', 'plato', 'cuchara', 'tenedor', 'botella',
      'jarra', 'horno', 'comida', 'bebida', 'postre', 'naranja', 'manzana', 'tomate', 'cebolla', 'pepino',
      'patata', 'lechuga', 'cereza', 'papaya', 'guayaba', 'caballo', 'gallina', 'conejo', 'tortuga', 'ballena',
      'gaviota', 'paloma', 'ciervo', 'zorro', 'camello', 'jirafa', 'cebra', 'tigre', 'pantera', 'iguana',
      'hormiga', 'abeja', 'grillo', 'caracol', 'almeja', 'pulpo', 'familia', 'madre', 'padre', 'hermano',
      'abuelo', 'abuela', 'amigo', 'amiga', 'vecino', 'maestro', 'alumno', 'artista', 'pintor', 'actor',
      'piloto', 'planeta', 'cometa', 'galaxia', 'glaciar', 'pradera', 'laguna', 'arroyo', 'cascada', 'verano',
      // Accented & ñ 5–7 letters (70)
      'árbol', 'sueño', 'niño', 'niña', 'baño', 'daño', 'paño', 'leña', 'peña', 'puño',
      'café', 'sofá', 'bebé', 'mamá', 'papá', 'menú', 'rubí', 'maní', 'bambú', 'iglú',
      'fácil', 'ágil', 'útil', 'débil', 'móvil', 'hábil', 'dócil', 'lápiz', 'túnel', 'ángel',
      'trébol', 'fútbol', 'césped', 'cárcel', 'azúcar', 'dólar', 'música', 'página', 'número', 'médico',
      'mágico', 'rápido', 'cálido', 'sólido', 'tímido', 'húmedo', 'pálido', 'único', 'básico', 'físico',
      'nación', 'pasión', 'misión', 'visión', 'sesión', 'región', 'lección', 'opción', 'acción', 'unión',
      'avión', 'camión', 'ratón', 'león', 'botón', 'balón', 'melón', 'limón', 'jamón', 'otoño',
    ],
  },
  {
    id: 'accented',
    words: [
      // Plain 6–9 letters (60)
      'aventura', 'carretera', 'ceremonia', 'chocolate', 'cocinero', 'columna', 'comercio', 'concurso',
      'confianza', 'consejero', 'contraste', 'cosecha', 'cristal', 'cuaderno', 'cuchillo', 'deporte',
      'descanso', 'destino', 'diamante', 'ejemplo', 'elefante', 'embajada', 'encuentro', 'equipaje',
      'escenario', 'esmeralda', 'esperanza', 'estrecho', 'festival', 'fortaleza', 'frontera', 'gabinete',
      'guitarra', 'herencia', 'hermoso', 'historia', 'hospital', 'imprenta', 'incendio', 'invitado',
      'juventud', 'laberinto', 'libertad', 'linterna', 'maravilla', 'medicina', 'mensajero', 'mochila',
      'monumento', 'navidad', 'castillo', 'alfombra', 'almohada', 'almuerzo', 'merienda', 'espinaca',
      'calabaza', 'zanahoria', 'cangrejo', 'mariposa',
      // Accented & ñ 6–9 letters (150)
      'montaña', 'corazón', 'canción', 'océano', 'lámpara', 'brújula', 'pequeño', 'campaña', 'estación', 'teléfono',
      'película', 'difícil', 'próximo', 'líquido', 'público', 'técnico', 'químico', 'trágico', 'tópico', 'válido',
      'clásico', 'lógico', 'cómico', 'típico', 'mínimo', 'máximo', 'último', 'íntimo', 'óptimo', 'frágil',
      'plástico', 'elástico', 'orgánico', 'mecánico', 'botánico', 'metálico', 'melódico', 'metódico', 'esférico', 'numérico',
      'mañana', 'castaña', 'pestaña', 'entraña', 'compañía', 'español', 'pañuelo', 'bañera', 'niñera', 'muñeca',
      'muñeco', 'buñuelo', 'viñedo', 'arañazo', 'hazaña', 'extraño', 'tamaño', 'engaño', 'peldaño', 'rebaño',
      'antaño', 'dañino', 'soñador', 'añoranza', 'enseñar', 'diseñar', 'empeñar', 'soñar', 'bañar', 'dañar',
      'señal', 'señor', 'señora', 'dueño', 'otoñal', 'añejo', 'diseño', 'empeño', 'reseña', 'cabaña',
      'pérdida', 'fábrica', 'cápsula', 'cámara', 'sábana', 'plátano', 'árbitro', 'cálculo', 'crónica', 'fórmula',
      'góndola', 'hélice', 'índigo', 'máquina', 'mármol', 'órgano', 'párrafo', 'péndulo', 'pétalo', 'príncipe',
      'rúbrica', 'sábado', 'símbolo', 'sílaba', 'sótano', 'súplica', 'técnica', 'término', 'tráfico', 'víspera',
      'zócalo', 'cúpula', 'fósforo', 'héroe', 'júbilo', 'mástil', 'médula', 'método', 'nítido', 'nómina',
      'ópalo', 'óptica', 'órbita', 'pájaro', 'pánico', 'póliza', 'pólvora', 'práctica', 'púrpura', 'rábano',
      'régimen', 'rítmico', 'rústico', 'sátira', 'sésamo', 'tórax', 'túnica', 'vértice', 'vértigo', 'vínculo',
      'águila', 'álbum', 'ámbar', 'ánimo', 'árido', 'átomo', 'época', 'éxito', 'ídolo', 'índice',
    ],
  },
  {
    id: 'complex',
    words: [
      // Long 8–14 letter words — 100% carrying accents, ñ, or ü (210)
      'imaginación', 'civilización', 'observación', 'comunicación', 'construcción', 'destrucción', 'producción', 'protección',
      'colección', 'selección', 'descripción', 'inscripción', 'generación', 'celebración', 'preparación', 'reparación',
      'operación', 'explicación', 'aplicación', 'publicación', 'navegación', 'conversación', 'decoración', 'respiración',
      'inspiración', 'aspiración', 'cooperación', 'exageración', 'iluminación', 'combinación', 'terminación', 'orientación',
      'habitación', 'invitación', 'meditación', 'sensación', 'tradición', 'situación', 'educación', 'información',
      'constelación', 'ilustración', 'revolución', 'evolución', 'institución', 'constitución', 'contribución', 'distribución',
      'resolución', 'conclusión', 'confusión', 'expresión', 'impresión', 'compresión', 'depresión', 'profesión',
      'concesión', 'posesión', 'obsesión', 'progresión', 'excursión', 'inversión', 'diversión', 'conversión',
      'comprensión', 'extensión', 'dimensión', 'suspensión', 'expansión', 'perfección', 'corrección', 'proyección',
      'inyección', 'infección', 'confección', 'reflexión', 'conexión', 'interacción', 'satisfacción', 'atracción',
      'distracción', 'contracción', 'extracción', 'reacción', 'transacción', 'redacción', 'traducción', 'deducción',
      'inducción', 'reducción', 'introducción', 'reproducción', 'conducción', 'interrupción', 'corrupción', 'erupción',
      'recepción', 'concepción', 'percepción', 'excepción', 'decepción', 'adopción', 'absorción', 'proporción',
      'automóvil', 'murciélago', 'kilómetro', 'termómetro', 'helicóptero', 'parámetro', 'perímetro', 'barómetro',
      'cronómetro', 'espectáculo', 'obstáculo', 'tentáculo', 'oráculo', 'fotografía', 'geografía', 'biología',
      'tecnología', 'psicología', 'filosofía', 'economía', 'astronomía', 'ecología', 'arqueología', 'sociología',
      'mitología', 'cronología', 'analogía', 'energético', 'magnético', 'aromático', 'dramático', 'automático',
      'democrático', 'diplomático', 'enigmático', 'fantástico', 'simpático', 'romántico', 'geométrico', 'simétrico',
      'eléctrico', 'matemática', 'informática', 'estadística', 'gramática', 'sistemática', 'problemática', 'dinámica',
      'rápidamente', 'fácilmente', 'últimamente', 'únicamente', 'básicamente', 'técnicamente', 'físicamente', 'lógicamente',
      'mágicamente', 'públicamente', 'cómodamente', 'cálidamente', 'sólidamente', 'frágilmente', 'ágilmente', 'débilmente',
      'hábilmente', 'útilmente', 'difícilmente', 'próximamente', 'compañero', 'compañera', 'enseñanza', 'empuñadura',
      'escudriñar', 'desentrañar', 'ensueño', 'añadidura', 'desengañar', 'montañismo', 'montañero', 'compañerismo',
      'cumpleaños', 'castañuela', 'pañoleta', 'muñequera', 'pingüino', 'cigüeña', 'vergüenza', 'sinvergüenza',
      'desagüe', 'bilingüe', 'trilingüe', 'paragüero', 'antigüedad', 'ambigüedad', 'lengüeta', 'ungüento',
      'piragüismo', 'lingüística', 'lingüista', 'halagüeño', 'ortográfico', 'científico', 'magnífico', 'específico',
      'espléndido', 'intrépido', 'esquelético', 'hipotético',
    ],
  },
];

const BAND_WEIGHT_KEYFRAMES: readonly { progress: number; weights: readonly number[] }[] = [
  { progress: 0.0, weights: [0.85, 0.15, 0.0, 0.0] },
  { progress: 0.35, weights: [0.35, 0.45, 0.2, 0.0] },
  { progress: 0.7, weights: [0.1, 0.25, 0.4, 0.25] },
  { progress: 1.0, weights: [0.0, 0.05, 0.3, 0.65] },
];

const PROGRESS_TIME_HORIZON_MS = 120_000;
const PROGRESS_WORDS_HORIZON = 60;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeProgress(progress?: WordBankProgress | number): number {
  if (typeof progress === 'number') {
    return clamp(progress / PROGRESS_TIME_HORIZON_MS, 0, 1);
  }
  const elapsedMs = progress?.elapsedMs ?? 0;
  const wordsCompleted = progress?.wordsCompleted ?? 0;
  const timeProgress = clamp(elapsedMs / PROGRESS_TIME_HORIZON_MS, 0, 1);
  const wordsProgress = clamp(wordsCompleted / PROGRESS_WORDS_HORIZON, 0, 1);
  return Math.max(timeProgress, wordsProgress);
}

export function computeBandWeights(normalizedProgress: number): number[] {
  const p = clamp(normalizedProgress, 0, 1);
  for (let i = 0; i < BAND_WEIGHT_KEYFRAMES.length - 1; i++) {
    const start = BAND_WEIGHT_KEYFRAMES[i];
    const end = BAND_WEIGHT_KEYFRAMES[i + 1];
    if (p <= end.progress) {
      const t = (p - start.progress) / (end.progress - start.progress);
      return start.weights.map((w, idx) => w + (end.weights[idx] - w) * t);
    }
  }
  return [...BAND_WEIGHT_KEYFRAMES[BAND_WEIGHT_KEYFRAMES.length - 1].weights];
}

function selectBandIndex(weights: readonly number[], roll: number): number {
  const clamped = clamp(roll, 0, 0.999999999);
  let cumulative = 0;
  for (let i = 0; i < weights.length; i++) {
    cumulative += weights[i];
    if (clamped < cumulative) {
      return i;
    }
  }
  return weights.length - 1;
}

export interface WordBank {
  nextWord(progress?: WordBankProgress | number): string;
}

export function createWordBank(random: RandomAdapter): WordBank {
  let previousWord: string | null = null;

  return {
    nextWord(progress?: WordBankProgress | number): string {
      const normalized = normalizeProgress(progress);
      const weights = computeBandWeights(normalized);
      const bandIndex = selectBandIndex(weights, random.next());
      const words = WORD_BANK_BANDS[bandIndex].words;

      const wordIndex = Math.floor(clamp(random.next(), 0, 0.999999999) * words.length);
      let candidate = words[wordIndex];
      if (candidate === previousWord && words.length > 1) {
        candidate = words[(wordIndex + 1) % words.length];
      }

      previousWord = candidate;
      return candidate;
    },
  };
}
