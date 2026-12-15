// Checks for the bugs found in the November 2026 sweep, so they stay fixed
import fs from "node:fs";
import { produce } from "immer";
import { describe, expect, it } from "vitest";
import type { Doc, Link, Step } from "../../src/model/types";
import { normalizeDoc } from "../../src/model/normalize";
import { estimate, nested } from "../../src/render/geometry";
import { indexLinks } from "../../src/render/route";
import { buildScene } from "../../src/render/svg";
import { autoGroups, compileViewer } from "../../src/render/compile";
import { copySelection, paste } from "../../src/editor/ops";
import { removePart, type Ctx } from "../../src/editor/moves";
import { entry, lifecycle, lifecycleShort, search } from "../../src/library";
import { LIFECYCLE } from "../../src/library/lifecycle";

const starter = () => normalizeDoc(JSON.parse(fs.readFileSync("samples/starter.json", "utf8")));
const link = (id: string, from: string, to: string, hidden = false): Link =>
  ({ id, from: { id: from, side: "r", at: 0 }, to: { id: to, side: "l", at: 0 }, points: [], arrow: "end", notes: [], ...(hidden ? { hidden: true } : {}) });

describe("copy and paste", () => {
  it("keeps a pasted link on its parts when an old file gave the link a part's id", () => {
    const doc = starter();
    const d = produce(doc, x => { x.links.find(l => l.id === "web")!.id = "users"; });
    const clip = copySelection(d, new Set(["users", "cf"]))!;
    const out = produce(d, x => { paste(x, clip); });
    const pasted = out.links[out.links.length - 1];
    const newIds = out.nodes.slice(-2).map(n => n.id);
    expect(newIds).toContain(pasted.from.id);
    expect(newIds).toContain(pasted.to.id);
  });

  it("brings a shared card and a custom explainer into another walkthrough", () => {
    const from = produce(starter(), x => {
      x.basics.xmine = { q: "What is this app server?", a: "Ours." };
      x.cards.app.basic = "xmine";
    });
    const clip = copySelection(from, new Set(["appa"]))!;
    const into = produce(starter(), x => { x.nodes = []; x.cards = {}; x.basics = {}; x.links = []; x.flows = []; });
    const out = produce(into, x => { paste(x, clip); });
    const n = out.nodes[0];
    expect(n.card).toBe("app");
    expect(out.cards.app.name).toBe(from.cards.app.name);
    expect(out.basics.xmine?.a).toBe("Ours.");
  });

  it("doesn't take over the card a part there shows by its own id", () => {
    const clip = copySelection(starter(), new Set(["appa"]))!;
    const into = produce(starter(), x => {
      x.nodes = [{ id: "app", icon: "svc-amazon-ec2", x: 0, y: 0, label: ["Existing part"] }];
      x.cards = {};
    });
    const out = produce(into, x => { paste(x, clip); });
    expect(out.cards.app).toBeUndefined();
    const pasted = out.nodes[out.nodes.length - 1];
    expect(pasted.card).not.toBe("app");
    expect(out.cards[pasted.card!].name).toBe("App server");
  });

  it("keeps the explainer version a part inherited when the other walkthrough edited the same one", () => {
    const from = produce(starter(), x => { x.basics["svc-amazon-ec2"] = { q: "What is EC2?", a: "Source version." }; delete x.cards.app; x.nodes.find(n => n.id === "appa")!.card = undefined; });
    const clip = copySelection(from, new Set(["appa"]))!;
    const into = produce(starter(), x => { x.basics["svc-amazon-ec2"] = { q: "What is EC2?", a: "Destination version." }; });
    const out = produce(into, x => { paste(x, clip); });
    const pasted = out.nodes[out.nodes.length - 1];
    const key = out.cards[pasted.id]?.basic;
    expect(key).toBeTruthy();
    expect(out.basics[key!].a).toBe("Source version.");
    expect(out.basics["svc-amazon-ec2"].a).toBe("Destination version.");
  });

  it("leaves no spare card behind when a shared card's explainer has to move", () => {
    const from = produce(starter(), x => { x.basics["svc-amazon-ec2"] = { q: "What is EC2?", a: "Source version." }; });
    const clip = copySelection(from, new Set(["appa"]))!;
    const into = produce(starter(), x => { x.nodes = []; x.cards = {}; x.links = []; x.flows = []; x.basics["svc-amazon-ec2"] = { q: "What is EC2?", a: "Destination version." }; });
    const out = produce(into, x => { paste(x, clip); });
    const pasted = out.nodes[0];
    expect(Object.keys(out.cards)).toEqual([pasted.id]);
    expect(out.basics[out.cards[pasted.id].basic!].a).toBe("Source version.");
  });

  it("gives a shared card a new key when the other walkthrough uses that key for a different card", () => {
    const clip = copySelection(starter(), new Set(["appa"]))!;
    const into = produce(starter(), x => { x.cards.app = { name: "Something else", kind: "", what: "" }; });
    const out = produce(into, x => { paste(x, clip); });
    const n = out.nodes[out.nodes.length - 1];
    expect(n.card).not.toBe("app");
    expect(out.cards[n.card!].name).toBe("App server");
    expect(out.cards.app.name).toBe("Something else");
  });
});

describe("routes", () => {
  it("follows the link readers can see when a hidden one joins the same parts", () => {
    const idx = indexLinks([link("hidden", "a", "b", true), link("shown", "a", "b")]);
    expect(idx.between("a", "b")!.link.id).toBe("shown");
  });

  it("lights the link a route needs once a part in the middle comes out", () => {
    const doc = produce(starter(), x => { x.links.push(link("skip", "users", "igw")); });
    const scene = buildScene(doc, estimate);
    const ids = new Set(doc.nodes.map(n => n.id));
    const ctx: Ctx = { links: indexLinks(doc.links), geomOf: id => scene.geoms.get(id), isNode: id => ids.has(id) };
    const step: Step = { id: "s", title: "", text: "", on: ["users", "cf", "igw"], links: ["web", "origin"], moves: [{ kind: "move", route: ["users", "cf", "igw"] }] };
    const out = produce(step, s => removePart(s, 0, 1, ctx));
    expect(out.moves[0].route).toEqual(["users", "igw"]);
    expect(out.links).toEqual(["skip"]);
  });

  it("warns about a missing link unless one part sits inside the other", () => {
    const doc = starter();
    const scene = buildScene(doc, estimate);
    const g = (id: string) => scene.geoms.get(id)!;
    expect(nested(g("appa"), g("priva"))).toBe(true);
    expect(nested(g("vpc"), g("priva"))).toBe(true);
    expect(nested(g("users"), g("vpc"))).toBe(false);
    const bad = produce(doc, x => { x.flows[0].steps[0].moves = [{ kind: "move", route: ["users", "priva"] }]; });
    const { problems } = compileViewer(bad, buildScene(bad, estimate));
    expect(problems.some(p => /No link between/.test(p.message))).toBe(true);
  });
});

describe("files", () => {
  it("cleans an area's card id, which the page uses to find parts", () => {
    const raw = JSON.parse(fs.readFileSync("samples/starter.json", "utf8")) as Doc;
    (raw.areas[0] as unknown as Record<string, unknown>).card = '"]';
    (raw.areas[1] as unknown as Record<string, unknown>).color = "cloud\" onload=\"x";
    const doc = normalizeDoc(raw);
    expect(doc.areas[0].card).toBeUndefined();
    expect(doc.areas[1].color).toBeUndefined();
  });
  it("turns a label line number into a whole number", () => {
    const raw = JSON.parse(fs.readFileSync("samples/starter.json", "utf8")) as Doc;
    (raw.nodes[0] as unknown as Record<string, unknown>).q = 0.5;
    (raw.nodes[1] as unknown as Record<string, unknown>).q = Number.NaN;
    const doc = normalizeDoc(raw);
    expect(Number.isInteger(doc.nodes[0].q)).toBe(true);
    expect(doc.nodes[1].q).toBeUndefined();
    expect(() => buildScene(doc, estimate)).not.toThrow();
  });
});

describe("services AWS has retired or renamed", () => {
  it("only names icons that are in the catalog", () => {
    for (const k of Object.keys(LIFECYCLE)) expect(entry(k), k).toBeTruthy();
  });
  it("marks a retired service, and its parts, and sorts them after current ones", () => {
    expect(lifecycleShort(lifecycle("svc-amazon-workdocs")!)).toBe("Retired in April 2025");
    expect(lifecycle("res-aws-app-mesh-virtual-node")?.status).toBe("retired");
    expect(lifecycle("svc-amazon-codewhisperer")?.now).toBe("Amazon Q Developer");
    expect(lifecycle("svc-amazon-ec2")).toBeUndefined();
    const hits = search("codewhisperer").map(e => e.key);
    expect(hits.indexOf("svc-amazon-q")).toBeLessThan(hits.indexOf("svc-amazon-codewhisperer"));
  });
});

describe("the parts list", () => {
  it("leaves out a card that only stands in for another in a step", () => {
    const doc = produce(starter(), x => {
      x.cards.phone = { name: "Phone", kind: "", what: "Stands in for the browser." };
      x.flows[0].steps[0].swapCard = { users: "phone" };
    });
    const keys = autoGroups(doc, () => true).flatMap(g => g.keys);
    expect(keys).not.toContain("phone");
    expect(keys).toContain("users");
  });
});
