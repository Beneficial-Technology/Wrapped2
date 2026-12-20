import type { PlatformId } from "./types";

/**
 * How to get each platform's own export. Platforms rename menus often, so every guide links the
 * official page. Files are parsed in the browser; only the summary numbers are sent to our server.
 */
export interface ExportGuide {
  title: string;
  wait: string;
  file: string;
  steps: string[];
  link: { label: string; href: string };
  note?: string;
}

export const EXPORT_GUIDES: Partial<Record<PlatformId, ExportGuide[]>> = {
  spotify: [
    {
      title: "Spotify · Download your data",
      wait: "Usually a few days. Spotify emails you when it's ready.",
      file: "StreamingHistory_music_0.json (upload every StreamingHistory_music_*.json)",
      steps: [
        "Open your Spotify account page and go to Privacy settings.",
        "Under Download your data, tick Account data and press Request data.",
        "Confirm the request from the email Spotify sends you.",
        "When the second email arrives, download the ZIP and unzip it.",
        "Upload every StreamingHistory_music_*.json file here. You can select several at once.",
      ],
      link: { label: "spotify.com/account/privacy", href: "https://www.spotify.com/account/privacy/" },
      note: "Account data covers roughly the last 12 months. For all of 2026 plus exact timestamps, also tick Extended streaming history (takes longer, up to about 30 days) and upload its Streaming_History_Audio_*.json files.",
    },
  ],
  strava: [
    {
      title: "Strava · Bulk export",
      wait: "Usually within a few hours, by email.",
      file: "activities.csv",
      steps: [
        "On strava.com, open Settings, then My Account.",
        "Under Download or Delete Your Account, press Get Started.",
        "Under Download Request, press Request Your Archive.",
        "Download the ZIP from Strava's email and unzip it.",
        "Upload activities.csv from the top level of the folder.",
      ],
      link: { label: "strava.com/account", href: "https://www.strava.com/account" },
      note: "Only the summary columns are read: date, type, distance, moving time and elevation. GPS tracks stay on your device.",
    },
  ],
  maps: [
    {
      title: "Google Maps · Timeline on your phone (current)",
      wait: "Instant.",
      file: "Timeline.json",
      steps: [
        "Android: open Settings, then Location, then Location services, then Timeline, and choose Export Timeline data.",
        "iPhone: in Google Maps, tap your profile picture, then Your Timeline, then the ⋯ menu, then Location & privacy settings, and choose Export Timeline data.",
        "Save the file, move it to the device you're using, and upload it here.",
      ],
      link: { label: "Google Maps Timeline help", href: "https://support.google.com/maps/search?q=export+timeline+data" },
      note: "Google now stores Timeline on your device, so it is no longer in Google Takeout for most accounts.",
    },
    {
      title: "Google Takeout · Older Location History",
      wait: "Minutes to hours, by email.",
      file: "Semantic Location History/2026/2026_JANUARY.json and friends",
      steps: [
        "Go to Google Takeout and press Deselect all.",
        "Tick Location History (Timeline) and create the export.",
        "Unzip it and open Semantic Location History, then 2026.",
        "Upload every monthly JSON file at once.",
      ],
      link: { label: "takeout.google.com", href: "https://takeout.google.com/" },
    },
  ],
  letterboxd: [
    {
      title: "Letterboxd · Export your data",
      wait: "Instant.",
      file: "diary.csv (or watched.csv)",
      steps: [
        "Sign in on letterboxd.com and open Settings.",
        "Go to the Data tab and press Export your data.",
        "Unzip the download.",
        "Upload diary.csv. If you don't keep a diary, upload watched.csv.",
      ],
      link: { label: "letterboxd.com/settings/data", href: "https://letterboxd.com/settings/data/" },
      note: "Letterboxd doesn't export running times, so each film counts as about 115 minutes. You can edit the hours afterwards.",
    },
  ],
  reading: [
    {
      title: "Goodreads · Export library",
      wait: "Usually under a minute.",
      file: "goodreads_library_export.csv",
      steps: [
        "On goodreads.com, open My Books.",
        "In the left sidebar under Tools, choose Import and export.",
        "Press Export Library, wait for the link, then download the CSV.",
        "Upload it here. Only books with a 2026 Date Read are counted.",
      ],
      link: { label: "goodreads.com/review/import", href: "https://www.goodreads.com/review/import" },
    },
    {
      title: "Substack · Writers' post export",
      wait: "A few minutes, by email.",
      file: "posts.csv",
      steps: [
        "In your publication dashboard, open Settings.",
        "Find Exports and press Create new export.",
        "Download and unzip it, then upload posts.csv.",
      ],
      link: { label: "Substack help", href: "https://support.substack.com/hc/en-us/search?query=export" },
      note: "Substack only exports what you published, not what you read, so this counts your 2026 posts as articles.",
    },
  ],
};
