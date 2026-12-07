import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "fs";
// import { componentTagger } from "lovable-tagger"; // Lovable dev tool, not needed for production build
import { getPrerenderRoutes, applyRouteSeo } from "./scripts/prerender-routes";
import { buildLlmsTxt, buildLlmsFull, homeBody, buildAboutTxt, buildAiSummaryJson } from "./scripts/ai-search";
import { renderBodyHtml } from "./scripts/route-bodies";
import { organizationLd, websiteLd, courseListLd, SITE } from "./src/data/siteFacts";

/**
 * IndexNow key. Bing, Yandex, Seznam and Naver share submissions through
 * IndexNow; Bing's index feeds ChatGPT search and Microsoft Copilot. The key
 * file public/<key>.txt proves we own the site.
 */
const INDEXNOW_KEY = "c833aae62f36d58aa2b2b4f2723c700c";

/** Tells IndexNow every page changed. Production builds only; never fails the build. */
async function pingIndexNow(paths: string[]) {
  if (process.env.VERCEL_ENV !== "production") return;
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE).host,
        key: INDEXNOW_KEY,
        keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
        urlList: paths.map((p) => (p === "/" ? `${SITE}/` : `${SITE}${p}`)),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    console.log(`seo-prerender: IndexNow ping for ${paths.length} URLs returned ${res.status}`);
  } catch (err) {
    console.warn(`seo-prerender: IndexNow ping failed (ignored): ${err}`);
  }
}

/** JSON-LD <script> tags for the static HTML, tagged so the client fallback can tell they're there. */
const ldTags = (tag: string, blocks: object[]) =>
  blocks
    .map((b) => `    <script type="application/ld+json" data-prerendered="${tag}">${JSON.stringify(b).replace(/</g, "\\u003c")}</script>`)
    .join("\n");

// Emits a static HTML file per route with unique title/description/canonical/
// og:url baked in, so crawlers get self-canonicalising pages before any JS runs.
// Fixes "Alternate page with proper canonical tag" indexing issues on the SPA.
function seoPrerenderPlugin(supabaseUrl: string, supabaseKey: string): Plugin {
  return {
    name: "seo-prerender-html",
    apply: "build",
    async closeBundle() {
      const dist = path.resolve(__dirname, "dist");
      const templatePath = path.join(dist, "index.html");
      if (!fs.existsSync(templatePath)) return;
      // Organisation + website schema on every page; the homepage also lists the courses.
      const template = fs
        .readFileSync(templatePath, "utf-8")
        .replace(/<\/head>/, `${ldTags("site", [organizationLd(), websiteLd()])}\n  </head>`);
      fs.writeFileSync(templatePath, template.replace(/<\/head>/, `${ldTags("/", [courseListLd()])}\n  </head>`));

      // Fallback for routes with no prerendered page (app screens, 404s): the homepage HTML
      // without its canonical and hreflang tags, so such pages never tell Google they are the
      // homepage. Each page sets its own canonical in the browser (setPageSEO).
      const shell = template
        .replace(/\s*<!--[^>]*canonical[^>]*-->/i, "")
        .replace(/\s*<link rel="canonical"[^>]*>/g, "")
        .replace(/\s*<link rel="alternate" hreflang="[^"]*"[^>]*>/g, "")
        // Only the prerendered pages may be indexed. The shell answers every other URL (app screens,
        // certificates, proposals, mistyped and long-gone addresses), so it tells search engines not to index it.
        .replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, follow" />');
      if (!/<meta name="robots" content="noindex, follow"/.test(shell)) {
        throw new Error("seo-prerender: app-shell.html must carry noindex, but its robots meta tag was not found");
      }
      fs.writeFileSync(path.join(dist, "app-shell.html"), shell);

      const routes = await getPrerenderRoutes(supabaseUrl, supabaseKey);

      for (const route of routes) {
        const html = applyRouteSeo(template, route);
        const outDir = path.join(dist, route.path.replace(/^\//, ""));
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, "index.html"), html);
      }
      console.log(`seo-prerender: wrote ${routes.length} route pages`);

      // AI-assistant index and full-text reference, generated from the same data.
      fs.writeFileSync(path.join(dist, "llms.txt"), buildLlmsTxt(routes));
      fs.writeFileSync(path.join(dist, "llms-full.txt"), buildLlmsFull(routes));
      fs.writeFileSync(path.join(dist, "about.txt"), buildAboutTxt());
      fs.writeFileSync(path.join(dist, "ai-content-summary.json"), buildAiSummaryJson(routes));
      console.log("seo-prerender: wrote llms.txt, llms-full.txt, about.txt and ai-content-summary.json");

      // The homepage's own crawler text, generated from the same facts. Written last so
      // neither the app shell nor the other routes inherit it.
      const home = fs.readFileSync(templatePath, "utf-8");
      if (!home.includes('<div id="root"></div>')) throw new Error("seo-prerender: #root not found in index.html");
      fs.writeFileSync(
        templatePath,
        home.replace('<div id="root"></div>', `<noscript>\n${renderBodyHtml(homeBody())}\n    </noscript>\n    <div id="root"></div>`),
      );

      await pingIndexNow(["/", ...routes.filter((r) => !r.canonical).map((r) => r.path)]);
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    server: {
      host: "::",
      port: 8080,
      proxy: {
        // Lovable Assets are served from the edge in production/preview.
        // Proxy them locally so dev previews render uploaded images correctly.
        "/__l5e/assets-v1": {
          target: "https://www.safetytech.academy",
          changeOrigin: true,
        },
      },
    },
    plugins: [
      react(),
      // mode === "development" && componentTagger(), // Lovable dev tool
      seoPrerenderPlugin(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
