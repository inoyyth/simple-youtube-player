import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_YOUTUBE_PLAYLIST_ID } from "@/lib/format";
import {
  fetchPlaylistWithVideosCached,
  YouTubeServiceError,
} from "@/lib/youtube";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const requestedId = searchParams.get("playlistId")?.trim();
  const pageToken = searchParams.get("pageToken")?.trim() || undefined;

  const playlistId =
    requestedId ||
    process.env.DEFAULT_YOUTUBE_PLAYLIST_ID?.trim() ||
    DEFAULT_YOUTUBE_PLAYLIST_ID;

  try {
    const { data, cacheStatus } = await fetchPlaylistWithVideosCached(
      playlistId,
      pageToken
    );
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "X-Cache": cacheStatus,
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    if (error instanceof YouTubeServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      {
        error: "Unexpected server error while fetching YouTube playlist.",
        code: "UPSTREAM_ERROR",
      },
      { status: 500 }
    );
  }
}
