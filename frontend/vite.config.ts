import { fileURLToPath, URL } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Fonts the first screen draws with. Without a preload the browser only finds them after the CSS
// has downloaded and been applied, and the text reflows when they arrive.
const PRELOAD_FONTS = [/^geist-latin-wght-normal-.*\.woff2$/, /^instrument-serif-latin-400-normal-.*\.woff2$/];

function preloadFonts(): Plugin {
  return {
    name: "preload-fonts",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_, context) {
        const files = Object.keys(context.bundle ?? {}).filter((file) =>
          PRELOAD_FONTS.some((pattern) => pattern.test(file.split("/").pop() ?? "")),
        );
        return files.map((file) => ({
          tag: "link",
          attrs: { rel: "preload", href: `/${file}`, as: "font", type: "font/woff2", crossorigin: "" },
          injectTo: "head",
        }));
      },
    },
  };
}

// The overview is where nearly every visit starts. Without hints, the browser fetches the main bundle,
// runs it, and only then asks for the overview code, Recharts and the API data, one after another.
// When the URL is the overview, this starts all of them in parallel straight from the HTML.
const LANDING_PAGE = "src/pages/overview/overview-page.tsx";
const LANDING_DATA = ["/dashboard/overview", "/risk/radar", "/health"];

function preloadLandingPage(): Plugin {
  let apiRoot = "/api/v1";
  return {
    name: "preload-landing-page",
    apply: "build",
    configResolved(config) {
      apiRoot = `${config.env.VITE_API_BASE_URL ?? ""}/api/v1`;
    },
    transformIndexHtml: {
      order: "post",
      handler(_, context) {
        const bundle = context.bundle ?? {};
        const chunks = Object.values(bundle).flatMap((item) => (item.type === "chunk" ? [item] : []));
        const page = chunks.find((chunk) => chunk.facadeModuleId?.replaceAll("\\", "/").endsWith(LANDING_PAGE));
        if (!page) return [];
        const entry = chunks.find((chunk) => chunk.isEntry);
        const alreadyLoaded = new Set([entry?.fileName, ...(entry?.imports ?? [])]);

        const modules = new Set<string>();
        const visit = (fileName: string) => {
          if (modules.has(fileName) || alreadyLoaded.has(fileName)) return;
          modules.add(fileName);
          const chunk = bundle[fileName];
          if (chunk?.type === "chunk") chunk.imports.forEach(visit);
        };
        visit(page.fileName);

        const links = [
          ...[...modules].map((file) => `["modulepreload","/${file}"]`),
          ...LANDING_DATA.map((path) => `["preload","${apiRoot}${path}","fetch"]`),
        ];
        const script = `(function(){var p=location.pathname;if((p!=="/"&&p!=="/dashboard")||location.search)return;[${links.join(",")}].forEach(function(l){var e=document.createElement("link");e.rel=l[0];e.href=l[1];if(l[2]){e.as=l[2];e.crossOrigin="anonymous";}document.head.appendChild(e);});})();`;
        return [{ tag: "script", children: script, injectTo: "head-prepend" }];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadFonts(), preloadLandingPage()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    // The cartesian Plotly build is one prebuilt ~1.4 MB file; it is split out and only loaded on the clustering page.
    chunkSizeWarningLimit: 1500,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_PROXY_TARGET ?? "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
