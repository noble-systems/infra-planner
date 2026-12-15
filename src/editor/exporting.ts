import runtime from "virtual:viewer-runtime";
import type { Doc } from "../model/types";
import { exportHtml, type ExportResult } from "../viewer/page";
import { iconSvg, loadIcons, measure } from "./assets";
import { errorCode, getDownloads, inArtifact } from "./host";
import { notify } from "./store";

export async function buildPage(doc: Doc): Promise<ExportResult> {
  await loadIcons();
  return exportHtml({ doc, measure, iconSvg, runtime });
}

export const fileName = (doc: Doc, ext: string) =>
  (doc.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "walkthrough") + ext;

export async function download(name: string, text: string, type: string) {
  if (inArtifact()) {
    // claude.ai asks the viewer before it saves anything
    const d = await getDownloads();
    if (!d) { notify("Downloads aren't available in this view."); return; }
    try {
      await d.save({ filename: name, data: text });
    } catch (e) {
      const code = errorCode(e);
      if (code === "declined") return;
      notify(code === "rate_limited" ? "A download is already waiting for an answer." : "The download didn't go through.");
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadPage(doc: Doc) {
  let html: string;
  try {
    ({ html } = await buildPage(doc));
  } catch {
    notify("The page couldn't be built, because the icons didn't load. Check the connection and try again.");
    return;
  }
  await download(fileName(doc, ".html"), html, "text/html");
}

export function downloadFile(doc: Doc) {
  return download(fileName(doc, ".walkthrough.json"), JSON.stringify(doc, null, 1), "application/json");
}
