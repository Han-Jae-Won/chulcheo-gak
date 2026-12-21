import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_DESC, SITE_NAME, SITE_TITLE, siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: SITE_TITLE,
  description: SITE_DESC,
  applicationName: SITE_NAME,
  keywords: ["체험단", "블로그 체험단", "AI 검색", "AI 출처", "GenRank", "GenRank.com", "AEO", "네이버 블로그", "협찬"],
  openGraph: { title: SITE_TITLE, description: SITE_DESC, type: "website", locale: "ko_KR", siteName: SITE_NAME },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESC },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fffdf7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
