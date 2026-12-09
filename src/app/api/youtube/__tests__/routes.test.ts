import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getPlaylist } from "@/app/api/youtube/playlist/route";
import { GET as searchVideos } from "@/app/api/youtube/search/route";
import { clearYouTubeCaches } from "@/lib/cache";

describe("YouTube API route handlers", () => {
  const originalKey = process.env.YOUTUBE_API_KEY;

  beforeEach(() => {
    process.env.YOUTUBE_API_KEY = "test-route-key";
    clearYouTubeCaches();
  });

  afterEach(() => {
    process.env.YOUTUBE_API_KEY = originalKey;
    clearYouTubeCaches();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns 400 when search query 'q' is missing", async () => {
    const req = new NextRequest("http://localhost:3000/api/youtube/search");
    const res = await searchVideos(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.code).toBe("INVALID_REQUEST");
  });

  it("returns 503 when YOUTUBE_API_KEY is missing on playlist request", async () => {
    delete process.env.YOUTUBE_API_KEY;

    const req = new NextRequest(
      "http://localhost:3000/api/youtube/playlist?playlistId=PL1234567890"
    );
    const res = await getPlaylist(req);
    const json = await res.json();

    expect(res.status).toBe(503);
    expect(json.code).toBe("MISSING_API_KEY");
  });

  it("returns 200 with hydrated search results and serves subsequent refreshes from cache", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));

      if (url.pathname.endsWith("/search")) {
        return new Response(
          JSON.stringify({
            items: [{ id: { videoId: "abc123" } }],
            nextPageToken: "PAGE_2",
            pageInfo: { totalResults: 100 },
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/videos")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "abc123",
                snippet: {
                  title: "TypeScript Tips",
                  description: "Useful patterns",
                  channelTitle: "Dev Channel",
                  channelId: "ch_dev",
                  publishedAt: "2026-02-01T00:00:00Z",
                  thumbnails: { high: { url: "https://i.ytimg.com/vi/abc123/hqdefault.jpg" } },
                },
                contentDetails: { duration: "PT5M30S" },
                statistics: { viewCount: "2500", likeCount: "180" },
              },
            ],
          }),
          { status: 200 }
        );
      }

      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const req1 = new NextRequest(
      "http://localhost:3000/api/youtube/search?q=typescript"
    );
    const res1 = await searchVideos(req1);
    const json1 = await res1.json();

    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");
    expect(res1.headers.get("Cache-Control")).toContain("max-age=60");
    expect(json1.query).toBe("typescript");
    expect(json1.nextPageToken).toBe("PAGE_2");
    expect(json1.items).toHaveLength(1);
    expect(json1.items[0].durationFormatted).toBe("5:30");

    // Simulated refresh / repeat request hits backend cache
    const req2 = new NextRequest(
      "http://localhost:3000/api/youtube/search?q=TypeScript"
    );
    const res2 = await searchVideos(req2);
    const json2 = await res2.json();

    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-Cache")).toBe("HIT");
    expect(json2.items[0].id).toBe("abc123");
    // Only 1 /search + 1 /videos fetch across both requests
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("caches playlist responses across page refreshes with X-Cache header", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));

      if (url.pathname.endsWith("/playlists")) {
        return new Response(
          JSON.stringify({
            items: [{ id: "PL1234567890", snippet: { title: "Saved PL" } }],
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/playlistItems")) {
        return new Response(
          JSON.stringify({
            items: [{ contentDetails: { videoId: "v1" } }],
          }),
          { status: 200 }
        );
      }

      if (url.pathname.endsWith("/videos")) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "v1",
                snippet: { title: "Cached PL Video", channelTitle: "Channel" },
                contentDetails: { duration: "PT3M15S" },
              },
            ],
          }),
          { status: 200 }
        );
      }

      return new Response("Not Found", { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const res1 = await getPlaylist(
      new NextRequest(
        "http://localhost:3000/api/youtube/playlist?playlistId=PL1234567890"
      )
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("X-Cache")).toBe("MISS");

    const res2 = await getPlaylist(
      new NextRequest(
        "http://localhost:3000/api/youtube/playlist?playlistId=PL1234567890"
      )
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-Cache")).toBe("HIT");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
