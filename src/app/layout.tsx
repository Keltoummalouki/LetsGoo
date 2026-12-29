import type { Metadata } from "next";
import { CatalogProvider } from "@/components/catalog-provider";
import { Header, Footer, TabBar } from "@/components/shell";
import { MotionProvider } from "@/components/motion-provider";
import { themeScript } from "@/lib/theme";
import "./globals.css";
import "./home.css";
import "./place.css";
export const metadata: Metadata = {
  title: "LetsGoo — Your next Casablanca outing",
  description:
    "Discover places, compare budgets, find experiences, and plan your next outing in Casablanca.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The script sets data-theme before React loads, hence the suppression.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <MotionProvider>
          <CatalogProvider>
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
