import fs from "node:fs";
import { produce } from "immer";
import { describe, expect, it } from "vitest";
import type { Step } from "../../src/model/types";
import { normalizeDoc } from "../../src/model/normalize";
import { estimate } from "../../src/render/geometry";
import { indexLinks } from "../../src/render/route";
import { buildScene } from "../../src/render/svg";
import {
  addPart, addWayBack, litText, matchesMoves, menuNames, movesLight, newMove, partChoices, removeMove, removePart,
  setKind, shiftMove, stepSums, travelOrder, turnAround, type Ctx,
} from "../../src/editor/moves";

const doc = normalizeDoc(JSON.parse(fs.readFileSync("samples/starter.json", "utf8")));
const scene = buildScene(doc, estimate);
const nodeIds = new Set(doc.nodes.map(n => n.id));
const ctx: Ctx = { links: indexLinks(doc.links), geomOf: id => scene.geoms.get(id), isNode: id => nodeIds.has(id) };
// The static files step: visitors to CloudFront, then a side trip from CloudFront to the S3 bucket
const files = doc.flows[0].steps.find(s => s.title === "Static files come from the edge")!;
const change = (s: Step, fn: (d: Step) => void) => produce(s, fn);

describe("the step panel's moves", () => {
  it("reads a turned-around route the way the dot goes", () => {
    expect(travelOrder({ kind: "move", route: ["a", "b", "c"], reverse: true })).toEqual(["c", "b", "a"]);
    // The page only plays Travel moves backwards
    expect(travelOrder({ kind: "pulse", route: ["a", "b"], reverse: true })).toEqual(["a", "b"]);
  });

  it("says whether the lit-up parts are the ones the moves pass", () => {
    expect(matchesMoves(files, movesLight(files, ctx))).toBe(true);
    const more = change(files, s => { s.on.push("alb"); });
    expect(matchesMoves(more, movesLight(more, ctx))).toBe(false);
    const none = change(files, s => { s.moves = []; });
    expect(matchesMoves(none, movesLight(none, ctx))).toBe(null);
  });

  it("adds a part where the dot ends up and lights it up with its link", () => {
    const s = change(files, d => { d.moves[0].route = ["cf"]; d.on = []; d.links = []; addPart(d, 0, "igw", ctx); });
    expect(s.moves[0].route).toEqual(["cf", "igw"]);
    expect(s.on).toEqual(["igw"]);
    expect(s.links).toEqual(["origin"]);
  });

  it("adds to the front of a turned-around route, so it still reads the way the dot goes", () => {
    const s = change(files, d => { d.moves[0] = { kind: "move", route: ["users", "cf"], reverse: true }; addPart(d, 0, "r53", ctx); });
    expect(s.moves[0].route).toEqual(["r53", "users", "cf"]);
    expect(travelOrder(s.moves[0])).toEqual(["cf", "users", "r53"]);
  });

  it("won't add the part the route already ends on", () => {
    const s = change(files, d => { expect(addPart(d, 0, "cf", ctx)).toBe(false); });
    expect(s).toBe(files);
  });

  it("takes out any part, and turns off only the lights that part needed", () => {
    const base = change(files, d => {
      d.moves = [{ kind: "move", route: ["users", "cf", "bucket"] }];
      d.on = ["users", "cf", "bucket", "alb"];
      d.links = ["web", "static"];
    });
    const s = change(base, d => removePart(d, 0, 2, ctx));
    expect(s.moves[0].route).toEqual(["users", "cf"]);
    // The load balancer was lit up by hand, so it stays
    expect(s.on).toEqual(["users", "cf", "alb"]);
    expect(s.links).toEqual(["web"]);
  });

  it("counts places in a turned-around route the way it reads", () => {
    const s = change(files, d => { d.moves[0] = { kind: "move", route: ["users", "cf", "bucket"], reverse: true }; removePart(d, 0, 0, ctx); });
    expect(s.moves[0].route).toEqual(["users", "cf"]);
  });

  it("keeps a part lit while another move still passes it", () => {
    const s = change(files, d => removePart(d, 0, 1, ctx));
    expect(s.moves[0].route).toEqual(["users"]);
    expect(s.on).toEqual(["users", "cf", "bucket"]);
    expect(s.links).toEqual(["static"]);
  });

  it("removes a move and the lights only it needed", () => {
    const s = change(files, d => removeMove(d, 1, ctx));
    expect(s.moves.length).toBe(1);
    expect(s.on).toEqual(["users", "cf"]);
    expect(s.links).toEqual(["web"]);
  });

  it("puts a move earlier", () => {
    const s = change(files, d => shiftMove(d, 1, 0));
    expect(s.moves.map(m => m.kind)).toEqual(["pulse", "move"]);
  });

  it("turns a route around and adds the way back", () => {
    const t = change(files, d => turnAround(d.moves[0]));
    expect(travelOrder(t.moves[0])).toEqual(["cf", "users"]);
    const w = change(files, d => { addWayBack(d, 0); });
    expect(w.moves.length).toBe(3);
    expect(w.moves[1]).toEqual({ kind: "move", route: ["users", "cf"], reverse: true });
    const ww = change(w, d => { addWayBack(d, 1); });
    expect(ww.moves[2]).toEqual({ kind: "move", route: ["users", "cf"] });
  });

  it("keeps the route reading the same way when the kind changes", () => {
    const s = change(files, d => { d.moves[0].reverse = true; setKind(d.moves[0], "pulse"); });
    expect(s.moves[0]).toEqual({ kind: "pulse", route: ["cf", "users"] });
  });

  it("starts a new move where the dot is", () => {
    // The side trip leaves the dot at CloudFront
    expect(newMove(files).route).toEqual(["cf"]);
    expect(newMove({ ...files, moves: [] }).route).toEqual([]);
    expect(newMove({ ...files, moves: [], at: "dbp" }).route).toEqual(["dbp"]);
  });

  it("offers the parts linked to the end of the route first", () => {
    const { linked, others } = partChoices(doc, "cf", false);
    expect(linked).toEqual(["bucket", "igw", "users"]);
    expect(others).not.toContain("cf");
    expect(others).toContain("vpc");
    // A hidden link counts only in a step that shows hidden links
    expect(partChoices(doc, "appa", false).linked).toEqual(["dbp", "alb"]);
    expect(partChoices(doc, "appa", true).linked).toEqual(["dbp", "dbs", "alb"]);
  });

  it("tells apart parts that share a name by the area around them", () => {
    const names = menuNames(doc);
    expect(names.get("appa")).toBe("App server in Availability Zone A");
    expect(names.get("appb")).toBe("App server in Availability Zone B");
    expect(names.get("priva")).toBe("Private subnet in Availability Zone A");
    expect(names.get("cf")).toBe("Amazon CloudFront");
  });

  it("says what each closed section holds", () => {
    const s = stepSums(files);
    expect(s.details).toBe("2 rows");
    expect(s.note).toBe("Not used");
    expect(s.changes).toBe("Not used");
    expect(s.moves).toBe("2 moves");
    expect(s.lit).toBe("3 parts and 2 links");
    expect(stepSums(doc.flows[1].steps[1]).changes).toBe("1 part failed");
  });

  it("names the lit-up parts", () => {
    expect(litText(doc, files)).toBe("Visitors (web browser), Amazon CloudFront and S3 bucket (images, scripts) light up, with the 2 links between them. The rest of the map fades.");
    expect(litText(doc, { ...files, on: [], links: [] })).toBe("Nothing is lit up, so the whole map stays as it is.");
  });
});
