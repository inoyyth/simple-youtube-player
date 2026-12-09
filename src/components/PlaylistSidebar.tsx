"use client";

import Image from "next/image";
import {
  ListMusic,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import type { YouTubePlaylistMeta, YouTubeVideo } from "@/types/youtube";

interface PlaylistSidebarProps {
  playlistMeta: YouTubePlaylistMeta | null;
  items: YouTubeVideo[];
  activeVideoId: string | null;
  autoPlayNext: boolean;
  onToggleAutoPlayNext: () => void;
  onSelectVideo: (video: YouTubeVideo) => void;
  onRemoveVideo: (videoId: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
}

export function PlaylistSidebar({
  playlistMeta,
  items,
  activeVideoId,
  autoPlayNext,
  onToggleAutoPlayNext,
  onSelectVideo,
  onRemoveVideo,
  onPrevious,
  onNext,
  hasMore,
  isLoadingMore,
  isLoading,
  onLoadMore,
}: PlaylistSidebarProps) {
  const activeIndex = items.findIndex((item) => item.id === activeVideoId);

  return (
    <aside
      className="flex h-fit max-h-[calc(100vh-6.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#131722]"
      aria-label="YouTube playlist queue"
    >
      <div className="border-b border-slate-800 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-red-400">
              <ListMusic className="h-3.5 w-3.5" />
              <span>Playlist Queue</span>
            </div>
            <h2 className="mt-1 truncate text-base font-semibold text-white">
              {playlistMeta?.title ?? "Up Next"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {items.length > 0 && activeIndex >= 0
                ? `${activeIndex + 1} / ${items.length} loaded`
                : `${items.length} videos`}
              {playlistMeta?.channelTitle ? ` · ${playlistMeta.channelTitle}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrevious}
              disabled={items.length === 0 || activeIndex <= 0}
              aria-label="Previous video"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0b0d12] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={
                items.length === 0 ||
                activeIndex < 0 ||
                activeIndex >= items.length - 1
              }
              aria-label="Next video"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0b0d12] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleAutoPlayNext}
            aria-pressed={autoPlayNext}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              autoPlayNext
                ? "border-red-500/60 bg-red-500/15 text-red-300"
                : "border-slate-700/80 bg-[#0b0d12] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            Auto-Next
          </button>
        </div>
      </div>

      <div className="custom-scrollbar flex-1 overflow-y-auto p-2">
        {isLoading ? (
          <div className="space-y-2 p-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex animate-pulse gap-3 rounded-xl p-2"
              >
                <div className="h-16 w-28 shrink-0 rounded-lg bg-slate-800" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3.5 w-5/6 rounded bg-slate-800" />
                  <div className="h-3 w-1/2 rounded bg-slate-800" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">
            No videos in this playlist yet. Search YouTube above to add videos!
          </div>
        ) : (
          <ul className="space-y-1">
            {items.map((item, idx) => {
              const isActive = item.id === activeVideoId;
              return (
                <li key={item.id}>
                  <div
                    className={`group flex items-center gap-2.5 rounded-xl p-2 transition ${
                      isActive
                        ? "bg-red-500/15 ring-1 ring-red-500/40"
                        : "hover:bg-slate-800/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectVideo(item)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="w-5 shrink-0 text-center text-xs font-medium text-slate-500">
                        {isActive ? (
                          <Play className="mx-auto h-3.5 w-3.5 fill-red-500 text-red-500" />
                        ) : (
                          idx + 1
                        )}
                      </span>

                      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                        {item.thumbnailUrl ? (
                          <Image
                            src={item.thumbnailUrl}
                            alt={item.title}
                            fill
                            sizes="112px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-slate-600">
                            No image
                          </div>
                        )}
                        {item.durationFormatted && (
                          <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                            {item.durationFormatted}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`line-clamp-2 text-xs font-medium leading-snug ${
                            isActive ? "text-white" : "text-slate-200"
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          {item.channelTitle}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveVideo(item.id)}
                      aria-label={`Remove ${item.title} from playlist`}
                      className="shrink-0 rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-slate-700/70 hover:text-red-400 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {hasMore && !isLoading && (
          <div className="p-2 pt-3">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className="w-full rounded-xl border border-slate-700/80 bg-[#0b0d12] py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
            >
              {isLoadingMore ? "Loading more..." : "Load More Videos"}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
