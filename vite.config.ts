import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/**
 * Intègre le code et les styles dans index.html. Pendant une mise en ligne,
 * Cloudflare peut servir une minute durant une page et des fichiers de versions
 * différentes : avec un seul fichier, ce désaccord est impossible.
 */
function singleFile(): Plugin {
  return {
    name: "single-file",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const page = bundle["index.html"];
      if (page?.type !== "asset") throw new Error("index.html introuvable");
      let html = String(page.source);
      for (const [path, file] of Object.entries(bundle)) {
        const isScript = file.type === "chunk";
        if (!isScript && !path.endsWith(".css")) continue;
        const tag = isScript
          ? new RegExp(`<script[^>]*src="/${path}"[^>]*></script>`)
          : new RegExp(`<link[^>]*href="/${path}"[^>]*>`);
        if (!tag.test(html)) throw new Error(`${path} n'est pas référencé par index.html`);
        const content = isScript
          ? `<script type="module">${file.code.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--")}</script>`
          : `<style>${String(file.source)}</style>`;
        html = html.replace(tag, () => content);
        delete bundle[path];
      }
      page.source = html;
    },
  };
}

export default defineConfig({ plugins: [react(), singleFile()] });
