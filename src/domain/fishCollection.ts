import { readStorageItem, writeStorageItem } from '../adapters/browserStorage';
import type { FishSpeciesId, StorageAdapter } from '../types';
import { FISH_SPECIES } from './fishCatalog';

const COLLECTION_STORAGE_KEY = 'wavetype:fishCollection';

const VALID_SPECIES_IDS: ReadonlySet<string> = new Set(FISH_SPECIES.map((s) => s.id));

export interface FishCollectionSnapshot {
  readonly counts: Readonly<Partial<Record<FishSpeciesId, number>>>;
  readonly discoveredCount: number;
  readonly totalSpecies: number;
  readonly totalCatches: number;
}

export interface FishCatchRecordResult {
  readonly isNewDiscovery: boolean;
  readonly totalCatchesForSpecies: number;
}

export interface FishCollection {
  getSnapshot(): FishCollectionSnapshot;
  recordCatch(speciesId: FishSpeciesId): FishCatchRecordResult;
}

function readPersistedCounts(storage?: StorageAdapter): Partial<Record<FishSpeciesId, number>> {
  const raw = readStorageItem(storage, COLLECTION_STORAGE_KEY);
  if (raw === null) return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const counts: Partial<Record<FishSpeciesId, number>> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (
        VALID_SPECIES_IDS.has(key) &&
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value > 0
      ) {
        counts[key as FishSpeciesId] = value;
      }
    }
    return counts;
  } catch {
    return {};
  }
}

function writePersistedCounts(
  storage: StorageAdapter | undefined,
  counts: Readonly<Partial<Record<FishSpeciesId, number>>>,
): void {
  try {
    writeStorageItem(storage, COLLECTION_STORAGE_KEY, JSON.stringify(counts));
  } catch {
    // Gracefully degrade when storage is unavailable
  }
}

export function createFishCollection(storage?: StorageAdapter): FishCollection {
  const counts: Partial<Record<FishSpeciesId, number>> = readPersistedCounts(storage);

  const getSnapshot = (): FishCollectionSnapshot => {
    let discoveredCount = 0;
    let totalCatches = 0;
    const copy: Partial<Record<FishSpeciesId, number>> = {};
    for (const species of FISH_SPECIES) {
      const count = counts[species.id];
      if (count !== undefined && count > 0) {
        copy[species.id] = count;
        discoveredCount++;
        totalCatches += count;
      }
    }
    return {
      counts: copy,
      discoveredCount,
      totalSpecies: FISH_SPECIES.length,
      totalCatches,
    };
  };

  return {
    getSnapshot,
    recordCatch(speciesId: FishSpeciesId): FishCatchRecordResult {
      const previous = counts[speciesId] ?? 0;
      const next = previous + 1;
      counts[speciesId] = next;
      writePersistedCounts(storage, counts);
      return {
        isNewDiscovery: previous === 0,
        totalCatchesForSpecies: next,
      };
    },
  };
}
