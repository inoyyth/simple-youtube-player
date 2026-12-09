"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown, ChevronUp, Eye, ThumbsUp, User } from "lucide-react";
import { formatCompactNumber, formatPublishedDate } from "@/lib/format";
import type { YouTubeVideo } from "@/types/youtube";

interface YTPlayerOptions {
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onStateChange?: (event: YTPlayerEvent) => void;
  };
}

interface YTPlayerInstance {
  destroy: () => void;
}

interface YTPlayerEvent {
  data: number;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: YTPlayerOptions
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const apiReadyListeners = new Set<() => void>();
let isApiReadyHooked = false;

function subscribeYouTubeIframeAPIReady(listener: () => void): () => void {
  apiReadyListeners.add(listener);

  if (!isApiReadyHooked) {
    isApiReadyHooked = true;
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (previousReady) {
        try {
          previousReady();
        } catch {
          // Ignore errors from any prior external handler
        }
      }
      for (const cb of Array.from(apiReadyListeners)) {
        cb();
      }
    };
  }

  if (
    !document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    )
  ) {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    document.body.appendChild(script);
  }

  return () => {
    apiReadyListeners.delete(listener);
  };
}

interface VideoPlayerProps {
  video: YouTubeVideo | null;
  autoPlayOnSelect: boolean;
  onVideoEnded: () => void;
}

export function VideoPlayer({
  video,
  autoPlayOnSelect,
  onVideoEnded,
}: VideoPlayerProps) {
  const [expandedForVideoId, setExpandedForVideoId] = useState<string | null>(
    null
  );
  const expandedDescription = Boolean(video && expandedForVideoId === video.id);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const onEndedRef = useRef(onVideoEnded);
  const autoPlayRef = useRef(autoPlayOnSelect);
  const titleRef = useRef(video?.title ?? "YouTube video player");

  useEffect(() => {
    onEndedRef.current = onVideoEnded;
  }, [onVideoEnded]);

  useEffect(() => {
    autoPlayRef.current = autoPlayOnSelect;
  }, [autoPlayOnSelect]);

  useEffect(() => {
    titleRef.current = video?.title ?? "YouTube video player";
  }, [video?.title]);

  useEffect(() => {
    const container = containerRef.current;
    if (!video?.id || !container) {
      return;
    }

    let cancelled = false;
    let unsubscribeApiReady: (() => void) | null = null;
    const shouldAutoPlay = autoPlayRef.current ? 1 : 0;
    const origin = window.location.origin;

    // Manage the embed DOM imperatively inside a React-owned wrapper div so
    // YT.Player.destroy() never detaches or corrupts a React-managed DOM node
    // across Strict Mode double-mounts or view switches.
    container.innerHTML = "";

    const handleStateChange = (event: YTPlayerEvent) => {
      // 0 corresponds to YT.PlayerState.ENDED
      if (event.data === 0) {
        onEndedRef.current();
      }
    };

    const appendEmbedIframe = () => {
      const iframe = document.createElement("iframe");
      const params = new URLSearchParams({
        enablejsapi: "1",
        rel: "0",
        modestbranding: "1",
        autoplay: String(shouldAutoPlay),
        origin,
      });
      iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(
        video.id
      )}?${params.toString()}`;
      iframe.title = titleRef.current;
      iframe.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.className = "h-full w-full border-0";
      container.appendChild(iframe);
      return iframe;
    };

    if (window.YT?.Player) {
      const targetDiv = document.createElement("div");
      targetDiv.className = "h-full w-full";
      container.appendChild(targetDiv);

      try {
        playerRef.current = new window.YT.Player(targetDiv, {
          width: "100%",
          height: "100%",
          videoId: video.id,
          playerVars: {
            autoplay: shouldAutoPlay,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin,
          },
          events: {
            onStateChange: handleStateChange,
          },
        });
      } catch {
        playerRef.current = null;
        container.innerHTML = "";
        appendEmbedIframe();
      }
    } else {
      // Render standard embed iframe immediately while YouTube IFrame API loads
      const iframe = appendEmbedIframe();

      unsubscribeApiReady = subscribeYouTubeIframeAPIReady(() => {
        if (cancelled || !iframe.isConnected || !window.YT?.Player) {
          return;
        }
        try {
          playerRef.current = new window.YT.Player(iframe, {
            events: {
              onStateChange: handleStateChange,
            },
          });
        } catch {
          playerRef.current = null;
        }
      });
    }

    return () => {
      cancelled = true;
      unsubscribeApiReady?.();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore YT.Player cleanup errors
      }
      playerRef.current = null;
      container.innerHTML = "";
    };
  }, [video?.id]);

  if (!video) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-2xl border border-slate-800 bg-[#131722] p-8 text-center">
        <div className="max-w-md space-y-2">
          <p className="text-base font-medium text-slate-200">
            No video selected
          </p>
          <p className="text-sm text-slate-400">
            Pick a video from the playlist on the right or search YouTube above
            to start watching.
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div
        ref={containerRef}
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-slate-800 bg-black shadow-2xl [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0"
      />

      <div className="rounded-2xl border border-slate-800/80 bg-[#131722] p-4 sm:p-5">
        <h1 className="text-lg font-semibold leading-snug text-white sm:text-xl">
          {video.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300 sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium text-white">
            <User className="h-4 w-4 text-red-400" />
            {video.channelTitle}
          </span>

          {video.viewCount && (
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Eye className="h-4 w-4" />
              {formatCompactNumber(video.viewCount)} views
            </span>
          )}

          {video.likeCount && (
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <ThumbsUp className="h-4 w-4" />
              {formatCompactNumber(video.likeCount)} likes
            </span>
          )}

          {video.publishedAt && (
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Calendar className="h-4 w-4" />
              {formatPublishedDate(video.publishedAt)}
            </span>
          )}
        </div>

        {video.description && (
          <div className="mt-4 border-t border-slate-800 pt-3">
            <p
              className={`whitespace-pre-line text-sm leading-relaxed text-slate-300 ${
                expandedDescription ? "" : "line-clamp-3"
              }`}
            >
              {video.description}
            </p>
            <button
              type="button"
              onClick={() =>
                setExpandedForVideoId((prev) =>
                  prev === video.id ? null : video.id
                )
              }
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white"
            >
              {expandedDescription ? (
                <>
                  Show less <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Show more <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
