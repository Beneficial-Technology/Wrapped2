import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://wrapped2.quest";
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/connect", "/wrap", "/auth/"] }], sitemap: `${base}/sitemap.xml` };
}
