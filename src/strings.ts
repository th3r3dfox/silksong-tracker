/** Escapes text for use inside HTML, including inside double-quoted attributes. */
export function escapeHTML(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Converts a label to a slug for URLs and IDs, such as "Hunter's Journal" to "hunters-journal". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("'", "")
    .replaceAll(/[^\da-z]+/gv, "-")
    .replaceAll(/^-|-$/gv, "");
}

/**
 * Creates an HTML ID for a heading from its label. If the ID is already taken, a number is added
 * (e.g. "section-bosses-2"), since a category can have the same name as its group.
 */
export function createHeadingId(
  label: string,
  usedIds: ReadonlySet<string>,
): string {
  const baseId = `section-${slugify(label)}`;

  let id = baseId;
  for (let i = 2; usedIds.has(id); i++) {
    id = `${baseId}-${i}`;
  }

  return id;
}

/** Converts a slug such as "silk-hearts" to "Silk Hearts". */
export function formatSlug(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Formats a play time such as 3725 seconds as "1h 02m". */
export function formatPlayTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes.toString().padStart(2, "0")}m`;
}

/** Formats a percentage with at most 2 decimals, such as 1.25 as "1.25%". */
export function formatPercent(value: number): string {
  return `${Number(value.toFixed(2))}%`;
}

/**
 * Matches a substring, or for patterns of 3 or more characters, the characters of the pattern in
 * order within a short span of the text. Case is ignored.
 */
export function fuzzyMatch(text: string, searchPattern: string): boolean {
  const t = text.toLowerCase();
  const pattern = searchPattern.toLowerCase();

  // Always prefer substring match first.
  if (t.includes(pattern)) {
    return true;
  }

  // Only allow fuzzy for patterns of 3+ chars to avoid noise.
  if (pattern.length < 3) {
    return false;
  }

  let pi = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  for (let ti = 0; ti < t.length && pi < pattern.length; ti++) {
    if (t[ti] !== pattern[pi]) {
      continue;
    }

    if (firstMatch === -1) {
      firstMatch = ti;
    }
    lastMatch = ti;
    pi++;
  }
  if (pi < pattern.length) {
    return false;
  }

  const spanRatio = (lastMatch - firstMatch + 1) / t.length;
  return spanRatio < 0.5;
}
