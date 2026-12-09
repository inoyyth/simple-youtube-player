import { DEFAULT_YOUTUBE_PLAYLIST_ID } from "@/lib/format";
import { YouTubeApp } from "@/components/YouTubeApp";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const defaultPlaylistId =
    process.env.DEFAULT_YOUTUBE_PLAYLIST_ID?.trim() || DEFAULT_YOUTUBE_PLAYLIST_ID;
  const hasApiKey = Boolean(process.env.YOUTUBE_API_KEY?.trim());

  return (
    <YouTubeApp
      initialPlaylistId={defaultPlaylistId}
      initialHasApiKey={hasApiKey}
    />
  );
}
