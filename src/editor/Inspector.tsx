import { useMemo, useState } from "react";
import type { Area, AreaColor, AreaFill, AreaPreset, Link, MapNode, Note } from "../model/types";
import { AREA_COLORS, AREA_ORDER, AREA_PRESETS } from "../model/defaults";
import { uid } from "../model/ids";
import { entry, lifecycle, lifecycleLong, search } from "../library";
import { anchorPoint } from "../render/geometry";
import { cardIdOf, elementName, explainerOf } from "../render/resolve";
import { autoBends, labelSpot } from "../render/route";
import { deleteSelected } from "./actions";
import { CardFields, CardSharing, ExplainerEditor, iconName } from "./cards";
import { Area as AreaField, Check, Choice, NumberField, Section, Segments, Text } from "./fields";
import { Icon } from "./Icon";
import { addLink, deleteElements, deleteLinks, snap, takenIn } from "./ops";
import { useScene } from "./scene";
import { edit, select, useStore } from "./store";

const lines = (s: string) => s.split("\n");

export function Inspector() {
  const sel = useStore(s => s.sel);
  const doc = useStore(s => s.doc);
  let body: React.ReactNode;
  if (!sel.length) body = <MapHelp />;
  else if (sel.length > 1) body = <Many />;
  else {
    const s = sel[0];
    if (s.kind === "node") { const n = doc.nodes.find(x => x.id === s.id); body = n ? <NodePanel key={n.id} n={n} /> : null; }
    else if (s.kind === "area") { const a = doc.areas.find(x => x.id === s.id); body = a ? <AreaPanel key={a.id} a={a} /> : null; }
    else if (s.kind === "link") { const l = doc.links.find(x => x.id === s.id); body = l ? <LinkPanel key={l.id} l={l} /> : null; }
    else { const l = doc.links.find(x => x.id === s.link); const n = l?.notes.find(x => x.id === s.id); body = l && n ? <NotePanel key={n.id} l={l} n={n} /> : null; }
  }
  return <aside className="side inspector" aria-label="Selected item">{body}</aside>;
}

function MapHelp() {
  const doc = useStore(s => s.doc);
  return (
    <div className="side-body help">
      <h2 className="panel-title">Map</h2>
      <p>{doc.nodes.length} parts, {doc.areas.length} areas and {doc.links.length} links.</p>
      <h3 className="side-h">Building the map</h3>
      <ul className="tips">
        <li>Drag a service or an area from the left onto the map.</li>
        <li>Hover over a part, then drag one of the four dots around it onto another part to link them.</li>
        <li>Select a link to drag its stretches and ends. Double-click a stretch to add a step to it.</li>
        <li>Moving an area moves what's inside it. Hold Alt to move the area alone.</li>
        <li>Drag on an empty spot to select several things at once.</li>
      </ul>
      <h3 className="side-h">Keys</h3>
      <dl className="keys">
        <dt>Delete</dt><dd>Remove what's selected</dd>
        <dt>Ctrl+D</dt><dd>Make a copy</dd>
        <dt>Ctrl+C, Ctrl+V</dt><dd>Copy and paste</dd>
        <dt>Arrows</dt><dd>Nudge by 5, or 20 with Shift</dd>
        <dt>Ctrl+Z</dt><dd>Undo</dd>
        <dt>Space + drag</dt><dd>Move around the map</dd>
        <dt>Ctrl + wheel</dt><dd>Zoom</dd>
      </dl>
    </div>
  );
}

function IconPicker({ onPick, onClose }: { onPick: (k: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => search(q, 40), [q]);
  return (
    <div className="chooser">
      <input type="search" className="field" placeholder="Search AWS services" value={q} onChange={e => setQ(e.target.value)} autoFocus aria-label="Search for an icon" />
      <ul className="choose-list icons">
        {hits.map(e => (
          <li key={e.key}><button type="button" onClick={() => onPick(e.key)}><Icon k={e.key} size={22} />{e.name}</button></li>
        ))}
      </ul>
      <button type="button" className="btn small" onClick={onClose}>Cancel</button>
    </div>
  );
}

function NodePanel({ n }: { n: MapNode }) {
  const doc = useStore(s => s.doc);
  const scene = useScene();
  const [picking, setPicking] = useState(false);
  const set = (fn: (x: MapNode) => void, key?: string) => edit(d => { fn(d.nodes.find(x => x.id === n.id)!); }, key);
  const e = entry(n.icon);
  const life = lifecycle(n.icon);
  const hasQ = !!explainerOf(doc, n);
  const cardId = cardIdOf(n);
  const linked = doc.links.filter(l => l.from.id === n.id || l.to.id === n.id);
  const others = [...doc.nodes, ...doc.areas].filter(x => x.id !== n.id);

  return (
    <div className="side-body">
      <div className="panel-head">
        <Icon k={n.icon} size={36} />
        <div>
          <h2 className="panel-title">{n.label.join(" ") || "Part"}</h2>
          <p className="muted">{e?.name}{e?.service ? ` (${e.service})` : ""}</p>
        </div>
      </div>
      {life && <p className="warn">{lifecycleLong(life)}</p>}
      {picking ? (
        <IconPicker onPick={k => { set(x => { x.icon = k; }); setPicking(false); }} onClose={() => setPicking(false)} />
      ) : (
        <Section title="On the map" id="node-map">
          <AreaField label="Label" value={n.label.join("\n")} rows={2} focusName="label"
            onChange={v => set(x => { x.label = lines(v); }, "label-" + n.id)} hint="One line per row." />
          <div className="row"><button type="button" className="btn small" onClick={() => setPicking(true)}>Change icon</button></div>
          {!n.box && (
            <Segments label="Label goes" value={n.labelAt || "below"}
              options={[{ value: "below", name: "Below" }, { value: "above", name: "Above" }, { value: "left", name: "Left" }, { value: "right", name: "Right" }]}
              onChange={v => set(x => { x.labelAt = v; delete x.labelDx; delete x.labelDy; })} />
          )}
          {(n.labelDx || n.labelDy) ? (
            <div className="row"><span className="muted">Label moved by hand.</span><button type="button" className="btn small" onClick={() => set(x => { delete x.labelDx; delete x.labelDy; })}>Put it back</button></div>
          ) : null}
          {!n.box && <Check label="Smaller label" checked={!!n.small} onChange={v => set(x => { if (v) x.small = true; else delete x.small; })} />}
          {hasQ && n.label.length > 1 && (
            <Choice label="The ? goes after" value={String(n.q ?? "auto")}
              options={[{ value: "auto", name: "Whichever line fits" }, ...n.label.map((t, i) => ({ value: String(i), name: `Line ${i + 1}: ${t}` })), { value: "none", name: "Nowhere: hide it" }]}
              onChange={v => set(x => { x.q = v === "auto" ? undefined : v === "none" ? "none" : +v; if (x.q === undefined) delete x.q; })} />
          )}
          <Check label="Draw as a box with an icon for each copy" checked={!!n.box}
            hint="For one part with copies in several zones, such as a load balancer with a node in each."
            onChange={v => set(x => {
              if (v) x.box = { w: 360, h: 150, color: "purple", items: [{ x: 90, caption: "node in AZ A" }, { x: 270, caption: "node in AZ B" }] };
              else delete x.box;
            })} />
          {n.box && (
            <div className="boxed">
              {n.box.items.map((it, i) => (
                <div key={i} className="row tight">
                  <input className="field" aria-label={`Caption ${i + 1}`} value={it.caption} onChange={ev => set(x => { x.box!.items[i].caption = ev.target.value; }, "cap-" + n.id + i)} />
                  <button type="button" className="btn small" aria-label={`Remove icon ${i + 1}`} onClick={() => set(x => { x.box!.items.splice(i, 1); })}>Remove</button>
                </div>
              ))}
              <div className="row">
                <button type="button" className="btn small" onClick={() => set(x => { x.box!.items.push({ x: x.box!.w / 2, caption: "" }); })}>Add an icon</button>
                <button type="button" className="btn small" onClick={() => set(x => {
                  const k = x.box!.items.length;
                  x.box!.items.forEach((it, i) => { it.x = snap((x.box!.w * (i + 0.5)) / k); });
                })}>Space them evenly</button>
              </div>
              <Choice label="Border colour" value={n.box.color || "purple"} options={AREA_COLORS.map(c => ({ value: c.key, name: c.name }))} onChange={v => set(x => { x.box!.color = v as AreaColor; })} />
            </div>
          )}
        </Section>
      )}
      <Section title="Card" id="node-card">
        <p className="muted">What readers see when they hover over or tap the part.</p>
        <CardSharing el={n} />
        <CardFields cardId={cardId} el={n} />
      </Section>
      <Section title="The ? explainer" id="node-q">
        <ExplainerEditor cardId={cardId} el={n} />
      </Section>
      <Section title="Links" id="node-links">
        {linked.length ? (
          <ul className="link-list">
            {linked.map(l => (
              <li key={l.id}>
                <button type="button" className="linkish" onClick={() => select([{ kind: "link", id: l.id }])}>
                  {l.from.id === n.id ? `To ${elementName(doc, l.to.id)}` : `From ${elementName(doc, l.from.id)}`}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="muted">No links yet.</p>}
        <Choice label="Add a link to" value="" options={[{ value: "", name: "Choose a part or area" }, ...others.map(o => ({ value: o.id, name: elementName(doc, o.id) }))]}
          onChange={v => {
            if (!v) return;
            const a = scene.geoms.get(n.id)!, b = scene.geoms.get(v)!;
            const dx = b.cx - a.cx, dy = b.cy - a.cy;
            const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "b" : "t";
            let id: string | null = null;
            edit(d => { id = addLink(d, scene, n.id, side, v); });
            if (id) select([{ kind: "link", id }]);
          }} />
      </Section>
      <div className="danger-row">
        <button type="button" className="btn danger" onClick={() => { edit(d => deleteElements(d, new Set([n.id]))); select([]); }}>Delete part</button>
      </div>
    </div>
  );
}

function AreaPanel({ a }: { a: Area }) {
  const doc = useStore(s => s.doc);
  const [picking, setPicking] = useState(false);
  const p = AREA_PRESETS[a.preset];
  const set = (fn: (x: Area) => void, key?: string) => edit(d => { fn(d.areas.find(x => x.id === a.id)!); }, key);
  const cardId = cardIdOf(a);
  const icon = a.icon === undefined ? p.icon : a.icon;
  const idx = doc.areas.findIndex(x => x.id === a.id);
  return (
    <div className="side-body">
      <div className="panel-head">
        {icon ? <Icon k={icon} size={30} /> : <span className={`swatch-lg s-${a.color || p.color}`} />}
        <div>
          <h2 className="panel-title">{a.label.join(" ") || p.name}</h2>
          <p className="muted">{p.name}</p>
        </div>
      </div>
      {picking ? (
        <IconPicker onPick={k => { set(x => { x.icon = k; }); setPicking(false); }} onClose={() => setPicking(false)} />
      ) : (
        <Section title="On the map" id="area-map">
          <AreaField label="Name" value={a.label.join("\n")} rows={1} focusName="label" onChange={v => set(x => { x.label = lines(v); }, "label-" + a.id)} hint="One line per row." />
          <Choice label="Kind of area" value={a.preset} options={AREA_ORDER.map(k => ({ value: k, name: AREA_PRESETS[k].name }))}
            onChange={v => set(x => { x.preset = v as AreaPreset; delete x.color; delete x.fill; delete x.dashed; delete x.dash; delete x.icon; })}
            hint="Sets the colour, line and icon AWS diagrams use for it." />
          <Choice label="Border colour" value={a.color || p.color} options={AREA_COLORS.map(c => ({ value: c.key, name: c.name }))}
            onChange={v => set(x => { if (v === p.color) delete x.color; else x.color = v as AreaColor; })} />
          <Choice label="Fill" value={a.fill || p.fill} options={[{ value: "none", name: "None" }, { value: "green", name: "Light green" }, { value: "teal", name: "Light teal" }]}
            onChange={v => set(x => { if (v === p.fill) delete x.fill; else x.fill = v as AreaFill; })} />
          <Check label="Dashed border" checked={a.dashed ?? p.dashed} onChange={v => set(x => { if (v === p.dashed) delete x.dashed; else x.dashed = v; })} />
          <div className="row">
            <span className="muted">Icon: {icon ? iconName(icon) : "none"}</span>
          </div>
          <div className="row">
            <button type="button" className="btn small" onClick={() => setPicking(true)}>Change icon</button>
            {icon && <button type="button" className="btn small" onClick={() => set(x => { x.icon = null; })}>No icon</button>}
            {a.icon !== undefined && p.icon && <button type="button" className="btn small" onClick={() => set(x => { delete x.icon; })}>Use the usual one</button>}
          </div>
          <Check label="Show the ? after the name" checked={a.q !== false} onChange={v => set(x => { if (v) delete x.q; else x.q = false; })} />
          <div className="grid2">
            <NumberField label="Width" value={a.w} min={40} onChange={v => set(x => { x.w = Math.max(40, Math.round(v)); }, "w-" + a.id)} />
            <NumberField label="Height" value={a.h} min={30} onChange={v => set(x => { x.h = Math.max(30, Math.round(v)); }, "h-" + a.id)} />
          </div>
          <div className="row">
            <button type="button" className="btn small" disabled={idx === doc.areas.length - 1}
              onClick={() => edit(d => { const [x] = d.areas.splice(idx, 1); d.areas.push(x); })}>Bring to front</button>
            <button type="button" className="btn small" disabled={idx === 0}
              onClick={() => edit(d => { const [x] = d.areas.splice(idx, 1); d.areas.unshift(x); })}>Send to back</button>
          </div>
        </Section>
      )}
      <Section title="Card" id="area-card">
        <p className="muted">Shown when readers select the area's name.</p>
        <CardSharing el={a} />
        <CardFields cardId={cardId} el={a} />
      </Section>
      <Section title="The ? explainer" id="area-q">
        <ExplainerEditor cardId={cardId} el={a} />
      </Section>
      <div className="danger-row">
        <button type="button" className="btn danger" onClick={() => { edit(d => deleteElements(d, new Set([a.id]))); select([]); }}>Delete area</button>
      </div>
    </div>
  );
}

function LinkPanel({ l }: { l: Link }) {
  const doc = useStore(s => s.doc);
  const scene = useScene();
  const set = (fn: (x: Link) => void, key?: string) => edit(d => { fn(d.links.find(x => x.id === l.id)!); }, key);
  const addNote = () => {
    const pts = scene.links.get(l.id);
    const spot = pts ? labelSpot(pts) : { x: 0, y: 0, along: "h" as const };
    const id = uid("t", takenIn(doc));
    set(x => {
      x.notes.push(spot.along === "h"
        ? { id, text: "label", x: Math.round(spot.x), y: Math.round(spot.y - 9), anchor: "middle" }
        : { id, text: "label", x: Math.round(spot.x + 8), y: Math.round(spot.y + 5), anchor: "start" });
    });
    select([{ kind: "note", id, link: l.id }]);
  };
  return (
    <div className="side-body">
      <h2 className="panel-title">Link</h2>
      <p className="muted">From {elementName(doc, l.from.id)} to {elementName(doc, l.to.id)}</p>
      <Section title="Line" id="link-line">
        <Segments label="Arrowhead" value={l.arrow} options={[{ value: "end", name: "At the end" }, { value: "start", name: "At the start" }, { value: "both", name: "Both" }, { value: "none", name: "None" }]}
          onChange={v => set(x => { x.arrow = v; })} />
        <Check label="Dashed line" checked={!!l.dashed} onChange={v => set(x => { if (v) x.dashed = true; else delete x.dashed; })}
          hint="The legend calls dashed lines lookups, attachments or control. You can rename that on the Page tab." />
        <Check label="Hidden until a step shows it" checked={!!l.hidden} onChange={v => set(x => { if (v) x.hidden = true; else delete x.hidden; })}
          hint="For a route that only exists in one story, such as after a failover." />
        <div className="row">
          <button type="button" className="btn small" onClick={() => set(x => {
            const ga = scene.geoms.get(x.from.id), gb = scene.geoms.get(x.to.id);
            if (!ga || !gb) return;
            x.points = autoBends(anchorPoint(ga, x.from.side, x.from.at), x.from.side, anchorPoint(gb, x.to.side, x.to.at), x.to.side);
          })}>Redraw the route</button>
          <button type="button" className="btn small" onClick={() => set(x => {
            const f = x.from; x.from = x.to; x.to = f; x.points = [...x.points].reverse();
            x.arrow = x.arrow === "end" ? "start" : x.arrow === "start" ? "end" : x.arrow;
          })}>Swap the ends</button>
        </div>
      </Section>
      <Section title="Labels on the line" id="link-notes">
        {l.notes.map((n, i) => (
          <div key={n.id} className="row tight">
            <input className="field" aria-label={`Label ${i + 1}`} value={n.text} onChange={e => set(x => { x.notes[i].text = e.target.value; }, "note-" + n.id)} />
            <button type="button" className="btn small" onClick={() => select([{ kind: "note", id: n.id, link: l.id }])}>Select</button>
          </div>
        ))}
        <div className="row"><button type="button" className="btn small" onClick={addNote}>Add a label</button></div>
        <p className="hint">Each label is one line. Drag it on the map to place it.</p>
      </Section>
      <div className="danger-row">
        <button type="button" className="btn danger" onClick={() => { edit(d => deleteLinks(d, new Set([l.id]))); select([]); }}>Delete link</button>
      </div>
    </div>
  );
}

function NotePanel({ l, n }: { l: Link; n: Note }) {
  const doc = useStore(s => s.doc);
  const i = l.notes.findIndex(x => x.id === n.id);
  const set = (fn: (x: Note) => void, key?: string) => edit(d => { fn(d.links.find(x => x.id === l.id)!.notes[i]); }, key);
  return (
    <div className="side-body">
      <h2 className="panel-title">Label on a link</h2>
      <p className="muted">On the link from {elementName(doc, l.from.id)} to {elementName(doc, l.to.id)}</p>
      <Text label="Text" value={n.text} focusName={"note:" + n.id} onChange={v => set(x => { x.text = v; }, "note-" + n.id)} />
      <Segments label="Lined up" value={n.anchor} options={[{ value: "start", name: "Left" }, { value: "middle", name: "Centre" }, { value: "end", name: "Right" }]}
        onChange={v => set(x => { x.anchor = v; })} />
      <div className="row">
        <button type="button" className="btn small" onClick={() => select([{ kind: "link", id: l.id }])}>Select the link</button>
      </div>
      <div className="danger-row">
        <button type="button" className="btn danger" onClick={deleteSelected}>Delete label</button>
      </div>
    </div>
  );
}

function Many() {
  const sel = useStore(s => s.sel);
  const doc = useStore(s => s.doc);
  const scene = useScene();
  const nodes = sel.filter(s => s.kind === "node").map(s => doc.nodes.find(n => n.id === s.id)!).filter(Boolean);
  const els = sel.filter(s => s.kind === "node" || s.kind === "area");
  const align = (how: "left" | "centre" | "right" | "top" | "middle" | "bottom") => edit(d => {
    const ns = d.nodes.filter(n => nodes.some(m => m.id === n.id));
    const xs = ns.map(n => n.x), ys = ns.map(n => n.y);
    const v = how === "left" ? Math.min(...xs) : how === "right" ? Math.max(...xs) : how === "centre" ? snap((Math.min(...xs) + Math.max(...xs)) / 2)
      : how === "top" ? Math.min(...ys) : how === "bottom" ? Math.max(...ys) : snap((Math.min(...ys) + Math.max(...ys)) / 2);
    for (const n of ns) if (["left", "centre", "right"].includes(how)) n.x = v; else n.y = v;
  });
  const spread = (axis: "x" | "y") => edit(d => {
    const ns = d.nodes.filter(n => nodes.some(m => m.id === n.id)).sort((a, b) => a[axis] - b[axis]);
    if (ns.length < 3) return;
    const a = ns[0][axis], b = ns[ns.length - 1][axis];
    ns.forEach((n, i) => { n[axis] = snap(a + ((b - a) * i) / (ns.length - 1)); });
  });
  return (
    <div className="side-body">
      <h2 className="panel-title">{sel.length} selected</h2>
      {nodes.length > 1 && (
        <Section title="Line up the parts" id="many-align">
          <div className="segs wrap">
            <button type="button" className="seg" onClick={() => align("left")}>Left</button>
            <button type="button" className="seg" onClick={() => align("centre")}>Centre</button>
            <button type="button" className="seg" onClick={() => align("right")}>Right</button>
            <button type="button" className="seg" onClick={() => align("top")}>Top</button>
            <button type="button" className="seg" onClick={() => align("middle")}>Middle</button>
            <button type="button" className="seg" onClick={() => align("bottom")}>Bottom</button>
          </div>
          {nodes.length > 2 && (
            <div className="row">
              <button type="button" className="btn small" onClick={() => spread("x")}>Space evenly across</button>
              <button type="button" className="btn small" onClick={() => spread("y")}>Space evenly down</button>
            </div>
          )}
        </Section>
      )}
      {els.length === 2 && (
        <div className="row">
          <button type="button" className="btn" onClick={() => {
            const [a, b] = els.map(s => scene.geoms.get(s.id)!);
            const dx = b.cx - a.cx, dy = b.cy - a.cy;
            const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "b" : "t";
            let id: string | null = null;
            edit(d => { id = addLink(d, scene, els[0].id, side, els[1].id); });
            if (id) select([{ kind: "link", id }]);
          }}>Link these two</button>
        </div>
      )}
      <div className="danger-row">
        <button type="button" className="btn danger" onClick={deleteSelected}>Delete all {sel.length}</button>
      </div>
    </div>
  );
}
