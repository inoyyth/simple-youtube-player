import {
  getCacheTtlMs,
  getYouTubeCaches,
  type CachedResult,
} from "@/lib/cache";
import { extractPlaylistId, formatIsoDuration } from "@/lib/format";
import type {
  PlaylistApiResponse,
  SearchApiResponse,
  YouTubeApiErrorResponse,
  YouTubePlaylistMeta,
  YouTubeVideo,
} from "@/types/youtube";

export const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";
export const MAX_VIDEOS_BATCH_SIZE = 50;

const PLAYLIST_FIELDS =
  "items(id,snippet(title,description,channelTitle,thumbnails(high/url,medium/url,standard/url,default/url)),contentDetails/itemCount)";
const PLAYLIST_ITEMS_FIELDS = "nextPageToken,items(contentDetails/videoId)";
const SEARCH_FIELDS = "nextPageToken,pageInfo/totalResults,items(id/videoId)";
const VIDEO_FIELDS =
  "items(id,snippet(title,description,channelTitle,channelId,publishedAt,thumbnails(high/url,medium/url,standard/url,default/url)),contentDetails/duration,statistics(viewCount,likeCount))";

export class YouTubeServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: YouTubeApiErrorResponse["code"];

  constructor(
    code: YouTubeApiErrorResponse["code"],
    statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "YouTubeServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface GoogleThumbnail {
  url?: string;
}

interface GoogleThumbnails {
  maxres?: GoogleThumbnail;
  standard?: GoogleThumbnail;
  high?: GoogleThumbnail;
  medium?: GoogleThumbnail;
  default?: GoogleThumbnail;
}

interface GoogleVideoItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    channelId?: string;
    publishedAt?: string;
    thumbnails?: GoogleThumbnails;
  };
  contentDetails?: {
    duration?: string;
  };
  statistics?: {
    viewCount?: string;
    likeCount?: string;
  };
}

interface GooglePlaylistItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: GoogleThumbnails;
  };
  contentDetails?: {
    itemCount?: number;
  };
}

interface GooglePlaylistEntry {
  snippet?: {
    resourceId?: {
      videoId?: string;
    };
  };
  contentDetails?: {
    videoId?: string;
  };
}

interface GoogleSearchItem {
  id?: {
    videoId?: string;
  };
}

interface GoogleListResponse<T> {
  items?: T[];
  nextPageToken?: string;
  pageInfo?: {
    totalResults?: number;
  };
}

interface GoogleErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

function pickThumbnailUrl(thumbnails?: GoogleThumbnails): string {
  return (
    thumbnails?.high?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.standard?.url ??
    thumbnails?.default?.url ??
    ""
  );
}

function getApiKey(): string {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    throw new YouTubeServiceError(
      "MISSING_API_KEY",
      503,
      "YOUTUBE_API_KEY is not configured. Add it to .env.local and restart the server."
    );
  }
  return apiKey;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchGoogleYouTubeJson<T>(
  endpoint: string,
  params: Record<string, string | undefined>,
  apiKey: string
): Promise<T> {
  const url = new URL(`${YOUTUBE_API_BASE}/${endpoint}`);
  url.searchParams.set("key", apiKey);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, value);
    }
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: "application/json",
      },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new YouTubeServiceError(
        "UPSTREAM_ERROR",
        504,
        "Timed out reaching YouTube Data API v3 (www.googleapis.com)."
      );
    }

    throw new YouTubeServiceError(
      "UPSTREAM_ERROR",
      502,
      "Unable to reach YouTube Data API v3 (www.googleapis.com). The server network may be offline or blocking Google APIs."
    );
  }

  if (!response.ok) {
    let payload: GoogleErrorPayload | null = null;
    try {
      payload = (await response.json()) as GoogleErrorPayload;
    } catch {
      payload = null;
    }

    const reason = payload?.error?.errors?.[0]?.reason ?? "";
    const upstreamMessage =
      payload?.error?.message ?? `YouTube Data API returned HTTP ${response.status}.`;

    if (
      response.status === 403 ||
      reason === "quotaExceeded" ||
      reason === "dailyLimitExceeded" ||
      reason === "accessNotConfigured"
    ) {
      throw new YouTubeServiceError("QUOTA_OR_FORBIDDEN", 403, upstreamMessage);
    }

    if (response.status === 404 || reason === "playlistNotFound") {
      throw new YouTubeServiceError("NOT_FOUND", 404, upstreamMessage);
    }

    if (response.status === 400) {
      throw new YouTubeServiceError("INVALID_REQUEST", 400, upstreamMessage);
    }

    throw new YouTubeServiceError("UPSTREAM_ERROR", 502, upstreamMessage);
  }

  return (await response.json()) as T;
}

function mapVideoItem(item: GoogleVideoItem): YouTubeVideo {
  const durationIso = item.contentDetails?.duration ?? "";
  return {
    id: item.id,
    title: item.snippet?.title ?? "Untitled video",
    description: item.snippet?.description ?? "",
    channelTitle: item.snippet?.channelTitle ?? "Unknown channel",
    channelId: item.snippet?.channelId ?? "",
    publishedAt: item.snippet?.publishedAt ?? "",
    thumbnailUrl: pickThumbnailUrl(item.snippet?.thumbnails),
    durationIso,
    durationFormatted: formatIsoDuration(durationIso),
    viewCount: item.statistics?.viewCount,
    likeCount: item.statistics?.likeCount,
  };
}

/**
 * Hydrates video details using the per-video cache first and batches any
 * uncached IDs into chunks of up to 50 comma-separated IDs per videos.list call.
 */
export async function fetchVideosByIds(
  ids: string[],
  apiKey: string
): Promise<Map<string, YouTubeVideo>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const videoMap = new Map<string, YouTubeVideo>();

  if (uniqueIds.length === 0) {
    return videoMap;
  }

  const caches = getYouTubeCaches();
  const videoTtlMs = getCacheTtlMs("YOUTUBE_VIDEO_CACHE_TTL_SECONDS", 1800);
  const missingIds: string[] = [];

  for (const id of uniqueIds) {
    const cachedVideo = caches.video.get(id);
    if (cachedVideo) {
      videoMap.set(id, cachedVideo);
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length === 0) {
    return videoMap;
  }

  const batches = chunkArray(missingIds, MAX_VIDEOS_BATCH_SIZE);
  const batchResponses = await Promise.all(
    batches.map((batch) =>
      fetchGoogleYouTubeJson<GoogleListResponse<GoogleVideoItem>>(
        "videos",
        {
          part: "snippet,contentDetails,statistics",
          fields: VIDEO_FIELDS,
          id: batch.join(","),
        },
        apiKey
      )
    )
  );

  for (const data of batchResponses) {
    for (const item of data.items ?? []) {
      if (item.id) {
        const mapped = mapVideoItem(item);
        caches.video.set(item.id, mapped, videoTtlMs);
        videoMap.set(item.id, mapped);
      }
    }
  }

  return videoMap;
}

async function getPlaylistMeta(
  playlistId: string,
  apiKey: string,
  playlistTtlMs: number
): Promise<YouTubePlaylistMeta> {
  const caches = getYouTubeCaches();
  const { data } = await caches.playlistMeta.getOrLoad(
    playlistId,
    playlistTtlMs,
    async () => {
      const playlistRes = await fetchGoogleYouTubeJson<
        GoogleListResponse<GooglePlaylistItem>
      >(
        "playlists",
        {
          part: "snippet,contentDetails",
          fields: PLAYLIST_FIELDS,
          id: playlistId,
        },
        apiKey
      );

      const playlistRaw = playlistRes.items?.[0];
      if (!playlistRaw) {
        throw new YouTubeServiceError(
          "NOT_FOUND",
          404,
          `YouTube playlist "${playlistId}" was not found or is private.`
        );
      }

      return {
        id: playlistRaw.id,
        title: playlistRaw.snippet?.title ?? "YouTube Playlist",
        description: playlistRaw.snippet?.description ?? "",
        channelTitle: playlistRaw.snippet?.channelTitle ?? "",
        thumbnailUrl: pickThumbnailUrl(playlistRaw.snippet?.thumbnails),
        itemCount: playlistRaw.contentDetails?.itemCount ?? 0,
      };
    }
  );

  return data;
}

export async function fetchPlaylistWithVideosCached(
  rawPlaylistId: string,
  pageToken?: string
): Promise<CachedResult<PlaylistApiResponse>> {
  const playlistId = extractPlaylistId(rawPlaylistId);
  if (!playlistId) {
    throw new YouTubeServiceError(
      "INVALID_REQUEST",
      400,
      "Please enter a valid YouTube playlist ID or playlist URL."
    );
  }

  const apiKey = getApiKey();
  const caches = getYouTubeCaches();
  const playlistTtlMs = getCacheTtlMs("YOUTUBE_PLAYLIST_CACHE_TTL_SECONDS", 900);
  const cacheKey = pageToken ? `${playlistId}::${pageToken}` : playlistId;

  return caches.playlistPage.getOrLoad(cacheKey, playlistTtlMs, async () => {
    const [playlist, itemsRes] = await Promise.all([
      getPlaylistMeta(playlistId, apiKey, playlistTtlMs),
      fetchGoogleYouTubeJson<GoogleListResponse<GooglePlaylistEntry>>(
        "playlistItems",
        {
          part: "contentDetails",
          fields: PLAYLIST_ITEMS_FIELDS,
          maxResults: String(MAX_VIDEOS_BATCH_SIZE),
          playlistId,
          pageToken,
        },
        apiKey
      ),
    ]);

    const rawEntries = itemsRes.items ?? [];
    const orderedIds = rawEntries
      .map(
        (entry) =>
          entry.contentDetails?.videoId ?? entry.snippet?.resourceId?.videoId ?? ""
      )
      .filter(Boolean);

    const hydratedById = await fetchVideosByIds(orderedIds, apiKey);

    const items: YouTubeVideo[] = [];
    const seenIds = new Set<string>();

    for (const videoId of orderedIds) {
      if (seenIds.has(videoId)) {
        continue;
      }
      const hydrated = hydratedById.get(videoId);
      if (hydrated) {
        seenIds.add(videoId);
        items.push(hydrated);
      }
    }

    return {
      playlist,
      items,
      nextPageToken: itemsRes.nextPageToken ?? null,
    };
  });
}

export async function fetchPlaylistWithVideos(
  rawPlaylistId: string,
  pageToken?: string
): Promise<PlaylistApiResponse> {
  const { data } = await fetchPlaylistWithVideosCached(rawPlaylistId, pageToken);
  return data;
}

export async function searchYouTubeVideosCached(
  rawQuery: string,
  pageToken?: string
): Promise<CachedResult<SearchApiResponse>> {
  const query = rawQuery.trim();
  if (!query) {
    throw new YouTubeServiceError(
      "INVALID_REQUEST",
      400,
      "Search query parameter 'q' is required."
    );
  }

  const apiKey = getApiKey();
  const caches = getYouTubeCaches();
  const searchTtlMs = getCacheTtlMs("YOUTUBE_SEARCH_CACHE_TTL_SECONDS", 600);
  const normalizedQuery = query.toLowerCase();
  const cacheKey = pageToken
    ? `${normalizedQuery}::${pageToken}`
    : normalizedQuery;

  return caches.search.getOrLoad(cacheKey, searchTtlMs, async () => {
    const searchRes = await fetchGoogleYouTubeJson<
      GoogleListResponse<GoogleSearchItem>
    >(
      "search",
      {
        part: "id",
        fields: SEARCH_FIELDS,
        type: "video",
        maxResults: "16",
        q: query,
        pageToken,
      },
      apiKey
    );

    const rawItems = searchRes.items ?? [];
    const videoIds = rawItems
      .map((item) => item.id?.videoId ?? "")
      .filter(Boolean);

    const hydratedById = await fetchVideosByIds(videoIds, apiKey);

    const items: YouTubeVideo[] = [];
    const seenIds = new Set<string>();

    for (const videoId of videoIds) {
      if (seenIds.has(videoId)) {
        continue;
      }
      const hydrated = hydratedById.get(videoId);
      if (hydrated) {
        seenIds.add(videoId);
        items.push(hydrated);
      }
    }

    return {
      query,
      items,
      nextPageToken: searchRes.nextPageToken ?? null,
      totalResults: searchRes.pageInfo?.totalResults ?? items.length,
    };
  });
}

export async function searchYouTubeVideos(
  rawQuery: string,
  pageToken?: string
): Promise<SearchApiResponse> {
  const { data } = await searchYouTubeVideosCached(rawQuery, pageToken);
  return data;
}
