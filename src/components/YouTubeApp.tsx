"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, KeyRound } from "lucide-react";
import { PlaylistSidebar } from "@/components/PlaylistSidebar";
import { SearchHeader } from "@/components/SearchHeader";
import { SearchResults } from "@/components/SearchResults";
import { VideoPlayer } from "@/components/VideoPlayer";
import type {
  PlaylistApiResponse,
  SearchApiResponse,
  YouTubeApiErrorResponse,
  YouTubePlaylistMeta,
  YouTubeVideo,
} from "@/types/youtube";

interface YouTubeAppProps {
  initialPlaylistId: string;
  initialHasApiKey: boolean;
}

export function YouTubeApp({
  initialPlaylistId,
  initialHasApiKey,
}: YouTubeAppProps) {
  const [playlistMeta, setPlaylistMeta] = useState<YouTubePlaylistMeta | null>(
    null
  );
  const [playlistItems, setPlaylistItems] = useState<YouTubeVideo[]>([]);
  const [playlistNextPageToken, setPlaylistNextPageToken] = useState<
    string | null
  >(null);
  const [currentPlaylistId, setCurrentPlaylistId] = useState(initialPlaylistId);

  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [autoPlayOnSelect, setAutoPlayOnSelect] = useState(false);
  const [autoPlayNext, setAutoPlayNext] = useState(true);

  const [viewMode, setViewMode] = useState<"player" | "search">("player");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchItems, setSearchItems] = useState<YouTubeVideo[]>([]);
  const [searchNextPageToken, setSearchNextPageToken] = useState<string | null>(
    null
  );

  const [isLoadingPlaylist, setIsLoadingPlaylist] = useState(initialHasApiKey);
  const [isLoadingMorePlaylist, setIsLoadingMorePlaylist] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMoreSearch, setIsLoadingMoreSearch] = useState(false);

  const [errorState, setErrorState] = useState<YouTubeApiErrorResponse | null>(
    initialHasApiKey
      ? null
      : {
          code: "MISSING_API_KEY",
          error:
            "YOUTUBE_API_KEY is not configured yet. Add your YouTube Data API v3 key to .env.local and restart the server.",
        }
  );

  const fetchPlaylistPayload = useCallback(
    async (playlistIdOrUrl: string, pageToken?: string) => {
      const params = new URLSearchParams({ playlistId: playlistIdOrUrl });
      if (pageToken) {
        params.set("pageToken", pageToken);
      }

      const res = await fetch(`/api/youtube/playlist?${params.toString()}`);
      const data = (await res.json()) as
        | PlaylistApiResponse
        | YouTubeApiErrorResponse;

      if (!res.ok || "error" in data) {
        const errPayload = data as YouTubeApiErrorResponse;
        return {
          ok: false as const,
          error: {
            code: errPayload.code ?? ("UPSTREAM_ERROR" as const),
            error: errPayload.error ?? "Failed to load YouTube playlist.",
          },
        };
      }

      return { ok: true as const, data };
    },
    []
  );

  const applyPlaylistData = useCallback(
    (data: PlaylistApiResponse, isPagination: boolean) => {
      setPlaylistMeta(data.playlist);
      setCurrentPlaylistId(data.playlist.id);
      setPlaylistNextPageToken(data.nextPageToken);

      if (isPagination) {
        setPlaylistItems((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const next = data.items.filter((item) => !seen.has(item.id));
          return [...prev, ...next];
        });
      } else {
        setPlaylistItems(data.items);
        setActiveVideoId(data.items[0]?.id ?? null);
        setAutoPlayOnSelect(false);
        setViewMode("player");
      }
    },
    []
  );

  const loadPlaylist = useCallback(
    async (playlistIdOrUrl: string, pageToken?: string) => {
      const isPagination = Boolean(pageToken);
      if (isPagination) {
        setIsLoadingMorePlaylist(true);
      } else {
        setIsLoadingPlaylist(true);
      }
      setErrorState(null);

      try {
        const result = await fetchPlaylistPayload(playlistIdOrUrl, pageToken);
        if (!result.ok) {
          setErrorState(result.error);
          return;
        }
        applyPlaylistData(result.data, isPagination);
      } catch {
        setErrorState({
          code: "UPSTREAM_ERROR",
          error: "Network error while loading YouTube playlist.",
        });
      } finally {
        setIsLoadingPlaylist(false);
        setIsLoadingMorePlaylist(false);
      }
    },
    [applyPlaylistData, fetchPlaylistPayload]
  );

  useEffect(() => {
    if (!initialHasApiKey) {
      return;
    }

    let cancelled = false;

    void fetchPlaylistPayload(initialPlaylistId)
      .then((result) => {
        if (cancelled) {
          return;
        }
        if (!result.ok) {
          setErrorState(result.error);
          return;
        }
        applyPlaylistData(result.data, false);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorState({
            code: "UPSTREAM_ERROR",
            error: "Network error while loading YouTube playlist.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingPlaylist(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    applyPlaylistData,
    fetchPlaylistPayload,
    initialHasApiKey,
    initialPlaylistId,
  ]);

  const handleSearch = useCallback(
    async (query: string, pageToken?: string) => {
      const isPagination = Boolean(pageToken);
      if (isPagination) {
        setIsLoadingMoreSearch(true);
      } else {
        setIsSearching(true);
        setSearchQuery(query);
        setViewMode("search");
      }
      setErrorState(null);

      try {
        const params = new URLSearchParams({ q: query });
        if (pageToken) {
          params.set("pageToken", pageToken);
        }

        const res = await fetch(`/api/youtube/search?${params.toString()}`);
        const data = (await res.json()) as
          | SearchApiResponse
          | YouTubeApiErrorResponse;

        if (!res.ok || "error" in data) {
          const errPayload = data as YouTubeApiErrorResponse;
          setErrorState({
            code: errPayload.code ?? "UPSTREAM_ERROR",
            error: errPayload.error ?? "Failed to search YouTube videos.",
          });
          return;
        }

        setSearchNextPageToken(data.nextPageToken);
        if (isPagination) {
          setSearchItems((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            const next = data.items.filter((item) => !seen.has(item.id));
            return [...prev, ...next];
          });
        } else {
          setSearchItems(data.items);
        }
      } catch {
        setErrorState({
          code: "UPSTREAM_ERROR",
          error: "Network error while searching YouTube videos.",
        });
      } finally {
        setIsSearching(false);
        setIsLoadingMoreSearch(false);
      }
    },
    []
  );

  const activeVideo = useMemo(
    () => playlistItems.find((item) => item.id === activeVideoId) ?? null,
    [playlistItems, activeVideoId]
  );

  const queuedIds = useMemo(
    () => new Set(playlistItems.map((item) => item.id)),
    [playlistItems]
  );

  const handlePlayFromQueue = useCallback((video: YouTubeVideo) => {
    setActiveVideoId(video.id);
    setAutoPlayOnSelect(true);
    setViewMode("player");
  }, []);

  const handlePlayFromSearch = useCallback((video: YouTubeVideo) => {
    setPlaylistItems((prev) => {
      if (prev.some((item) => item.id === video.id)) {
        return prev;
      }
      return [video, ...prev];
    });
    setActiveVideoId(video.id);
    setAutoPlayOnSelect(true);
    setViewMode("player");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleAddToQueue = useCallback((video: YouTubeVideo) => {
    setPlaylistItems((prev) => {
      if (prev.some((item) => item.id === video.id)) {
        return prev;
      }
      return [...prev, video];
    });
    setActiveVideoId((prevId) => prevId ?? video.id);
  }, []);

  const handleRemoveFromQueue = useCallback(
    (videoId: string) => {
      setPlaylistItems((prev) => {
        const idx = prev.findIndex((item) => item.id === videoId);
        const filtered = prev.filter((item) => item.id !== videoId);
        if (videoId === activeVideoId) {
          const fallback = filtered[idx] ?? filtered[idx - 1] ?? null;
          setActiveVideoId(fallback?.id ?? null);
        }
        return filtered;
      });
    },
    [activeVideoId]
  );

  const handlePrevious = useCallback(() => {
    const idx = playlistItems.findIndex((item) => item.id === activeVideoId);
    if (idx > 0) {
      setActiveVideoId(playlistItems[idx - 1].id);
      setAutoPlayOnSelect(true);
    }
  }, [playlistItems, activeVideoId]);

  const handleNext = useCallback(() => {
    const idx = playlistItems.findIndex((item) => item.id === activeVideoId);
    if (idx >= 0 && idx < playlistItems.length - 1) {
      setActiveVideoId(playlistItems[idx + 1].id);
      setAutoPlayOnSelect(true);
    }
  }, [playlistItems, activeVideoId]);

  const handleVideoEnded = useCallback(() => {
    if (autoPlayNext) {
      handleNext();
    }
  }, [autoPlayNext, handleNext]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d12] text-slate-100">
      <SearchHeader
        onSearch={(q) => void handleSearch(q)}
        onLoadPlaylist={(input) => void loadPlaylist(input)}
        onSelectPlayerView={() => setViewMode("player")}
        isSearching={isSearching}
        isLoadingPlaylist={isLoadingPlaylist}
        hasSearchResults={searchQuery.length > 0}
        viewMode={viewMode}
        onToggleViewMode={setViewMode}
        currentPlaylistId={currentPlaylistId}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {errorState && (
          <div
            role="alert"
            className={`mb-6 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
              errorState.code === "MISSING_API_KEY"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                : "border-red-500/40 bg-red-500/10 text-red-200"
            }`}
          >
            {errorState.code === "MISSING_API_KEY" ? (
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">
                {errorState.code === "MISSING_API_KEY"
                  ? "YouTube Data API v3 Key Required"
                  : "YouTube API Error"}
              </p>
              <p className="text-xs opacity-90 sm:text-sm">{errorState.error}</p>
              {errorState.code === "MISSING_API_KEY" && (
                <p className="pt-1 font-mono text-xs text-amber-100/90">
                  cp .env.example .env.local # then set YOUTUBE_API_KEY=your_key
                </p>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {viewMode === "search" ? (
              <SearchResults
                query={searchQuery}
                items={searchItems}
                queuedIds={queuedIds}
                isLoading={isSearching}
                isLoadingMore={isLoadingMoreSearch}
                hasMore={Boolean(searchNextPageToken)}
                onPlayVideo={handlePlayFromSearch}
                onAddToQueue={handleAddToQueue}
                onLoadMore={() =>
                  searchNextPageToken &&
                  void handleSearch(searchQuery, searchNextPageToken)
                }
                onBackToPlayer={() => setViewMode("player")}
              />
            ) : (
              <VideoPlayer
                video={activeVideo}
                autoPlayOnSelect={autoPlayOnSelect}
                onVideoEnded={handleVideoEnded}
              />
            )}
          </div>

          <div className="lg:col-span-4">
            <PlaylistSidebar
              playlistMeta={playlistMeta}
              items={playlistItems}
              activeVideoId={activeVideoId}
              autoPlayNext={autoPlayNext}
              onToggleAutoPlayNext={() => setAutoPlayNext((prev) => !prev)}
              onSelectVideo={handlePlayFromQueue}
              onRemoveVideo={handleRemoveFromQueue}
              onPrevious={handlePrevious}
              onNext={handleNext}
              hasMore={Boolean(playlistNextPageToken)}
              isLoadingMore={isLoadingMorePlaylist}
              isLoading={isLoadingPlaylist}
              onLoadMore={() =>
                playlistNextPageToken &&
                void loadPlaylist(currentPlaylistId, playlistNextPageToken)
              }
            />
          </div>
        </div>
      </main>
    </div>
  );
}
