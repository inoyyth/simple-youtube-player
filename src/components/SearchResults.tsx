"use client";

import Image from "next/image";
import { ArrowLeft, Check, Play, Plus } from "lucide-react";
import { formatCompactNumber, formatPublishedDate } from "@/lib/format";
import type { YouTubeVideo } from "@/types/youtube";

interface SearchResultsProps {
  query: string;
  items: YouTubeVideo[];
  queuedIds: Set<string>;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  onPlayVideo: (video: YouTubeVideo) => void;
  onAddToQueue: (video: YouTubeVideo) => void;
  onLoadMore: () => void;
  onBackToPlayer: () => void;
}

export function SearchResults({
  query,
  items,
  queuedIds,
  isLoading,
  isLoadingMore,
  hasMore,
  onPlayVideo,
  onAddToQueue,
  onLoadMore,
  onBackToPlayer,
}: SearchResultsProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-[#131722] px-4 py-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Search results for{" "}
            <span className="text-red-400">&ldquo;{query}&rdquo;</span>
          </h2>
          <p className="text-xs text-slate-400">
            {isLoading
              ? "Searching YouTube..."
              : `${items.length} videos loaded — play immediately or add to your playlist`}
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToPlayer}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0b0d12] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Player
        </button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="animate-pulse overflow-hidden rounded-2xl border border-slate-800 bg-[#131722]"
            >
              <div className="aspect-video bg-slate-800" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-5/6 rounded bg-slate-800" />
                <div className="h-3 w-1/2 rounded bg-slate-800" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#131722] p-10 text-center">
          <p className="text-sm font-medium text-slate-200">
            No matching YouTube videos were found.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Try a different search keyword.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((video) => {
              const isQueued = queuedIds.has(video.id);
              return (
                <article
                  key={video.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-800/80 bg-[#131722] transition hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => onPlayVideo(video)}
                    className="group relative aspect-video w-full overflow-hidden bg-slate-900 text-left"
                  >
                    {video.thumbnailUrl ? (
                      <Image
                        src={video.thumbnailUrl}
                        alt={video.title}
                        fill
                        sizes="(max-width: 640px) 100vw, 420px"
                        className="object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-slate-600">
                        No thumbnail
                      </div>
                    )}
                    {video.durationFormatted && (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/85 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white">
                        {video.durationFormatted}
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-white">
                        {video.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        {video.channelTitle}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {video.viewCount
                          ? `${formatCompactNumber(video.viewCount)} views`
                          : ""}
                        {video.viewCount && video.publishedAt ? " · " : ""}
                        {video.publishedAt
                          ? formatPublishedDate(video.publishedAt)
                          : ""}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayVideo(video)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-500"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Play Now
                      </button>

                      <button
                        type="button"
                        onClick={() => onAddToQueue(video)}
                        disabled={isQueued}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                          isQueued
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                            : "border-slate-700 bg-[#0b0d12] text-slate-200 hover:bg-slate-800"
                        }`}
                      >
                        {isQueued ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            In Playlist
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="rounded-xl border border-slate-700 bg-[#131722] px-5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
              >
                {isLoadingMore ? "Loading more..." : "Load More Results"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
