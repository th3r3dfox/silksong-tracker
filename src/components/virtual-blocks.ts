import { assertDefined } from "complete-common";
import { getMainElement } from "../app/page-elements.ts";

/**
 * Keeps only the card grids near the viewport in the DOM. Blocks start unmounted with an estimated
 * height, get their cards when they scroll near the viewport, and collapse back to a fixed-height
 * placeholder when they scroll away, so the layout and scroll position stay the same.
 */

/** How far outside the scroll viewport (in px) a block stays rendered. */
const VIRTUALIZE_MARGIN_PX = 1500;

/**
 * Height of one row of cards, including the badge space above and the gap. Refined by measuring a
 * real card.
 */
let rowPitchPx = 200;
let rowPitchCalibrated = false;

/**
 * Updates the contents of a block, with its cards only if it is mounted.
 *
 * @returns The number of cards that the block has, even if they were not rendered.
 */
type RenderBlock = (mounted: boolean) => number;

// The mount state is changed in place, and the elements are DOM nodes.
// eslint-disable-next-line complete/type-declaration-immutability
export interface VirtualBlock {
  readonly section: HTMLElement;
  readonly subgrid: HTMLElement;
  mounted: boolean;
  /** The number of cards, used to estimate the height while the block has never been rendered. */
  cardCount: number;
  readonly render: RenderBlock;
}

let blockObserver: IntersectionObserver | undefined;
const virtualBlocks = new WeakMap<Element, VirtualBlock>();

/** Unmounted blocks that were never rendered, so their height is still a guess. */
const estimatedBlocks = new Set<VirtualBlock>();

/** The number of columns that the CSS gives a grid, even if it has no cards yet. */
function getColumnCount(grid: HTMLElement): number {
  // The computed value has the width of each column (e.g. "150px 150px 150px").
  return getComputedStyle(grid).gridTemplateColumns.split(" ").length;
}

/** Sets the guessed height of every block that was never rendered. */
export function estimateVirtualBlockHeights(): void {
  const blocks = [...estimatedBlocks];

  // Read every grid before writing any height to avoid repeated layouts.
  const columnCounts = blocks.map((block) => getColumnCount(block.subgrid));

  for (const [index, block] of blocks.entries()) {
    const rows = Math.ceil(block.cardCount / (columnCounts[index] ?? 1));
    block.subgrid.style.height = `${rows * rowPitchPx}px`;
  }
}

/** Measures a real card once, so the guessed heights of the other blocks get closer. */
function calibrateRowPitch(subgrid: HTMLElement) {
  if (rowPitchCalibrated) {
    return;
  }

  const card = subgrid.firstElementChild;
  if (!(card instanceof HTMLElement)) {
    return;
  }

  // The computed values have a unit (e.g. "4px"), which `Number` does not accept.
  /* eslint-disable unicorn/prefer-number-coercion */
  const marginTop = Number.parseFloat(getComputedStyle(card).marginTop);
  const rowGap = Number.parseFloat(getComputedStyle(subgrid).rowGap);
  /* eslint-enable unicorn/prefer-number-coercion */
  rowPitchPx = card.offsetHeight + marginTop + rowGap;
  rowPitchCalibrated = true;
  estimateVirtualBlockHeights();
}

/** Updates the contents of a block, such as after the progress changed. */
export function renderVirtualBlock(block: VirtualBlock): void {
  block.cardCount = block.render(block.mounted);
}

function mount(block: VirtualBlock) {
  if (block.mounted) {
    return;
  }

  block.mounted = true;
  estimatedBlocks.delete(block);
  block.subgrid.style.height = "";
  renderVirtualBlock(block);
  calibrateRowPitch(block.subgrid);
}

/** Replaces a block's cards with a placeholder of the same height. */
function unmount(block: VirtualBlock) {
  if (!block.mounted) {
    return;
  }

  const { height } = block.subgrid.getBoundingClientRect();

  // A hidden tab or section measures 0; keep the cards instead of collapsing to nothing.
  if (height === 0) {
    return;
  }

  block.subgrid.style.height = `${height}px`;
  block.subgrid.replaceChildren();
  block.mounted = false;
}

/** Forgets the previous blocks, before the grid is rebuilt. */
export function resetVirtualBlocks(): void {
  estimatedBlocks.clear();
  blockObserver?.disconnect();
  blockObserver = new IntersectionObserver(
    (entries: readonly IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        const block = virtualBlocks.get(entry.target);
        if (block === undefined) {
          continue;
        }

        if (entry.isIntersecting) {
          mount(block);
        } else {
          unmount(block);
        }
      }
    },
    {
      // The page scrolls inside <main>, not the window, so it must be the root for the margin to
      // extend past the scroll container's clip.
      root: getMainElement(),
      rootMargin: `${VIRTUALIZE_MARGIN_PX}px 0px`,
    },
  );
}

/** Creates an unmounted block and renders it, without its cards until it mounts. */
export function createVirtualBlock(
  section: HTMLElement,
  subgrid: HTMLElement,
  render: RenderBlock,
): VirtualBlock {
  const block: VirtualBlock = {
    section,
    subgrid,
    mounted: false,
    cardCount: render(false),
    render,
  };
  virtualBlocks.set(section, block);
  return block;
}

/** Starts mounting the block once it is in the document. */
export function observeVirtualBlock(block: VirtualBlock): void {
  assertDefined(
    blockObserver,
    "The virtual blocks must be reset before a block is observed.",
  );
  estimatedBlocks.add(block);
  blockObserver.observe(block.section);
}
