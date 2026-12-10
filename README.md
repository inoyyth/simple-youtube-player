# StreamQueue — YouTube Player & Playlist App

A modern **React + Next.js (App Router) + TypeScript + Tailwind CSS** web application that plays YouTube playlists, provides a YouTube video search bar, and lets you manage an interactive **Up-Next** queue powered by the **YouTube Data API v3** (`https://www.googleapis.com/youtube/v3`).

---

## Features

- **YouTube Video Search Bar**: Search YouTube videos in real time via `GET /api/youtube/search`, browse paginated results, and either **Play Now** or **Add** videos to your active playlist queue.
- **YouTube Playlist Loader**: Automatically loads a configurable default YouTube playlist on startup (`DEFAULT_YOUTUBE_PLAYLIST_ID`) and lets users load any public YouTube playlist by URL or Playlist ID.
- **Interactive Video Player & Queue**:
  - Embedded YouTube IFrame Player with **Auto-Next** support when a video ends.
  - **Previous / Next** track controls, active-item indicator, video durations, view/like counts, and expandable descriptions.
  - Queue management (add from search results, remove items from the playlist sidebar, paginate large playlists).
- **Server-Side API Proxy & Quota Saver**:
  - Keeps `YOUTUBE_API_KEY` private on the server inside Next.js Route Handlers (`/api/youtube/playlist` and `/api/youtube/search`).
  - Requests only required `part` and `fields` parameters (`playlistItems` uses `part=contentDetails`, `search` uses `part=id`).
  - Batches up to **50 comma-separated IDs** in a single `videos.list` request instead of looping one by one.
  - Caches playlist metadata, playlist pages, search results, and video details in a bounded backend TTL + LRU cache with in-flight request deduplication (`X-Cache: HIT | MISS`), preventing page refreshes from burning daily quota.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router) & React 19
- **Language**: TypeScript 5
- **Styling**: Tailwind CSS 4 + `lucide-react` icons
- **External API**: YouTube Data API v3 (`https://www.googleapis.com/youtube/v3`)
- **Testing**: Vitest

---

## Network Requirements

- **Server (Next.js / Docker container)** requires outbound HTTPS access to:
  - `www.googleapis.com` (YouTube Data API v3 metadata & search)
  - `i.ytimg.com` (thumbnail loading via `/_next/image`)
- **User Browser** requires access to:
  - `www.youtube.com` and `googlevideo.com` for embedded video playback. On networks that block YouTube, the UI, search results, and playlist queue still load from the server, while the player displays a non-blocking network warning.

---

## Prerequisites

- **Node.js** `20+` (developed on Node `v24.15.0`) and **npm**
- A **Google Cloud** project with the **YouTube Data API v3** enabled and an API key

### How to Get a YouTube Data API v3 Key

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project.
3. Navigate to **APIs & Services → Library**, search for **YouTube Data API v3**, and click **Enable**.
4. Navigate to **APIs & Services → Credentials**, click **Create Credentials → API key**, and copy the generated key.
5. *(Recommended)* Restrict the key to **YouTube Data API v3** under **API restrictions**.

---

## Getting Started

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables**

   Copy `.env.example` to `.env.local` and add your YouTube API key:

   ```bash
   cp .env.example .env.local
   ```

   Edit `.env.local`:

   ```env
   YOUTUBE_API_KEY=your_youtube_data_api_v3_key_here
   DEFAULT_YOUTUBE_PLAYLIST_ID=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf
   YOUTUBE_PLAYLIST_CACHE_TTL_SECONDS=900
   YOUTUBE_SEARCH_CACHE_TTL_SECONDS=600
   YOUTUBE_VIDEO_CACHE_TTL_SECONDS=1800
   ```

3. **Run the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Running with Docker

The project includes a multi-stage [Dockerfile](Dockerfile) based on **Node.js 26 Active LTS (`node:26-alpine`)** with Next.js `output: "standalone"` enabled in [next.config.ts](next.config.ts). Environment files (`.env`, `.env.local`) are excluded from build layers via [.dockerignore](.dockerignore) and injected only at runtime.

### Option 1: Docker Compose (Recommended)

```bash
# Build and start in detached mode (loads .env, .env.production, .env.local, .env.production.local)
# Set APP_PORT (or PORT) in .env to customize the host port (default: 3000)
docker compose up --build -d

# Or forward the port and runtime config from a production env file
docker compose --env-file .env.production up --build -d

# View logs
docker compose logs -f

# Stop and remove containers
docker compose down
```

### Option 2: Docker CLI

```bash
# Build the image
docker build -t youtube-player .

# Run the container with your runtime environment file
docker run --rm -p 3000:3000 --env-file .env.local youtube-player
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Starts the Next.js development server on `http://localhost:3000` |
| `npm run build` | Builds the optimized production bundle |
| `npm run start` | Starts the production Next.js server |
| `npm run lint` | Runs ESLint across the repository |
| `npm run typecheck` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Runs Vitest unit and API route handler tests |

---

## API Route Handlers

All YouTube Data API v3 calls are proxied through Next.js server routes:

### `GET /api/youtube/playlist`

Fetches playlist metadata (`/playlists`), playlist entries (`/playlistItems`), and full video durations/statistics (`/videos`).

- **Query Parameters**:
  - `playlistId` *(optional)* — YouTube playlist ID or full playlist URL. Defaults to `DEFAULT_YOUTUBE_PLAYLIST_ID`.
  - `pageToken` *(optional)* — Pagination token for loading the next page of playlist videos.

### `GET /api/youtube/search`

Searches YouTube videos (`/search?type=video`) and enriches each result with duration and view/like statistics (`/videos`).

- **Query Parameters**:
  - `q` *(required)* — Search query string.
  - `pageToken` *(optional)* — Pagination token for loading more search results.

---

## Project Structure

```text
├── .dockerignore
├── .env.example
├── Dockerfile
├── compose.yaml
├── next.config.ts
├── package.json
├── vitest.config.mts
├── README.md
└── src
    ├── app
    │   ├── api/youtube
    │   │   ├── __tests__/routes.test.ts
    │   │   ├── playlist/route.ts
    │   │   └── search/route.ts
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components
    │   ├── PlaylistSidebar.tsx
    │   ├── SearchHeader.tsx
    │   ├── SearchResults.tsx
    │   ├── VideoPlayer.tsx
    │   ├── VideoThumbnail.tsx
    │   └── YouTubeApp.tsx
    ├── lib
    │   ├── __tests__/youtube.test.ts
    │   ├── cache.ts
    │   ├── format.ts
    │   └── youtube.ts
    └── types
        └── youtube.ts
```
