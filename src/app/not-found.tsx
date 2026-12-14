import { StatusPage } from "@/components/StatusPage";

export default function NotFound() {
  return (
    <main className="px-6">
      <StatusPage
        code="404"
        title={{ en: "Page not found", hi: "पेज नहीं मिला" }}
        message={{ en: "The link may be wrong or the page may have moved.", hi: "लिंक गलत हो सकता है या पेज हटाया गया है।" }}
        homeHref="/"
      />
    </main>
  );
}
