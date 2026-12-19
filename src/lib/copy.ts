/** Brand strings. The design is dead serious; the copy is not. */

export const BRAND = {
  name: "WRAPPED²",
  plain: "WRAPPED2",
  tagline: "The Meta-Wrapped",
  domain: "wrapped2.quest",
  url: "https://wrapped2.quest",
  byline: "brought to you by Beneficial.Technology",
  bylineName: "Beneficial.Technology",
  bylineUrl: "https://beneficial.technology",
  proofableUrl: "https://proofable.me",
} as const;

export const COPY = {
  title: "WRAPPED² · The Meta-Wrapped",
  description:
    "Every app now turns your data into a viral slideshow. WRAPPED² logs into all of them and makes the ultimate Meta-Wrapped, because one surveillance slideshow just wasn't enough.",
  premise:
    "Isn't it great that Spotify figured out how to turn the data they collect on you into a viral marketing tool? Now every other platform you use is doing the exact same thing. We built WRAPPED² so you can log into all of them and create the ultimate Meta-Wrapped report. Because one surveillance slideshow just wasn't enough.",
  scrollCue: "Scroll to clear the marketing",
  kicker: "Every app wants to show you your own data. So we combined them.",
  primaryCta: "Create Your Meta-Wrapped",
  demoCta: "Try Demo Mode",
  proofable: "Verified by Proofable.me — so everyone knows this voluntary marketing asset is authentically you.",
  footer: "WRAPPED² · The Meta-Wrapped · brought to you by Beneficial.Technology",
  defaultCaption:
    "I let every app turn my data into free marketing, so I combined them all into one Meta-Wrapped. Create yours at wrapped2.quest — brought to you by Beneficial.Technology",
} as const;

export function shareUrl(slug: string, base: string = BRAND.url) {
  return `${base.replace(/\/+$/, "")}/u/${slug}/2026`;
}
