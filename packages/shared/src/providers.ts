/**
 * Provider Registry for Webhook Context Variables, Presets & Verification Specifications
 */

export type VerificationType =
  | "NONE"
  | "HMAC_SHA256"
  | "HMAC_SHA256_BASE64"
  | "HEADER_TOKEN"
  | "BEARER_TOKEN"
  | "QUERY_TOKEN"
  | "STRIPE_SIGNATURE"
  | "TWITCH_EVENTSUB"
  | "SVIX_SIGNATURE";

export interface ProviderVariable {
  name: string;
  path: string;
  description: string;
  example: string;
}

export interface ActivityPreset {
  id: string;
  name: string;
  description: string;
  template: string;
  conditionFilter?: string;
  samplePayload: Record<string, unknown>;
}

export interface WebhookProvider {
  id: string;
  displayName: string;
  category:
    | "Developer Tools"
    | "Media & Entertainment"
    | "E-Commerce & Payments"
    | "Smart Home & Ops"
    | "Streaming & Community"
    | "Communication"
    | "General";
  iconName: string;
  description: string;
  secretVerification: {
    type: VerificationType;
    headerName?: string;
    queryParam?: string;
    instructions: string;
  };
  variables: ProviderVariable[];
  presets: ActivityPreset[];
}

export const WEBHOOK_PROVIDERS: Record<string, WebhookProvider> = {
  custom: {
    id: "custom",
    displayName: "Custom Webhook",
    category: "General",
    iconName: "Webhook",
    description:
      "Generic HTTP POST webhook receiver accepting arbitrary JSON payloads.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Webhook-Secret",
      instructions:
        "Match optional secret via 'X-Webhook-Secret' header or '?secret=' URL query parameter.",
    },
    variables: [
      {
        name: "Event Name",
        path: "event",
        description: "Event type or name",
        example: "user_created",
      },
      {
        name: "Message Text",
        path: "message",
        description: "Primary body message",
        example: "Action completed successfully",
      },
      {
        name: "User ID",
        path: "user.id",
        description: "Identifier of target user",
        example: "usr_99812",
      },
      {
        name: "Status",
        path: "status",
        description: "Status string",
        example: "success",
      },
    ],
    presets: [
      {
        id: "generic_alert",
        name: "Generic Alert Notification",
        description: "Share custom webhook events directly to Nostr.",
        template:
          "📢 Webhook Notification [{{event}}]: {{message}} (Status: {{status}})",
        conditionFilter: 'status == "success"',
        samplePayload: {
          event: "deploy_status",
          message: "Production deployment succeeded",
          status: "success",
        },
      },
    ],
  },
  github: {
    id: "github",
    displayName: "GitHub",
    category: "Developer Tools",
    iconName: "Github",
    description:
      "Webhook payloads from GitHub repositories, releases, stargazers, issues, and PRs.",
    secretVerification: {
      type: "HMAC_SHA256",
      headerName: "X-Hub-Signature-256",
      instructions:
        "Enter your GitHub Webhook Secret. Verified against 'X-Hub-Signature-256' using HMAC-SHA256.",
    },
    variables: [
      {
        name: "Repository Name",
        path: "repository.name",
        description: "Short repo name",
        example: "nostrbridge",
      },
      {
        name: "Full Repository Name",
        path: "repository.full_name",
        description: "Owner/Repo format",
        example: "delirehberi/nostrbridge",
      },
      {
        name: "Repository URL",
        path: "repository.html_url",
        description: "Web link to repository",
        example: "https://github.com/delirehberi/nostrbridge",
      },
      {
        name: "Action",
        path: "action",
        description: "Webhook event action",
        example: "published",
      },
      {
        name: "Sender Username",
        path: "sender.login",
        description: "GitHub username who triggered event",
        example: "delirehberi",
      },
      {
        name: "Star Count",
        path: "repository.stargazers_count",
        description: "Current stargazer count",
        example: "142",
      },
      {
        name: "Release Tag",
        path: "release.tag_name",
        description: "Version release tag",
        example: "v1.2.0",
      },
      {
        name: "Release Name",
        path: "release.name",
        description: "Title of the release",
        example: "v1.2.0 Lightning Fast Sync",
      },
      {
        name: "Release URL",
        path: "release.html_url",
        description: "Direct link to release",
        example:
          "https://github.com/delirehberi/nostrbridge/releases/tag/v1.2.0",
      },
      {
        name: "Issue Title",
        path: "issue.title",
        description: "Title of created or updated issue",
        example: "Add NIP-98 support",
      },
      {
        name: "Pull Request Title",
        path: "pull_request.title",
        description: "Title of PR",
        example: "feat: add payment verifier",
      },
    ],
    presets: [
      {
        id: "github_star",
        name: "Starred Repository",
        description:
          "Share an achievement whenever someone stars your GitHub repository.",
        template:
          "⭐ @{{sender.login}} starred {{repository.full_name}}! Total stars: {{repository.stargazers_count}} ⭐\n\n{{repository.html_url}}",
        conditionFilter: 'action == "created"',
        samplePayload: {
          action: "created",
          sender: { login: "satoshi" },
          repository: {
            name: "nostrbridge",
            full_name: "delirehberi/nostrbridge",
            html_url: "https://github.com/delirehberi/nostrbridge",
            stargazers_count: 210,
          },
        },
      },
      {
        id: "github_release",
        name: "Published Release",
        description: "Announce new software releases to Nostr.",
        template:
          "🚀 Published new release {{repository.name}} {{release.tag_name}}!\n\nRelease notes: {{release.html_url}}",
        conditionFilter: 'action == "published"',
        samplePayload: {
          action: "published",
          sender: { login: "delirehberi" },
          repository: {
            name: "nostrbridge",
            full_name: "delirehberi/nostrbridge",
          },
          release: {
            tag_name: "v1.2.0",
            html_url:
              "https://github.com/delirehberi/nostrbridge/releases/tag/v1.2.0",
          },
        },
      },
    ],
  },
  gitlab: {
    id: "gitlab",
    displayName: "GitLab",
    category: "Developer Tools",
    iconName: "Gitlab",
    description:
      "Webhook payloads from GitLab projects, merge requests, issues, and pipelines.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Gitlab-Token",
      instructions:
        "Enter Secret Token configured in GitLab Webhook settings (sent in 'X-Gitlab-Token' header).",
    },
    variables: [
      {
        name: "Project Name",
        path: "project.name",
        description: "GitLab project title",
        example: "NostrBridge Core",
      },
      {
        name: "Project URL",
        path: "project.web_url",
        description: "Link to GitLab project",
        example: "https://gitlab.com/org/project",
      },
      {
        name: "User Username",
        path: "user.username",
        description: "Username of actor",
        example: "alice",
      },
      {
        name: "User Name",
        path: "user.name",
        description: "Display name of actor",
        example: "Alice Smith",
      },
      {
        name: "Object Kind",
        path: "object_kind",
        description: "Event kind (push, merge_request, issue)",
        example: "merge_request",
      },
      {
        name: "Title",
        path: "object_attributes.title",
        description: "MR or Issue title",
        example: "Refactor relay broadcaster",
      },
      {
        name: "URL",
        path: "object_attributes.url",
        description: "Link to MR or issue",
        example: "https://gitlab.com/org/project/-/merge_requests/12",
      },
      {
        name: "Branch",
        path: "object_attributes.target_branch",
        description: "Target branch name",
        example: "main",
      },
    ],
    presets: [
      {
        id: "gitlab_mr",
        name: "Merge Request Merged",
        description: "Announce merged code changes on GitLab.",
        template:
          "🔀 Merged MR on {{project.name}}: '{{object_attributes.title}}' by {{user.name}}!\n\n{{object_attributes.url}}",
        conditionFilter: 'object_attributes.state == "merged"',
        samplePayload: {
          object_kind: "merge_request",
          project: {
            name: "NostrBridge Core",
            web_url: "https://gitlab.com/org/project",
          },
          user: { name: "Alice Smith", username: "alice" },
          object_attributes: {
            title: "Refactor relay broadcaster",
            state: "merged",
            url: "https://gitlab.com/org/project/-/merge_requests/12",
          },
        },
      },
    ],
  },
  bitbucket: {
    id: "bitbucket",
    displayName: "Bitbucket",
    category: "Developer Tools",
    iconName: "GitCommit",
    description:
      "Webhook payloads from Bitbucket repository pushes, pull requests, and issues.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Hook-Secret",
      instructions:
        "Match secret token passed in 'X-Hook-Secret' header or query parameter.",
    },
    variables: [
      {
        name: "Repository Name",
        path: "repository.name",
        description: "Repository title",
        example: "nostr-relay",
      },
      {
        name: "Actor Name",
        path: "actor.display_name",
        description: "User display name",
        example: "Bob Johnson",
      },
      {
        name: "Actor Nickname",
        path: "actor.nickname",
        description: "Bitbucket username",
        example: "bobjohnson",
      },
      {
        name: "PR Title",
        path: "pullrequest.title",
        description: "Pull request title",
        example: "Optimize DB query",
      },
      {
        name: "PR Link",
        path: "pullrequest.links.html.href",
        description: "Pull request web link",
        example: "https://bitbucket.org/org/repo/pull-requests/4",
      },
    ],
    presets: [
      {
        id: "bitbucket_pr",
        name: "Pull Request Created",
        description: "Share PR updates from Bitbucket repositories.",
        template:
          "🔀 Bitbucket PR Opened: {{pullrequest.title}} by {{actor.display_name}} in {{repository.name}}\n\n{{pullrequest.links.html.href}}",
        conditionFilter: 'pullrequest.state == "OPEN"',
        samplePayload: {
          actor: { display_name: "Bob Johnson", nickname: "bobjohnson" },
          repository: { name: "nostr-relay" },
          pullrequest: {
            title: "Optimize DB query",
            state: "OPEN",
            links: {
              html: { href: "https://bitbucket.org/org/repo/pull-requests/4" },
            },
          },
        },
      },
    ],
  },
  plex: {
    id: "plex",
    displayName: "Plex Media Server",
    category: "Media & Entertainment",
    iconName: "Tv",
    description:
      "Webhook notifications from Plex when media is played, watched, or rated.",
    secretVerification: {
      type: "QUERY_TOKEN",
      queryParam: "secret",
      instructions:
        "Add secret to your Plex Webhook URL: https://api.nostrbridge.io/v1/wh/{rule_id}?secret=YOUR_SECRET",
    },
    variables: [
      {
        name: "Event Type",
        path: "event",
        description: "Plex event (media.scrobble, media.play, media.rate)",
        example: "media.scrobble",
      },
      {
        name: "User Account",
        path: "Account.title",
        description: "Plex account username",
        example: "delirehberi",
      },
      {
        name: "Server Name",
        path: "Server.title",
        description: "Name of Plex Server",
        example: "Home Media Hub",
      },
      {
        name: "Media Type",
        path: "Metadata.type",
        description: "Type (movie, episode, track)",
        example: "movie",
      },
      {
        name: "Movie/Episode Title",
        path: "Metadata.title",
        description: "Title of watched media",
        example: "Interstellar",
      },
      {
        name: "Show Name",
        path: "Metadata.grandparentTitle",
        description: "TV show title if episode",
        example: "Breaking Bad",
      },
      {
        name: "Year",
        path: "Metadata.year",
        description: "Release year",
        example: "2014",
      },
      {
        name: "Summary",
        path: "Metadata.summary",
        description: "Plot synopsis",
        example: "A team of explorers travel through a wormhole in space...",
      },
      {
        name: "User Rating",
        path: "Rating.user",
        description: "Rating score given by user",
        example: "10",
      },
    ],
    presets: [
      {
        id: "plex_movie_watched",
        name: "Movie Watched (Scrobble)",
        description: "Share movies you watch on Plex to your Nostr feed.",
        template:
          "🍿 Watched '{{Metadata.title}}' ({{Metadata.year}}) on Plex! \n\nSynopsis: {{Metadata.summary}}",
        conditionFilter: 'event == "media.scrobble"',
        samplePayload: {
          event: "media.scrobble",
          Account: { title: "delirehberi" },
          Server: { title: "Home Cinema" },
          Metadata: {
            type: "movie",
            title: "Interstellar",
            year: 2014,
            summary:
              "A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.",
          },
        },
      },
    ],
  },
  trakt: {
    id: "trakt",
    displayName: "Trakt.tv",
    category: "Media & Entertainment",
    iconName: "Film",
    description:
      "Scrobble and activity webhooks from Trakt.tv for movies, shows, and episodes.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Trakt-Token",
      instructions:
        "Match secret token sent in 'X-Trakt-Token' header or URL query parameter.",
    },
    variables: [
      {
        name: "Action",
        path: "action",
        description: "Trakt action (scrobble, watch, rating)",
        example: "scrobble",
      },
      {
        name: "Movie Title",
        path: "movie.title",
        description: "Title of movie",
        example: "The Matrix",
      },
      {
        name: "Movie Year",
        path: "movie.year",
        description: "Release year",
        example: "1999",
      },
      {
        name: "Show Title",
        path: "show.title",
        description: "TV Show name",
        example: "Severance",
      },
      {
        name: "Season Number",
        path: "episode.season",
        description: "Season number",
        example: "1",
      },
      {
        name: "Episode Number",
        path: "episode.number",
        description: "Episode number",
        example: "9",
      },
      {
        name: "Episode Title",
        path: "episode.title",
        description: "Episode title",
        example: "The We We Are",
      },
      {
        name: "Username",
        path: "user.username",
        description: "Trakt username",
        example: "cinephile",
      },
    ],
    presets: [
      {
        id: "trakt_movie",
        name: "Trakt Movie Finished",
        description:
          "Post a watch activity note when finishing a movie on Trakt.",
        template:
          "🎬 Just finished watching {{movie.title}} ({{movie.year}}) tracked via Trakt.tv!",
        conditionFilter: 'action == "scrobble"',
        samplePayload: {
          action: "scrobble",
          movie: { title: "The Matrix", year: 1999 },
          user: { username: "cinephile" },
        },
      },
    ],
  },
  arr: {
    id: "arr",
    displayName: "Sonarr / Radarr / Lidarr",
    category: "Media & Entertainment",
    iconName: "DownloadCloud",
    description:
      "Media download and import notifications from Sonarr, Radarr, and Lidarr.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Webhook-Secret",
      instructions:
        "Match secret token passed in 'X-Webhook-Secret' header or '?secret=' URL query parameter.",
    },
    variables: [
      {
        name: "Event Type",
        path: "eventType",
        description: "Event kind (Download, Grab, Rename)",
        example: "Download",
      },
      {
        name: "Movie Title",
        path: "movie.title",
        description: "Radarr movie title",
        example: "Dune: Part Two",
      },
      {
        name: "Movie Year",
        path: "movie.year",
        description: "Radarr movie year",
        example: "2024",
      },
      {
        name: "Series Title",
        path: "series.title",
        description: "Sonarr series title",
        example: "Shogun",
      },
      {
        name: "Episode Title",
        path: "episodes[0].title",
        description: "Sonarr episode title",
        example: "Anjin",
      },
      {
        name: "Artist Name",
        path: "artist.name",
        description: "Lidarr artist name",
        example: "Daft Punk",
      },
      {
        name: "Album Title",
        path: "album.title",
        description: "Lidarr album title",
        example: "Random Access Memories",
      },
      {
        name: "Quality",
        path: "release.quality",
        description: "Media resolution/format",
        example: "Bluray-2160p",
      },
    ],
    presets: [
      {
        id: "radarr_import",
        name: "Radarr Movie Added to Library",
        description:
          "Announce media upgrades added to your home media library.",
        template:
          "🎥 Media Added: '{{movie.title}}' ({{movie.year}}) in {{release.quality}} quality!",
        conditionFilter: 'eventType == "Download"',
        samplePayload: {
          eventType: "Download",
          movie: { title: "Dune: Part Two", year: 2024 },
          release: { quality: "Bluray-2160p" },
        },
      },
    ],
  },
  radarr: {
    id: "radarr",
    displayName: "Radarr",
    category: "Media & Entertainment",
    iconName: "Film",
    description:
      "Movie management, watchlist, and download webhook notifications from Radarr.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Webhook-Secret",
      instructions:
        "Match secret token passed in 'X-Webhook-Secret' header or '?secret=' URL query parameter.",
    },
    variables: [
      {
        name: "Event Type",
        path: "eventType",
        description:
          "Radarr event type (MovieAdded, Grab, Download, Rename, MovieDelete)",
        example: "MovieAdded",
      },
      {
        name: "Movie Title",
        path: "movie.title",
        description: "Title of the movie",
        example: "Spider-Man: Brand New Day",
      },
      {
        name: "Movie Year",
        path: "movie.year",
        description: "Release year of the movie",
        example: "2026",
      },
      {
        name: "Release Date",
        path: "movie.releaseDate",
        description: "Movie release date",
        example: "2026-10-26",
      },
      {
        name: "Overview",
        path: "movie.overview",
        description: "Movie plot synopsis / overview",
        example: "Fighting crime full-time as Spider-Man...",
      },
      {
        name: "Add Method",
        path: "addMethod",
        description: "Method used to add movie",
        example: "manual",
      },
      {
        name: "Instance Name",
        path: "instanceName",
        description: "Name of Radarr instance",
        example: "Radarr",
      },
      {
        name: "TMDB ID",
        path: "movie.tmdbId",
        description: "The Movie Database ID",
        example: "969681",
      },
      {
        name: "IMDb ID",
        path: "movie.imdbId",
        description: "Internet Movie Database ID",
        example: "tt22084616",
      },
      {
        name: "Folder Path",
        path: "movie.folderPath",
        description: "Folder path on disk",
        example: "/data/media/movies/Spider-Man - Brand New Day (2026)",
      },
      {
        name: "Poster Image URL",
        path: "movie.images[0].remoteUrl",
        description: "Remote poster image URL",
        example:
          "https://image.tmdb.org/t/p/original/iPOn6DinuVyLY17YM9mKuPofV08.jpg",
      },
    ],
    presets: [
      {
        id: "radarr_movie_added",
        name: "Movie Added to Watchlist",
        description:
          "Post a note when a new movie is added to your Radarr watchlist.",
        template:
          "🎬 Added to Movie Watchlist: '{{movie.title}}' ({{movie.year}})\n\nSynopsis: {{movie.overview}}\n\n#Radarr #Movies #Nostr",
        conditionFilter: 'eventType == "MovieAdded"',
        samplePayload: {
          movie: {
            id: 19,
            title: "Spider-Man: Brand New Day",
            year: 2026,
            releaseDate: "2026-10-26",
            folderPath: "/data/media/movies/Spider-Man - Brand New Day (2026)",
            tmdbId: 969681,
            imdbId: "tt22084616",
            overview:
              "Fighting crime full-time as Spider-Man in a world that doesn't remember him—and the pressure of seeing his old friends move on without him—sparks a change in Peter Parker he may not have the power to control. But that transformation might also be the only thing that can stop a shocking new threat to the city and those he loves - a powerful villain no one can even see.",
            genres: ["Science Fiction", "Action", "Adventure"],
            images: [
              {
                coverType: "poster",
                url: "/MediaCover/19/poster.jpg",
                remoteUrl:
                  "https://image.tmdb.org/t/p/original/iPOn6DinuVyLY17YM9mKuPofV08.jpg",
              },
              {
                coverType: "fanart",
                url: "/MediaCover/19/fanart.jpg",
                remoteUrl:
                  "https://image.tmdb.org/t/p/original/vjMvFSmGUxEtqVdaZgvFee9XkZl.jpg",
              },
            ],
            tags: [],
            originalLanguage: {
              id: 1,
              name: "English",
            },
          },
          addMethod: "manual",
          eventType: "MovieAdded",
          instanceName: "Radarr",
          applicationUrl: "",
        },
      },
      {
        id: "radarr_download",
        name: "Movie Downloaded & Imported",
        description:
          "Announce when a movie finishes importing to your library.",
        template:
          "🍿 Movie Downloaded: '{{movie.title}}' ({{movie.year}}) is ready in your library!",
        conditionFilter: 'eventType == "Download"',
        samplePayload: {
          eventType: "Download",
          movie: { title: "Spider-Man: Brand New Day", year: 2026 },
          instanceName: "Radarr",
        },
      },
    ],
  },
  sonarr: {
    id: "sonarr",
    displayName: "Sonarr",
    category: "Media & Entertainment",
    iconName: "Tv",
    description:
      "TV series tracking and episode download webhook notifications from Sonarr.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Webhook-Secret",
      instructions:
        "Match secret token passed in 'X-Webhook-Secret' header or '?secret=' URL query parameter.",
    },
    variables: [
      {
        name: "Event Type",
        path: "eventType",
        description:
          "Sonarr event type (Grab, Download, Rename, SeriesAdd, EpisodeFileDelete)",
        example: "Download",
      },
      {
        name: "Series Title",
        path: "series.title",
        description: "Title of the TV series",
        example: "Shogun",
      },
      {
        name: "Episode Title",
        path: "episodes[0].title",
        description: "Title of the episode",
        example: "Anjin",
      },
      {
        name: "Season Number",
        path: "episodes[0].seasonNumber",
        description: "Season number",
        example: "1",
      },
      {
        name: "Episode Number",
        path: "episodes[0].episodeNumber",
        description: "Episode number",
        example: "1",
      },
      {
        name: "Quality",
        path: "release.quality",
        description: "Episode video quality",
        example: "Bluray-1080p",
      },
      {
        name: "Instance Name",
        path: "instanceName",
        description: "Name of Sonarr instance",
        example: "Sonarr",
      },
    ],
    presets: [
      {
        id: "sonarr_episode_download",
        name: "TV Episode Downloaded",
        description: "Announce newly downloaded TV show episodes to your feed.",
        template:
          "📺 TV Episode Downloaded: '{{series.title}}' S{{episodes[0].seasonNumber}}E{{episodes[0].episodeNumber}} - {{episodes[0].title}} ({{release.quality}})!",
        conditionFilter: 'eventType == "Download"',
        samplePayload: {
          eventType: "Download",
          series: { title: "Shogun" },
          episodes: [
            {
              seasonNumber: 1,
              episodeNumber: 1,
              title: "Anjin",
            },
          ],
          release: { quality: "Bluray-1080p" },
          instanceName: "Sonarr",
        },
      },
      {
        id: "sonarr_series_add",
        name: "Series Added to Sonarr",
        description: "Share when a new TV series is added to your watch queue.",
        template:
          "📺 New Series Tracked: '{{series.title}}' added to {{instanceName}}!",
        conditionFilter: 'eventType == "SeriesAdd"',
        samplePayload: {
          eventType: "SeriesAdd",
          series: { title: "Shogun" },
          instanceName: "Sonarr",
        },
      },
    ],
  },
  spotify: {
    id: "spotify",
    displayName: "Spotify",
    category: "Media & Entertainment",
    iconName: "Music",
    description:
      "Track saved and playback webhooks from Spotify / Scrobbling services.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Spotify-Token",
      instructions:
        "Match secret token sent in 'X-Spotify-Token' header or query string.",
    },
    variables: [
      {
        name: "Track Name",
        path: "track.name",
        description: "Song title",
        example: "Starman",
      },
      {
        name: "Artist Name",
        path: "track.artists[0].name",
        description: "Primary artist name",
        example: "David Bowie",
      },
      {
        name: "Album Name",
        path: "track.album.name",
        description: "Album name",
        example: "The Rise and Fall of Ziggy Stardust",
      },
      {
        name: "Spotify URL",
        path: "track.external_urls.spotify",
        description: "Direct Spotify song link",
        example: "https://open.spotify.com/track/0ie8W8JL95txwjwThR95rW",
      },
      {
        name: "Playlist Name",
        path: "playlist.name",
        description: "Target playlist title",
        example: "Cyberpunk Synthwave",
      },
    ],
    presets: [
      {
        id: "spotify_track",
        name: "Song Saved / Now Playing",
        description: "Share your favorite music tracks directly to Nostr.",
        template:
          "🎵 Listening to '{{track.name}}' by {{track.artists[0].name}} on Spotify! 🎧\n\n{{track.external_urls.spotify}}",
        samplePayload: {
          track: {
            name: "Starman",
            artists: [{ name: "David Bowie" }],
            album: { name: "Ziggy Stardust" },
            external_urls: {
              spotify: "https://open.spotify.com/track/0ie8W8JL95txwjwThR95rW",
            },
          },
        },
      },
    ],
  },
  twitch: {
    id: "twitch",
    displayName: "Twitch EventSub",
    category: "Streaming & Community",
    iconName: "Video",
    description:
      "Twitch EventSub webhooks for live streams, new followers, and channel points.",
    secretVerification: {
      type: "TWITCH_EVENTSUB",
      headerName: "Twitch-Eventsub-Message-Signature",
      instructions:
        "Enter your Twitch EventSub Secret. Verified against signature headers.",
    },
    variables: [
      {
        name: "Broadcaster Name",
        path: "event.broadcaster_user_name",
        description: "Streamer display name",
        example: "satoshi_streamer",
      },
      {
        name: "Stream Title",
        path: "event.title",
        description: "Title of live stream",
        example: "Building Nostr Webhooks Live!",
      },
      {
        name: "Category Name",
        path: "event.category_name",
        description: "Game or stream topic",
        example: "Software & Technology",
      },
      {
        name: "Follower Name",
        path: "event.user_name",
        description: "User who followed or subscribed",
        example: "viewer123",
      },
      {
        name: "Reward Title",
        path: "event.reward.title",
        description: "Channel points reward name",
        example: "Highlight Message",
      },
    ],
    presets: [
      {
        id: "twitch_going_live",
        name: "Twitch Stream Going Live",
        description:
          "Automatically post a announcement note whenever you start streaming on Twitch.",
        template:
          "🔴 GOING LIVE ON TWITCH!\n\nStream: {{event.title}}\nCategory: {{event.category_name}}\n\nWatch here: https://twitch.tv/{{event.broadcaster_user_name}}",
        samplePayload: {
          subscription: { type: "stream.online" },
          event: {
            broadcaster_user_name: "satoshi_streamer",
            title: "Building Nostr Webhooks Live!",
            category_name: "Software & Technology",
          },
        },
      },
    ],
  },
  discord: {
    id: "discord",
    displayName: "Discord",
    category: "Communication",
    iconName: "MessageSquare",
    description:
      "Webhooks from Discord bot events, messages, and integrations.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Discord-Token",
      instructions:
        "Match secret token sent in custom header or URL parameter.",
    },
    variables: [
      {
        name: "Username",
        path: "username",
        description: "Discord user or bot name",
        example: "AnnouncerBot",
      },
      {
        name: "Message Content",
        path: "content",
        description: "Text content of message",
        example: "Welcome to the server!",
      },
      {
        name: "Guild / Server",
        path: "guild.name",
        description: "Discord server name",
        example: "Nostr Developers",
      },
      {
        name: "Channel Name",
        path: "channel.name",
        description: "Channel title",
        example: "general",
      },
      {
        name: "Embed Title",
        path: "embeds[0].title",
        description: "Title of rich embed card",
        example: "Community Milestone",
      },
    ],
    presets: [
      {
        id: "discord_post",
        name: "Discord Community Activity",
        description: "Cross-post key community updates from Discord to Nostr.",
        template:
          "💬 Update from Discord #{{channel.name}} by {{username}}:\n\n{{content}}",
        samplePayload: {
          username: "SatoshiBot",
          content: "We just crossed 10,000 active users!",
          channel: { name: "announcements" },
        },
      },
    ],
  },
  telegram: {
    id: "telegram",
    displayName: "Telegram Bot API",
    category: "Communication",
    iconName: "Send",
    description:
      "Telegram Bot API webhooks for incoming channel posts and messages.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Telegram-Bot-Api-Secret-Token",
      instructions:
        "Enter the secret_token specified when setting your Telegram webhook URL.",
    },
    variables: [
      {
        name: "Sender First Name",
        path: "message.from.first_name",
        description: "First name of sender",
        example: "Alice",
      },
      {
        name: "Sender Username",
        path: "message.from.username",
        description: "Telegram @username",
        example: "alice_nostr",
      },
      {
        name: "Chat Title",
        path: "message.chat.title",
        description: "Title of group or channel",
        example: "Nostr News",
      },
      {
        name: "Message Text",
        path: "message.text",
        description: "Text body of message",
        example: "New relay online!",
      },
      {
        name: "Channel Post Text",
        path: "channel_post.text",
        description: "Text body of channel post",
        example: "Daily digest summary",
      },
    ],
    presets: [
      {
        id: "telegram_channel",
        name: "Telegram Channel Broadcast",
        description: "Mirror Telegram channel broadcasts to Nostr.",
        template:
          "📢 Telegram Post from {{channel_post.chat.title}}:\n\n{{channel_post.text}}",
        samplePayload: {
          channel_post: {
            chat: { title: "Nostr Highlights" },
            text: "Bitcoin block height reached 850,000!",
          },
        },
      },
    ],
  },
  stripe: {
    id: "stripe",
    displayName: "Stripe",
    category: "E-Commerce & Payments",
    iconName: "CreditCard",
    description:
      "Stripe payment, checkout session, and subscription lifecycle events.",
    secretVerification: {
      type: "STRIPE_SIGNATURE",
      headerName: "Stripe-Signature",
      instructions:
        "Enter your Stripe Webhook Signing Secret (whsec_...). Verified against Stripe-Signature header.",
    },
    variables: [
      {
        name: "Event Type",
        path: "type",
        description: "Stripe event name",
        example: "payment_intent.succeeded",
      },
      {
        name: "Amount",
        path: "data.object.amount",
        description: "Payment amount in cents",
        example: "2500",
      },
      {
        name: "Currency",
        path: "data.object.currency",
        description: "3-letter currency code",
        example: "usd",
      },
      {
        name: "Customer Email",
        path: "data.object.customer_details.email",
        description: "Payer email address",
        example: "customer@example.com",
      },
      {
        name: "Payment ID",
        path: "data.object.id",
        description: "Stripe object ID",
        example: "pi_3MtwBwLkdIwHu7ix08aD",
      },
    ],
    presets: [
      {
        id: "stripe_payment",
        name: "Payment Milestone Achieved",
        description: "Celebrate sales milestones on Nostr.",
        template:
          "💰 Sales Milestone! Received payment of ${{data.object.amount}} {{data.object.currency}} via Stripe! 🚀",
        conditionFilter: 'type == "payment_intent.succeeded"',
        samplePayload: {
          type: "payment_intent.succeeded",
          data: {
            object: {
              id: "pi_12345",
              amount: 50,
              currency: "USD",
            },
          },
        },
      },
    ],
  },
  shopify: {
    id: "shopify",
    displayName: "Shopify",
    category: "E-Commerce & Payments",
    iconName: "ShoppingBag",
    description:
      "Shopify webhooks for orders created, products published, and inventory updates.",
    secretVerification: {
      type: "HMAC_SHA256_BASE64",
      headerName: "X-Shopify-Hmac-Sha256",
      instructions:
        "Enter your Shopify Webhook Shared Secret. Verified against 'X-Shopify-Hmac-Sha256' base64 header.",
    },
    variables: [
      {
        name: "Order Name / ID",
        path: "name",
        description: "Formatted order reference",
        example: "#1004",
      },
      {
        name: "Total Price",
        path: "total_price",
        description: "Order grand total amount",
        example: "89.99",
      },
      {
        name: "Currency",
        path: "currency",
        description: "Currency code",
        example: "USD",
      },
      {
        name: "Customer First Name",
        path: "customer.first_name",
        description: "Payer first name",
        example: "Jane",
      },
      {
        name: "Item Title",
        path: "line_items[0].title",
        description: "Primary ordered item",
        example: "Nostr Hardware Wallet",
      },
    ],
    presets: [
      {
        id: "shopify_order",
        name: "New Store Order Placed",
        description:
          "Post achievement notes when store customers place orders.",
        template:
          "🛍️ New Shopify Order {{name}} placed for {{total_price}} {{currency}}! Item: {{line_items[0].title}}",
        samplePayload: {
          name: "#1042",
          total_price: "120.00",
          currency: "USD",
          line_items: [{ title: "Nostr Hardware Key" }],
        },
      },
    ],
  },
  homeassistant: {
    id: "homeassistant",
    displayName: "Home Assistant",
    category: "Smart Home & Ops",
    iconName: "Home",
    description:
      "Smart home automation triggers, entity state changes, and sensor notifications.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-HA-Secret",
      instructions:
        "Match secret token sent in 'X-HA-Secret' header or query string.",
    },
    variables: [
      {
        name: "Entity ID",
        path: "entity_id",
        description: "Target entity ID",
        example: "sensor.solar_power_output",
      },
      {
        name: "Friendly Name",
        path: "attributes.friendly_name",
        description: "Human friendly title",
        example: "Rooftop Solar Output",
      },
      {
        name: "State",
        path: "state",
        description: "Current state value",
        example: "5200",
      },
      {
        name: "Unit of Measurement",
        path: "attributes.unit_of_measurement",
        description: "Unit (W, kWh, °C)",
        example: "W",
      },
      {
        name: "Old State",
        path: "old_state.state",
        description: "Previous state value",
        example: "4100",
      },
    ],
    presets: [
      {
        id: "ha_solar_milestone",
        name: "Home Sensor Event",
        description:
          "Publish smart home achievements like solar output records.",
        template:
          "⚡ Home Assistant Alert: {{attributes.friendly_name}} reached {{state}} {{attributes.unit_of_measurement}}! ☀️",
        samplePayload: {
          entity_id: "sensor.solar_power_output",
          state: "6500",
          attributes: {
            friendly_name: "Rooftop Solar Array",
            unit_of_measurement: "W",
          },
        },
      },
    ],
  },
  ci: {
    id: "ci",
    displayName: "CircleCI / Travis / GitHub Actions",
    category: "Smart Home & Ops",
    iconName: "Cpu",
    description:
      "CI/CD pipeline workflow completions, build status, and automated deployments.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-CI-Secret",
      instructions:
        "Match secret token sent in authorization header or URL query parameter.",
    },
    variables: [
      {
        name: "Workflow Name",
        path: "workflow",
        description: "CI workflow name",
        example: "Build and Test",
      },
      {
        name: "Job Name",
        path: "job",
        description: "Specific job title",
        example: "Deploy to Production",
      },
      {
        name: "Status",
        path: "status",
        description: "Outcome status",
        example: "success",
      },
      {
        name: "Repository",
        path: "repository.full_name",
        description: "Owner/Repo name",
        example: "delirehberi/nostrbridge",
      },
      {
        name: "Ref / Branch",
        path: "ref",
        description: "Git branch or tag ref",
        example: "refs/heads/main",
      },
    ],
    presets: [
      {
        id: "ci_build_success",
        name: "CI/CD Pipeline Succeeded",
        description: "Share build and deployment milestones to Nostr.",
        template:
          "✅ CI/CD Workflow '{{workflow}}' passed for {{repository.full_name}} (branch: {{ref}})! 🚀",
        conditionFilter: 'status == "success"',
        samplePayload: {
          workflow: "Production Release Pipeline",
          status: "success",
          repository: { full_name: "delirehberi/nostrbridge" },
          ref: "main",
        },
      },
    ],
  },
  monitoring: {
    id: "monitoring",
    displayName: "PagerDuty / Opsgenie",
    category: "Smart Home & Ops",
    iconName: "ShieldAlert",
    description:
      "Incident management webhooks for service alerts and resolution updates.",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-PagerDuty-Signature",
      instructions:
        "Match secret token or signature header sent in webhook configuration.",
    },
    variables: [
      {
        name: "Event Type",
        path: "event.event_type",
        description: "Incident state (triggered, resolved)",
        example: "incident.resolved",
      },
      {
        name: "Incident Title",
        path: "event.data.title",
        description: "Summary of incident",
        example: "High CPU on Relay 01",
      },
      {
        name: "Service Name",
        path: "event.data.service.summary",
        description: "Affected service name",
        example: "US-East Nostr Relay",
      },
      {
        name: "Assignee Name",
        path: "event.data.assignees[0].summary",
        description: "On-call engineer",
        example: "Alice Ops",
      },
    ],
    presets: [
      {
        id: "pd_incident_resolved",
        name: "Incident Resolved Notification",
        description:
          "Share service health resolutions with your audience or team.",
        template:
          "🎉 Incident Resolved: {{event.data.title}} on service {{event.data.service.summary}}! Resolved by {{event.data.assignees[0].summary}}.",
        conditionFilter: 'event.event_type == "incident.resolved"',
        samplePayload: {
          event: {
            event_type: "incident.resolved",
            data: {
              title: "High CPU on Relay 01",
              service: { summary: "US-East Nostr Relay" },
              assignees: [{ summary: "Alice Ops" }],
            },
          },
        },
      },
    ],
  },
  resend: {
    id: "resend",
    displayName: "Resend",
    category: "Communication",
    iconName: "Mail",
    description:
      "Transactional email webhooks (email.sent, email.delivered, email.bounced, etc.).",
    secretVerification: {
      type: "HEADER_TOKEN",
      headerName: "X-Webhook-Secret",
      queryParam: "secret",
      instructions:
        "Enter your Resend webhook secret. Can be verified via Svix signature or secret token in URL (?secret=whsec_...).",
    },
    variables: [
      {
        name: "Event Type",
        path: "type",
        description: "Event type (e.g. email.delivered, email.bounced)",
        example: "email.delivered",
      },
      {
        name: "Sender Address",
        path: "data.from",
        description: "Email sender address",
        example: "notifications@example.com",
      },
      {
        name: "Recipient Address",
        path: "data.to[0]",
        description: "Primary recipient email",
        example: "user@example.com",
      },
      {
        name: "Email Subject",
        path: "data.subject",
        description: "Email subject line",
        example: "Welcome to our platform!",
      },
      {
        name: "Email ID",
        path: "data.email_id",
        description: "Unique Resend email ID",
        example: "49a3999c-0ce1-4e6e-ab4f-80860882e3f5",
      },
    ],
    presets: [
      {
        id: "resend_email_delivered",
        name: "Email Delivered Notification",
        description: "Announce when an email delivery succeeds.",
        template:
          '📧 Email Delivered: "{{data.subject}}" to {{data.to[0]}} (ID: {{data.email_id}})',
        conditionFilter: 'type == "email.delivered"',
        samplePayload: {
          type: "email.delivered",
          created_at: "2026-08-04T00:00:00.000Z",
          data: {
            created_at: "2026-08-04T00:00:00.000Z",
            email_id: "49a3999c-0ce1-4e6e-ab4f-80860882e3f5",
            from: "notifications@example.com",
            to: ["user@example.com"],
            subject: "Welcome to our platform!",
          },
        },
      },
      {
        id: "resend_email_bounced",
        name: "Email Bounced Alert",
        description: "Alert when an email delivery bounces.",
        template:
          '⚠️ Email Bounced: "{{data.subject}}" to {{data.to[0]}} (ID: {{data.email_id}})',
        conditionFilter: 'type == "email.bounced"',
        samplePayload: {
          type: "email.bounced",
          created_at: "2026-08-04T00:00:00.000Z",
          data: {
            created_at: "2026-08-04T00:00:00.000Z",
            email_id: "49a3999c-0ce1-4e6e-ab4f-80860882e3f5",
            from: "notifications@example.com",
            to: ["user@example.com"],
            subject: "Welcome to our platform!",
          },
        },
      },
    ],
  },
};

export function getProviderById(id: string): WebhookProvider {
  return WEBHOOK_PROVIDERS[id] || WEBHOOK_PROVIDERS.custom;
}

export function getAllProviders(): WebhookProvider[] {
  return Object.values(WEBHOOK_PROVIDERS);
}
