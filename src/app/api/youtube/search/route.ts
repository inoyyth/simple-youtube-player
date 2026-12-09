import { NextRequest, NextResponse } from "next/server";
import {
  searchYouTubeVideosCached,
  YouTubeServiceError,
} from "@/lib/youtube";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const pageToken = searchParams.get("pageToken")?.trim() || undefined;

  try {
    const { data, cacheStatus } = await searchYouTubeVideosCached(
      query,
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
        error: "Unexpected server error while searching YouTube videos.",
        code: "UPSTREAM_ERROR",
      },
      { status: 500 }
    );
  }
}
