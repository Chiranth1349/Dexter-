import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Run during HTML parsing, before any themed content is painted.
const themeBootstrap = `(() => {
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const injectedAttribute = "fdprocessedid";

  function removeInjectedAttribute(node) {
    if (!(node instanceof Element)) return;
    node.removeAttribute(injectedAttribute);
    node.querySelectorAll("[" + injectedAttribute + "]").forEach(element => {
      element.removeAttribute(injectedAttribute);
    });
  }

  const injectedAttributeObserver = new MutationObserver(records => {
    records.forEach(record => {
      if (record.type === "attributes") {
        removeInjectedAttribute(record.target);
      } else {
        record.addedNodes.forEach(removeInjectedAttribute);
      }
    });
  });

  injectedAttributeObserver.observe(root, {
    attributes: true,
    attributeFilter: [injectedAttribute],
    childList: true,
    subtree: true,
  });

  window.addEventListener("load", () => {
    requestAnimationFrame(() => injectedAttributeObserver.disconnect());
  }, { once: true });

  function apply(value) {
    const preference = value === "light" || value === "dark" ? value : "system";
    root.dataset.preference = preference;
    root.dataset.theme = preference === "system" ? (media.matches ? "dark" : "light") : preference;
  }
  function restore() {
    let saved;
    try { saved = localStorage.getItem("gridline-theme"); } catch {}
    apply(saved);
  }
  restore();
  media.addEventListener("change", () => apply(root.dataset.preference));
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === "gridline-theme") restore();
  });
  window.addEventListener("gridline-theme-change", event => apply(event.detail));
})();`;

export const metadata: Metadata = {
  title: "Gridline Technologies | Infra Partner",
  description: "Gridline Technologies business and project management platform.",
  applicationName: "Gridline Technologies — Infra Partner",
  icons: { icon: [{ url: "/icon.png", type: "image/png", sizes: "64x64" }] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Keep the workspace at least as wide as the device while allowing zoom in.
  minimumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head><script id="gridline-theme-bootstrap" dangerouslySetInnerHTML={{ __html: themeBootstrap }} /></head>
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
