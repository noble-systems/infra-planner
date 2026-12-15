// The list behind the left panel's "On the map" view
import fs from "node:fs";
import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { normalizeDoc } from "../../src/model/normalize";
import { findRows, linkRows, namer, outline, placeOf } from "../../src/editor/outline";
import { contents } from "../../src/editor/ops";

const starter = () => normalizeDoc(JSON.parse(fs.readFileSync("samples/starter.json", "utf8")));

describe("the list of what's on the map", () => {
  it("goes from the outside in, with the parts in each area before the areas in it", () => {
    const rows = outline(starter());
    expect(rows.map(r => r.id)).toEqual([
      "users", "cloud", "r53", "cf", "region", "bucket", "vpc", "igw", "alb",
      "aza", "puba", "priva", "appa", "dbp", "azb", "pubb", "privb", "appb", "dbs",
    ]);
    expect(rows.find(r => r.id === "appa")!.depth).toBe(5);
  });

  it("puts under each area what moves along with it", () => {
    const doc = starter();
    const rows = outline(doc);
    for (const a of doc.areas) {
      const i = rows.findIndex(r => r.id === a.id);
      const under: string[] = [];
      for (let j = i + 1; j < rows.length && rows[j].depth > rows[i].depth; j++) under.push(rows[j].id);
      const c = contents(doc, a);
      expect(under.sort()).toEqual([...c.nodes, ...c.areas].sort());
    }
  });

  it("counts a part on an area's edge as inside it", () => {
    const rows = outline(starter());
    expect(rows.find(r => r.id === "igw")!.parent!.id).toBe("vpc");
  });

  it("keeps two areas drawn in the same place, the later one inside the other", () => {
    const doc = produce(starter(), d => { d.areas.push({ ...d.areas.find(a => a.id === "puba")!, id: "copy", label: ["Copy"] }); });
    const rows = outline(doc);
    expect(rows).toHaveLength(20);
    expect(rows.find(r => r.id === "copy")!.parent!.id).toBe("puba");
  });

  it("finds names by the start of their words, whole words first, and says where each one is", () => {
    const rows = outline(starter());
    const hits = findRows(rows, "app");
    expect(hits.map(r => r.id)).toEqual(["appa", "appb", "alb"]);
    expect(hits.map(placeOf)).toEqual([
      "Private subnet, Availability Zone A", "Private subnet, Availability Zone B", "VPC, US East (N. Virginia) us-east-1",
    ]);
    expect(findRows(rows, "app serv").map(r => r.id)).toEqual(["appa", "appb"]);
    expect(findRows(rows, "lambda")).toEqual([]);
    expect(findRows(rows, "  ")).toBe(rows);
  });

  it("tells parts with the same name apart by the nearest area that differs", () => {
    const name = namer(outline(starter()));
    expect(name("appa")).toBe("App server in Availability Zone A");
    expect(name("privb")).toBe("Private subnet in Availability Zone B");
    expect(name("dbp")).toBe("Database primary");
  });

  it("names each link by its two ends, with its labels and whether it's hidden", () => {
    const doc = starter();
    const links = linkRows(doc, outline(doc));
    expect(links).toHaveLength(doc.links.length);
    expect(links.map(l => l.name)).toContain("Application Load Balancer to App server in Availability Zone B");
    expect(links.filter(l => l.hidden).map(l => [l.name, l.labels])).toEqual([["App server in Availability Zone A to Database standby", ["after failover"]]]);
  });
});
