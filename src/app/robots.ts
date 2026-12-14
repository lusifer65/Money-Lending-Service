import type { MetadataRoute } from "next";

// Private site: ask every crawler (search engines and AI bots) to stay out entirely.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", disallow: "/" }] };
}
