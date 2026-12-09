export const DEFAULT_YOUTUBE_PLAYLIST_ID = "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf";

/**
 * Extracts a YouTube playlist ID from either a raw ID or a YouTube URL.
 */
export function extractPlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  // Try parsing as URL first to extract ?list=...
  if (trimmed.includes("://") || trimmed.includes("youtube.com") || trimmed.includes("youtu.be")) {
    const normalizedUrl = trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
    try {
      const url = new URL(normalizedUrl);
      const listParam = url.searchParams.get("list")?.trim();
      if (listParam && /^[A-Za-z0-9_-]{10,128}$/.test(listParam)) {
        return listParam;
      }
      return null;
    } catch {
      return null;
    }
  }

  if (/^[A-Za-z0-9_-]{10,128}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Converts an ISO-8601 duration (e.g. "PT1H4M9S", "PT3M5S", "PT45S") into "H:MM:SS" or "M:SS".
 */
export function formatIsoDuration(iso: string): string {
  if (!iso) {
    return "0:00";
  }

  if (iso === "P0D") {
    return "LIVE";
  }

  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso.trim());
  if (!match) {
    return "0:00";
  }

  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);

  const paddedSeconds = String(seconds).padStart(2, "0");
  if (hours > 0) {
    const paddedMinutes = String(minutes).padStart(2, "0");
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${minutes}:${paddedSeconds}`;
}

/**
 * Formats large numeric strings (view/like counts) into compact human-readable form.
 */
export function formatCompactNumber(value?: string | number): string {
  if (value === undefined || value === null || value === "") {
    return "0";
  }

  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) {
    return "0";
  }

  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(num);
}

/**
 * Formats an ISO timestamp into a readable date string.
 */
export function formatPublishedDate(isoDate: string): string {
  if (!isoDate) {
    return "";
  }

  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}
