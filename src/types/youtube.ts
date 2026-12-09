export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  channelId: string;
  publishedAt: string;
  thumbnailUrl: string;
  durationIso: string;
  durationFormatted: string;
  viewCount?: string;
  likeCount?: string;
}

export interface YouTubePlaylistMeta {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  thumbnailUrl: string;
  itemCount: number;
}

export interface PlaylistApiResponse {
  playlist: YouTubePlaylistMeta;
  items: YouTubeVideo[];
  nextPageToken: string | null;
}

export interface SearchApiResponse {
  query: string;
  items: YouTubeVideo[];
  nextPageToken: string | null;
  totalResults: number;
}

export interface YouTubeApiErrorResponse {
  error: string;
  code:
    | "MISSING_API_KEY"
    | "INVALID_REQUEST"
    | "NOT_FOUND"
    | "QUOTA_OR_FORBIDDEN"
    | "UPSTREAM_ERROR";
}
