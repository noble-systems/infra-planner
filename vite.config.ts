import { createHash } from "node:crypto";
import path from "node:path";
import { defineConfig, type Plugin, type UserConfig } from "vite";
import react from "@vitejs/plugin-react";
import { build } from "esbuild";

let runtimeText = "";

// The exported page's script, bundled on its own so the editor can paste it into downloads
function viewerRuntime(): Plugin {
  const id = "virtual:viewer-runtime";
  const resolved = "\0" + id;
  return {
    name: "viewer-runtime",
    resolveId(source) {
      return source === id ? resolved : undefined;
    },
    async load(source) {
      if (source !== resolved) return;
      const r = await build({
        entryPoints: [path.resolve("src/viewer/runtime.ts")],
        bundle: true,
        write: false,
        format: "iife",
        minify: true,
        target: "es2020",
        metafile: true,
      });
      for (const f of Object.keys(r.metafile!.inputs)) this.addWatchFile(path.resolve(f));
      runtimeText = r.outputFiles[0].text;
      return `export default ${JSON.stringify(runtimeText)};`;
    },
  };
}

// Cloudflare Pages reads _headers from the build folder. The preview frame and a page opened
// in a new tab take this policy too, so it allows the page script by its hash.
function cloudflareHeaders(): Plugin {
  return {
    name: "cloudflare-headers",
    apply: "build",
    generateBundle() {
      // Written the same way src/viewer/page.ts puts it in the page
      const inline = runtimeText.replace(/<\/script/gi, "<\\/script");
      const hash = createHash("sha256").update(inline).digest("base64");
      const csp = [
        "default-src 'self'",
        `script-src 'self' 'sha256-${hash}'`,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join("; ");
      const source = [
        "/*",
        `  Content-Security-Policy: ${csp}`,
        "  X-Content-Type-Options: nosniff",
        "  X-Frame-Options: DENY",
        "  Referrer-Policy: strict-origin-when-cross-origin",
        "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
        "  Cross-Origin-Opener-Policy: same-origin",
        "/assets/*",
        "  Cache-Control: public, max-age=31536000, immutable",
        "/",
        "  Cache-Control: no-cache",
        "/index.html",
        "  Cache-Control: no-cache",
        "",
      ].join("\n");
      if (!runtimeText) this.error("The page script wasn't built, so _headers can't allow it");
      this.emitFile({ type: "asset", fileName: "_headers", source });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), viewerRuntime(), cloudflareHeaders()],
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 4000,
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
  },
} as UserConfig);
