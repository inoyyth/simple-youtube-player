import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearYouTubeCaches } from "@/lib/cache";
import {
  extractPlaylistId,
  formatCompactNumber,
  formatIsoDuration,
} from "@/lib/format";
import {
  fetchPlaylistWithVideos,
  fetchPlaylistWithVideosCached,
  fetchVideosByIds,
  searchYouTubeVideos,
  searchYouTubeVideosCached,
  YouTubeServiceError,
} from "@/lib/youtube";

describe("format utilities", () => {
  it("extracts playlist IDs from raw IDs and YouTube URLs", () => {
    expect(extractPlaylistId("PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf")).toBe(
      "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"
    );
    expect(
      extractPlaylistId(
        "https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf"
      )
    ).toBe("PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf");
    expect(
      extractPlaylistId(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890"
      )
    ).toBe("PL1234567890");
    expect(extractPlaylistId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(extractPlaylistId("   ")).toBeNull();
  });

  it("formats ISO-8601 durations cleanly", () => {
    expect(formatIsoDuration("PT1H4M9S")).toBe("1:04:09");
    expect(formatIsoDuration("PT3M5S")).toBe("3:05");
    expect(formatIsoDuration("PT45S")).toBe("0:45");
    expect(formatIsoDuration("P0D")).toBe("LIVE");
    expect(formatIsoDuration("")).toBe("0:00");
  });

  it("formats compact numeric counters", () => {
    expect(formatCompactNumber("1250000")).toBe("1.3M");
    expect(formatCompactNumber(48200)).toBe("48.2K");
    expect(formatCompactNumber(undefined)).toBe("0");
  });
});

describe("youtube service client & quota optimizations", () => {
  const originalEnv = process.env.YOUTUBE_API_KEY;

  beforeEach(() => {
    process.env.YOUTUBE_API_KEY = "test-api-key";
    clearYouTubeCaches();
  });

  afterEach(() => {
    process.env.YOUTUBE_API_KEY = originalEnv;
    clearYouTubeCaches();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("throws MISSING_API_KEY when YOUTUBE_API_KEY is unset", async () => {
    delete process.env.YOUTUBE_API_KEY;

    await expect(searchYouTubeVideos("nextjs")).rejects.toMatchObject({
      code: "MISSING_API_KEY",
      statusCode: 503,
    });
  });

  it("requests minimal part & fields params and hydrates playlist videos", async () => {
    const capturedParams: Array<{ path: string; part: string | null; fields: string | null }> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      capturedParams.push({
        path: url.pathname,
        part: url.searchParams.get("part"),
        fields: url.searchParams.get("fields"),
      });

      if (url.pathname.endsWith("/playlists")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "PL1234567890",
                snippet: {
                  title: "Next.js Tutorials",
                  description: "Curated lessons",
                  channelTitle: "Vercel",
                  thumbnails: { high: { url: "https://i.ytimg.com/vi/abc/hqdefault.jpg" } },
                },
                contentDetails: { itemCount: 1 },
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/playlistItems")) {
        expect(url.searchParams.get("maxResults")).toBe("50");
        return new Response(
          JSON.stringify({
            items: [{ contentDetails: { videoId: "vid_1" } }],
            nextPageToken: "NEXT_PAGE",
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/videos")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "vid_1",
                snippet: {
                  title: "App Router Deep Dive",
                  description: "Full walkthrough",
                  channelTitle: "Vercel",
                  channelId: "ch_1",
                  publishedAt: "2026-01-15T12:00:00Z",
                  thumbnails: { high: { url: "https://i.ytimg.com/vi/vid_1/hqdefault.jpg" } },
                },
                contentDetails: { duration: "PT12M5S" },
                statistics: { viewCount: "150000", likeCount: "4200" },
              },
            ],
          }),
          { status: 200 }
        );
      }

      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchPlaylistWithVideos("PL1234567890");

    expect(result.playlist.title).toBe("Next.js Tutorials");
    expect(result.nextPageToken).toBe("NEXT_PAGE");
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: "vid_1",
      title: "App Router Deep Dive",
      durationFormatted: "12:05",
      viewCount: "150000",
    });

    const playlistItemsCall = capturedParams.find((c) =>
      c.path.endsWith("/playlistItems")
    );
    expect(playlistItemsCall?.part).toBe("contentDetails");
    expect(playlistItemsCall?.fields).toContain("items(contentDetails/videoId)");

    const videosCall = capturedParams.find((c) => c.path.endsWith("/videos"));
    expect(videosCall?.part).toBe("snippet,contentDetails,statistics");
    expect(videosCall?.fields).toContain("contentDetails/duration");
  });

  it("batches up to 50 comma-separated IDs per videos.list call and reuses cached videos", async () => {
    const videoCalls: string[][] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const ids = (url.searchParams.get("id") ?? "").split(",").filter(Boolean);
      videoCalls.push(ids);

      return new Response(
        JSON.stringify({
          items: ids.map((id) => ({
            id,
            snippet: { title: `Video ${id}`, channelTitle: "Chan" },
            contentDetails: { duration: "PT1M0S" },
          })),
        }),
        { status: 200 }
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    // 55 unique IDs (plus 2 duplicates) -> 1 batch of 50 + 1 batch of 5
    const ids = Array.from({ length: 55 }, (_, i) => `vid_${i + 1}`);
    ids.push("vid_1", "vid_2");

    const map = await fetchVideosByIds(ids, "test-api-key");
    expect(map.size).toBe(55);
    expect(videoCalls).toHaveLength(2);
    expect(videoCalls[0]).toHaveLength(50);
    expect(videoCalls[1]).toHaveLength(5);

    // Second lookup for already cached IDs should make zero upstream calls
    const secondMap = await fetchVideosByIds(["vid_1", "vid_55"], "test-api-key");
    expect(secondMap.size).toBe(2);
    expect(videoCalls).toHaveLength(2);
  });

  it("caches playlist and search responses and coalesces concurrent identical requests", async () => {
    let searchCount = 0;
    let videoCount = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/search")) {
        searchCount += 1;
        expect(url.searchParams.get("part")).toBe("id");
        expect(url.searchParams.get("fields")).toContain("items(id/videoId)");
        return new Response(
          JSON.stringify({
            items: [{ id: { videoId: "s_1" } }],
            nextPageToken: null,
            pageInfo: { totalResults: 1 },
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/videos")) {
        videoCount += 1;
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "s_1",
                snippet: { title: "Cached Video", channelTitle: "Dev" },
                contentDetails: { duration: "PT2M10S" },
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/playlists")) {
        return new Response(
          JSON.stringify({
            items: [{ id: "PL9999999999", snippet: { title: "Cached PL" } }],
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/playlistItems")) {
        return new Response(
          JSON.stringify({
            items: [{ contentDetails: { videoId: "s_1" } }],
          }),
          { status: 200 }
        );
      }

      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    // Concurrent search requests coalesce into 1 upstream call
    const [r1, r2] = await Promise.all([
      searchYouTubeVideosCached("NextJS"),
      searchYouTubeVideosCached("  nextjs "),
    ]);
    expect(searchCount).toBe(1);
    expect(videoCount).toBe(1);
    expect([r1.cacheStatus, r2.cacheStatus].sort()).toEqual(["HIT", "MISS"]);

    // Subsequent call hits cache with zero extra upstream requests
    const r3 = await searchYouTubeVideosCached("NEXTJS");
    expect(r3.cacheStatus).toBe("HIT");
    expect(searchCount).toBe(1);

    // Loading a playlist referencing s_1 skips videos.list because s_1 is in videoCache
    const pl1 = await fetchPlaylistWithVideosCached("PL9999999999");
    expect(pl1.cacheStatus).toBe("MISS");
    expect(videoCount).toBe(1);

    const pl2 = await fetchPlaylistWithVideosCached("PL9999999999");
    expect(pl2.cacheStatus).toBe("HIT");
  });

  it("maps YouTube 403 quota errors to QUOTA_OR_FORBIDDEN without caching failures", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: "Quota exceeded",
            errors: [{ reason: "quotaExceeded" }],
          },
        }),
        { status: 403 }
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    await expect(searchYouTubeVideos("react")).rejects.toBeInstanceOf(
      YouTubeServiceError
    );
    await expect(searchYouTubeVideos("react")).rejects.toMatchObject({
      code: "QUOTA_OR_FORBIDDEN",
      statusCode: 403,
    });
    // Both failed calls executed upstream because errors are never cached
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps upstream timeouts and network failures to 504/502 without caching", async () => {
    const timeoutErr = new Error("Request timed out");
    timeoutErr.name = "TimeoutError";

    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(timeoutErr)
      .mockRejectedValueOnce(new TypeError("fetch failed"));

    vi.stubGlobal("fetch", fetchMock);

    await expect(searchYouTubeVideos("docker")).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
      statusCode: 504,
    });

    await expect(searchYouTubeVideos("docker")).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
      statusCode: 502,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
