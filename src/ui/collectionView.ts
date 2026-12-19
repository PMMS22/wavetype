import { drawFishSpecies } from '../adapters/canvasFishArt';
import { FISH_RARITIES, FISH_RARITY_CONFIG, getSpeciesByRarity } from '../domain/fishCatalog';
import type { FishCollectionSnapshot } from '../domain/fishCollection';
import type { FishSpeciesId } from '../types';

export interface CollectionView {
  readonly element: HTMLElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  update(snapshot: FishCollectionSnapshot): void;
  dispose(): void;
}

interface CardElements {
  card: HTMLDivElement;
  canvas: HTMLCanvasElement;
  name: HTMLDivElement;
  desc: HTMLParagraphElement;
  meta: HTMLDivElement;
}

const THUMB_W = 128;
const THUMB_H = 72;

export function createCollectionView(onClose: () => void): CollectionView {
  const backdrop = document.createElement('div');
  backdrop.className = 'collection-modal';
  backdrop.dataset.collectionModal = '';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', 'Colección de peces');
  backdrop.hidden = true;

  const dialog = document.createElement('div');
  dialog.className = 'collection-dialog';

  const header = document.createElement('header');
  header.className = 'collection-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'collection-title-wrap';

  const title = document.createElement('h2');
  title.className = 'collection-title';
  title.textContent = 'Colección';

  const progress = document.createElement('span');
  progress.className = 'collection-progress';
  progress.dataset.collectionProgress = '';
  progress.textContent = '0/12 descubiertos';

  titleWrap.append(title, progress);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'hud-button collection-close-button';
  closeButton.dataset.action = 'close-collection';
  closeButton.setAttribute('aria-label', 'Cerrar colección');
  closeButton.textContent = 'Cerrar';

  header.append(titleWrap, closeButton);

  const body = document.createElement('div');
  body.className = 'collection-body';

  const cards = new Map<FishSpeciesId, CardElements>();

  for (const rarity of FISH_RARITIES) {
    const rarityCfg = FISH_RARITY_CONFIG[rarity];
    const section = document.createElement('section');
    section.className = 'collection-section';
    section.dataset.collectionRarity = rarity;

    const sectionTitle = document.createElement('h3');
    sectionTitle.className = `collection-section-title rarity-text--${rarity}`;
    sectionTitle.textContent = rarityCfg.label;

    const grid = document.createElement('div');
    grid.className = 'collection-grid';

    for (const species of getSpeciesByRarity(rarity)) {
      const card = document.createElement('div');
      card.className = `collection-card collection-card--${rarity}`;
      card.dataset.speciesCard = species.id;
      card.dataset.discovered = 'false';

      const thumb = document.createElement('canvas');
      thumb.className = 'collection-thumb';
      thumb.width = THUMB_W;
      thumb.height = THUMB_H;
      thumb.setAttribute('aria-hidden', 'true');

      const name = document.createElement('div');
      name.className = 'collection-card-name';
      name.textContent = '???';

      const desc = document.createElement('p');
      desc.className = 'collection-card-desc';
      desc.textContent =
        rarity === 'common' ? 'Aparece en cualquier modo' : 'Aparece en modo Estrictas';

      const meta = document.createElement('div');
      meta.className = 'collection-card-meta';
      meta.textContent = '';

      card.append(thumb, name, desc, meta);
      grid.append(card);
      cards.set(species.id, { card, canvas: thumb, name, desc, meta });
    }

    section.append(sectionTitle, grid);
    body.append(section);
  }

  dialog.append(header, body);
  backdrop.append(dialog);

  const renderThumbnail = (
    canvas: HTMLCanvasElement,
    speciesId: FishSpeciesId,
    discovered: boolean,
  ): void => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, THUMB_W, THUMB_H);
    drawFishSpecies(
      ctx,
      speciesId,
      THUMB_W * 0.5,
      THUMB_H * 0.5,
      1.12,
      1,
      0.4,
      discovered ? undefined : { silhouette: true, silhouetteColor: 'rgba(130, 175, 205, 0.24)' },
    );
  };

  let lastSnapshot: FishCollectionSnapshot | null = null;
  let lastRenderedTotalCatches = -1;

  const update = (snapshot: FishCollectionSnapshot): void => {
    lastSnapshot = snapshot;
    if (snapshot.totalCatches === lastRenderedTotalCatches) {
      return;
    }
    lastRenderedTotalCatches = snapshot.totalCatches;
    progress.textContent = `${snapshot.discoveredCount}/${snapshot.totalSpecies} descubiertos`;

    for (const rarity of FISH_RARITIES) {
      for (const species of getSpeciesByRarity(rarity)) {
        const els = cards.get(species.id);
        if (!els) continue;
        const count = snapshot.counts[species.id] ?? 0;
        const discovered = count > 0;
        els.card.dataset.discovered = String(discovered);
        els.card.classList.toggle('collection-card--discovered', discovered);
        els.card.classList.toggle('collection-card--locked', !discovered);
        els.name.textContent = discovered ? species.name : '???';
        els.desc.textContent = discovered
          ? species.description
          : rarity === 'common'
            ? 'Aparece en cualquier modo'
            : 'Aparece en modo Estrictas';
        els.meta.textContent = discovered ? (count === 1 ? '1 captura' : `${count} capturas`) : '';
        renderThumbnail(els.canvas, species.id, discovered);
      }
    }
  };

  const close = (): void => {
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    onClose();
  };

  const open = (): void => {
    if (lastSnapshot && lastSnapshot.totalCatches !== lastRenderedTotalCatches) {
      update(lastSnapshot);
    }
    backdrop.hidden = false;
    closeButton.focus({ preventScroll: true });
  };

  const handleCloseClick = (): void => {
    closeButton.blur();
    close();
  };

  const handleBackdropClick = (event: MouseEvent): void => {
    if (event.target === backdrop) {
      close();
    }
  };

  closeButton.addEventListener('click', handleCloseClick);
  backdrop.addEventListener('click', handleBackdropClick);

  return {
    element: backdrop,
    open,
    close,
    isOpen: () => !backdrop.hidden,
    update,
    dispose(): void {
      closeButton.removeEventListener('click', handleCloseClick);
      backdrop.removeEventListener('click', handleBackdropClick);
    },
  };
}
