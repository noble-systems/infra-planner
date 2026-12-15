import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { Pt } from "../../src/model/types";
import { fromHtml, inline, toHtml, webUrl } from "../../src/model/richtext";
import { DocError, normalizeDoc } from "../../src/model/normalize";
import { estimate } from "../../src/render/geometry";
import { autoBends, fitBends, routeBends, simplify } from "../../src/render/route";
import { buildScene, renderMap, toSvgString } from "../../src/render/svg";
import { compileViewer } from "../../src/render/compile";
import { LIBRARY_BASICS, catalog, explainerKey, search, searchAreas } from "../../src/library";
import { freeSpot } from "../../src/editor/ops";

const load = (p: string) => normalizeDoc(JSON.parse(fs.readFileSync(p, "utf8")));

describe("text markup", () => {
  it("turns code, bold and links into HTML and escapes the rest", () => {
    expect(inline("Use `GET /v1` and **this** <b>")).toBe("Use <code>GET /v1</code> and <strong>this</strong> &lt;b&gt;");
    expect(inline("[docs](https://docs.aws.amazon.com/x)")).toBe('<a href="https://docs.aws.amazon.com/x" target="_blank" rel="noopener">docs</a>');
  });
  it("drops links that aren't web links", () => {
    expect(inline("[x](javascript:alert(1))")).not.toContain("href");
  });
  it("only lets http and https through as explainer links", () => {
    expect(webUrl("https://docs.aws.amazon.com/s3/")).toBe("https://docs.aws.amazon.com/s3/");
    expect(webUrl("javascript:alert(1)")).toBe(null);
    expect(webUrl('https://x.com/" onmouseover="alert(1)')).toBe(null);
    expect(webUrl("docs.aws.amazon.com")).toBe(null);
  });
  it("keeps paragraphs apart", () => {
    expect(toHtml("one\ntwo\n\nthree")).toBe("one two<br><br>three");
  });
  it("reads back the first walkthrough's HTML", () => {
    expect(fromHtml("A <code>x</code> and <strong>y</strong>")).toBe("A `x` and **y**");
  });
});

describe("routes", () => {
  it("makes square routes between facing sides", () => {
    expect(autoBends([0, 0], "r", [200, 100], "l")).toEqual([[100, 0], [100, 100]]);
    expect(autoBends([0, 0], "r", [200, 0], "l")).toEqual([]);
    expect(autoBends([0, 0], "r", [200, 100], "t")).toEqual([[200, 0]]);
  });
  it("keeps a stored route square when one end moves", () => {
    const bends = fitBends([0, 20], "r", [[100, 0], [100, 100]], [200, 100], "l");
    expect(bends).toEqual([[100, 20], [100, 100]]);
  });
  it("redraws a route that would leave its part the wrong way", () => {
    // The start moved past the bend, so the first stretch would head back into the part
    const bends = routeBends([150, 0], "r", [[100, 0], [100, 100]], [300, 100], "l");
    const pts = simplify([[150, 0], ...bends, [300, 100]] as Pt[]);
    expect(pts[1][0]).toBeGreaterThan(150);
  });
  it("keeps the point where a path turns back on itself", () => {
    expect(simplify([[0, 0], [10, 0], [0, 0]])).toEqual([[0, 0], [10, 0], [0, 0]]);
    expect(simplify([[0, 0], [5, 0], [10, 0]])).toEqual([[0, 0], [10, 0]]);
  });
});

describe("documents", () => {
  it("refuses a file that isn't a walkthrough", () => {
    expect(() => normalizeDoc({ hello: 1 })).toThrow(DocError);
  });
  it("drops links whose parts are gone and keeps the rest", () => {
    const d = normalizeDoc({
      format: "infra-planner", version: 1, id: "t", title: "T",
      nodes: [{ id: "a", icon: "svc-aws-lambda", x: 0, y: 0, label: ["A"] }],
      links: [{ id: "l", from: { id: "a", side: "r", at: 0 }, to: { id: "gone", side: "l", at: 0 }, points: [], arrow: "end", notes: [] }],
    });
    expect(d.links).toEqual([]);
    expect(d.nodes.length).toBe(1);
    expect(d.page.sendLabel).toBe("Send request");
  });
  it("lets a link share an id with a part", () => {
    const d = normalizeDoc({
      format: "infra-planner", version: 1, id: "t", title: "T",
      nodes: [{ id: "a", icon: "x", x: 0, y: 0, label: [] }, { id: "b", icon: "x", x: 200, y: 0, label: [] }],
      links: [{ id: "a", from: { id: "a", side: "r", at: 0 }, to: { id: "b", side: "l", at: 0 }, points: [], arrow: "end", notes: [] }],
    });
    expect(d.links.length).toBe(1);
  });
  it("reads back a downloaded file unchanged", () => {
    const doc = load("samples/starter.json");
    expect(normalizeDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
  it("draws a map with no parts", () => {
    const d = normalizeDoc({ format: "infra-planner", version: 1, id: "t", title: "Empty" });
    const svg = toSvgString(renderMap(d, buildScene(d, estimate)));
    expect(svg.startsWith("<svg")).toBe(true);
  });
});

describe("the library", () => {
  it("has an icon entry for every explainer that isn't an area", () => {
    const keys = new Set(catalog.map(e => e.key));
    for (const k of Object.keys(LIBRARY_BASICS)) if (!k.startsWith("area-")) expect(keys.has(k), k).toBe(true);
  });
  it("has no em or en dashes in the explainers", () => {
    for (const [k, b] of Object.entries(LIBRARY_BASICS)) expect(/[–—]/.test(b.q + b.a), k).toBe(false);
  });
  it("uses a service's explainer for its resource icons", () => {
    expect(explainerKey("res-amazon-ec2-instance")).toBe("svc-amazon-ec2");
  });
  it("finds services by the short names people type", () => {
    expect(search("s3")[0].key).toMatch(/simple-storage-service/);
    expect(search("alb").some(e => e.key === "res-elastic-load-balancing-application-load-balancer")).toBe(true);
    expect(search("sqs")[0].key).toBe("svc-amazon-simple-queue-service");
    expect(search("ec2")[0].key).toBe("svc-amazon-ec2");
    expect(search("ebs")[0].key).toBe("svc-amazon-elastic-block-store");
    expect(search("vpc")[0].key).toBe("svc-amazon-virtual-private-cloud");
  });
  it("matches typed words at the start of words only", () => {
    expect(search("nat").map(e => e.name)).toEqual(["NAT Gateway"]);
    expect(search("ebs").some(e => e.key === "svc-amazon-api-gateway")).toBe(false);
  });
  it("finds areas too", () => {
    expect(searchAreas("vpc")).toEqual(["vpc"]);
    expect(searchAreas("subnet")).toEqual(["public", "private"]);
    expect(searchAreas("lambda")).toEqual([]);
  });
});

describe("adding parts from the list", () => {
  const node = (id: string, x: number, y: number) => ({ id, icon: "svc-aws-lambda", x, y, label: ["x"] });
  it("uses the middle of the view when it's free", () => {
    expect(freeSpot([], 400, 300)).toEqual([400, 300]);
  });
  it("puts a part beside the others instead of on top of them", () => {
    const nodes = [node("a", 400, 300)];
    const [x, y] = freeSpot(nodes, 400, 300);
    expect(Math.abs(x - 400) >= 130 || Math.abs(y - 300) >= 115).toBe(true);
    const next = freeSpot([...nodes, node("b", x, y)], 400, 300);
    expect(next).not.toEqual([x, y]);
  });
});

describe("a hostile walkthrough file", () => {
  it("loses its script links on the way into the page's data", () => {
    const doc = load("tests/fixtures/hostile.json");
    const { data } = compileViewer(doc, buildScene(doc, estimate));
    expect(data.basics.xevil.more).toBeUndefined();
    expect(data.basics.xevil2.more).toBeUndefined();
  });
});

describe("the starter example", () => {
  it("compiles with no missing links", () => {
    const doc = load("samples/starter.json");
    const { problems } = compileViewer(doc, buildScene(doc, estimate));
    expect(problems).toEqual([]);
  });
});
