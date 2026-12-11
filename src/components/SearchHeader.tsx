"use client";

import { useState, type FormEvent } from "react";
import { ListVideo, PlaySquare, Search, X } from "lucide-react";

interface SearchHeaderProps {
  onSearch: (query: string) => void;
  onLoadPlaylist: (playlistInput: string) => void;
  onSelectPlayerView: () => void;
  isSearching: boolean;
  isLoadingPlaylist: boolean;
  hasSearchResults: boolean;
  viewMode: "player" | "search";
  onToggleViewMode: (mode: "player" | "search") => void;
  currentPlaylistId: string;
}

export function SearchHeader({
  onSearch,
  onLoadPlaylist,
  onSelectPlayerView,
  isSearching,
  isLoadingPlaylist,
  hasSearchResults,
  viewMode,
  onToggleViewMode,
  currentPlaylistId,
}: SearchHeaderProps) {
  const [searchInput, setSearchInput] = useState("");
  const [playlistInput, setPlaylistInput] = useState("");
  const [showPlaylistForm, setShowPlaylistForm] = useState(false);

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      return;
    }
    onSearch(trimmed);
  };

  const handlePlaylistSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = playlistInput.trim();
    if (!trimmed) {
      return;
    }
    onLoadPlaylist(trimmed);
    setShowPlaylistForm(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b0d12]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onSelectPlayerView}
          className="flex items-center gap-2.5 text-left transition-opacity hover:opacity-90"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-lg shadow-red-600/25">
            <PlaySquare className="h-5 w-5" />
          </span>
          <div>
            <span className="block text-base font-semibold tracking-tight text-white">
              YouCroot
            </span>
            <span className="block text-[11px] text-slate-400">
              Limited Stream Youtube Video
            </span>
          </div>
        </button>

        <form
          onSubmit={handleSearchSubmit}
          className="order-3 flex w-full flex-1 items-center gap-2 sm:order-2 sm:mx-4 sm:w-auto"
          role="search"
          aria-label="Search YouTube videos"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search YouTube videos..."
              aria-label="Search YouTube videos"
              className="w-full rounded-xl border border-slate-700/80 bg-[#131722] py-2 pl-10 pr-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isSearching || !searchInput.trim()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSearching ? "Searching..." : "Search"}
          </button>
        </form>

        <div className="order-2 ml-auto flex items-center gap-2 sm:order-3 sm:ml-0">
          {hasSearchResults && (
            <div className="flex rounded-xl border border-slate-800 bg-[#131722] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onToggleViewMode("player")}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                  viewMode === "player"
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Player
              </button>
              <button
                type="button"
                onClick={() => onToggleViewMode("search")}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                  viewMode === "search"
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Results
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowPlaylistForm((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              showPlaylistForm
                ? "border-red-500/60 bg-red-500/10 text-red-300"
                : "border-slate-700/80 bg-[#131722] text-slate-200 hover:border-slate-600 hover:bg-slate-800"
            }`}
          >
            <ListVideo className="h-4 w-4" />
            <span className="hidden md:inline">Load Playlist</span>
          </button>
        </div>
      </div>

      {showPlaylistForm && (
        <div className="border-t border-slate-800/80 bg-[#10141e]">
          <form
            onSubmit={handlePlaylistSubmit}
            className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-6"
          >
            <label
              htmlFor="playlist-url-input"
              className="text-xs font-medium text-slate-300 sm:shrink-0"
            >
              Playlist URL or ID:
            </label>
            <input
              id="playlist-url-input"
              type="text"
              value={playlistInput}
              onChange={(e) => setPlaylistInput(e.target.value)}
              placeholder={`e.g. https://www.youtube.com/playlist?list=${currentPlaylistId}`}
              className="flex-1 rounded-lg border border-slate-700 bg-[#0b0d12] px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isLoadingPlaylist || !playlistInput.trim()}
                className="rounded-lg bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoadingPlaylist ? "Loading..." : "Load"}
              </button>
              <button
                type="button"
                onClick={() => setShowPlaylistForm(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}
