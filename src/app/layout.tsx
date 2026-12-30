import type { Metadata } from "next";
import localFont from "next/font/local";
import { CatalogProvider } from "@/components/catalog-provider";
import { Header, Footer, TabBar } from "@/components/shell";
import { MotionProvider } from "@/components/motion-provider";
import { firstFacets } from "@/lib/first-paint";
import { shareImage, siteUrl } from "@/lib/site";
import { themeScript } from "@/lib/theme";
import "./globals.css";
import "./home.css";
import "./place.css";
const figtree = localFont({
  src: [
    {
      path: "../../public/fonts/figtree-variable.woff2",
      weight: "300 900",
      style: "normal",
    },
    {
      path: "../../public/fonts/figtree-italic-variable.woff2",
      weight: "300 900",
      style: "italic",
    },
  ],
  variable: "--font-figtree",
});
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  openGraph: { type: "website", siteName: "LetsGoo", images: [shareImage()] },
  title: "LetsGoo — Your next Casablanca outing",
  description:
    "Discover places, compare budgets, find experiences, and plan your next outing in Casablanca.",
};
// Pages carry places in their HTML, so rebuild them at most once a minute.
export const revalidate = 60;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The script sets data-theme before React loads, hence the suppression.
    <html lang="en" className={figtree.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <MotionProvider>
          <CatalogProvider initialFacets={await firstFacets()}>
            <a className="skip-link" href="#main">
              Skip to content
            </a>
            <Header />
            {children}
            <Footer />
            <TabBar />
          </CatalogProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
