import { Fragment, useMemo, useState } from "react";
import type { Doc, Flow, Move, Step } from "../model/types";
import { slugId, uid } from "../model/ids";
import { nested } from "../render/geometry";
import { indexLinks, travelPath } from "../render/route";
import { cardIdOf, elementName } from "../render/resolve";
import { Area as AreaField, Check, Choice, ConfirmButton, MARKUP_HINT, NumberField, Section, Text } from "./fields";
import {
  KINDS, KIND_HINTS, KIND_NAMES, addPart, addWayBack, lightUp, litText, matchesMoves, menuNames, movesLight, newMove,
  partChoices, removeMove, removePart, setKind, shiftMove, stepSums, travelOrder, turnAround, type Ctx,
} from "./moves";
import { useScene } from "./scene";
import { edit, openMoveOf, setState, useStore } from "./store";

const editFlow = (fid: string, fn: (f: Flow) => void, key?: string) =>
  edit(d => { const f = d.flows.find(x => x.id === fid); if (f) fn(f as Flow); }, key);
const editStep = (fid: string, sid: string, fn: (s: Step) => void, key?: string) =>
  edit(d => { const s = d.flows.find(x => x.id === fid)?.steps.find(x => x.id === sid); if (s) fn(s as Step); }, key);

const newStep = (doc: Doc): Step => ({ id: uid("s", id => doc.flows.some(f => f.steps.some(s => s.id === id))), title: "New step", text: "", on: [], links: [], moves: [] });

// Offered for a step's detail rows until the walkthrough has labels of its own
const ROW_LABELS = ["Where", "Carried as", "Encrypted", "Changed here"];

export function FlowsPanel() {
  const doc = useStore(s => s.doc);
  const flowId = useStore(s => s.flow);
  const stepId = useStore(s => s.step);
  const flow = doc.flows.find(f => f.id === flowId) || null;

  const addFlow = () => {
    const id = slugId("flow" + (doc.flows.length + 1), x => doc.flows.some(f => f.id === x));
    const step = newStep(doc);
    edit(d => { d.flows.push({ id, name: "New flow", summary: "", steps: [step] }); });
    setState({ flow: id, step: step.id, pick: null });
  };

  return (
    <aside className="side flows" aria-label="Flows">
      <div className="side-body">
        <h2 className="panel-title">Flows</h2>
        <p className="muted">Each flow is one request or event the reader can follow, step by step.</p>
        {doc.flows.length ? (
          <ul className="flow-list">
            {doc.flows.map((f, i) => (
              <li key={f.id}>
                <button type="button" className="flow-btn" aria-pressed={f.id === flowId}
                  onClick={() => setState({ flow: f.id, step: f.steps[0]?.id || null, pick: null })}>
                  <span>{f.name || "Untitled flow"}</span><span className="pal-count">{f.steps.length}</span>
                </button>
                {f.id === flowId && (
                  <span className="mini">
                    <button type="button" aria-label="Move flow up" disabled={i === 0} onClick={() => edit(d => { const [x] = d.flows.splice(i, 1); d.flows.splice(i - 1, 0, x); })}>↑</button>
                    <button type="button" aria-label="Move flow down" disabled={i === doc.flows.length - 1} onClick={() => edit(d => { const [x] = d.flows.splice(i, 1); d.flows.splice(i + 1, 0, x); })}>↓</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="muted">No flows yet.</p>}
        <div className="row"><button type="button" className="btn" onClick={addFlow}>Add a flow</button></div>

        {flow && (
          <>
            <Section title="This flow" id="flow-meta">
              <Text label="Name" value={flow.name} onChange={v => editFlow(flow.id, f => { f.name = v; }, "fname-" + flow.id)} hint="The button readers press to pick it." />
              <AreaField label="Summary" value={flow.summary} rows={2} onChange={v => editFlow(flow.id, f => { f.summary = v; }, "fsum-" + flow.id)} />
              <div className="grid2">
                <Text label="Start button" value={flow.verb || ""} placeholder={doc.page.sendLabel} onChange={v => editFlow(flow.id, f => { if (v) f.verb = v; else delete f.verb; }, "fverb-" + flow.id)} />
                <Text label="After the end" value={flow.again || ""} placeholder={doc.page.againLabel} onChange={v => editFlow(flow.id, f => { if (v) f.again = v; else delete f.again; }, "fagain-" + flow.id)} />
              </div>
              <div className="row">
                <ConfirmButton label="Delete flow" ask={`Select again to delete its ${flow.steps.length} steps`} onConfirm={() => {
                  const rest = doc.flows.filter(f => f.id !== flow.id);
                  edit(d => { d.flows = d.flows.filter(f => f.id !== flow.id); });
                  setState({ flow: rest[0]?.id || null, step: rest[0]?.steps[0]?.id || null, pick: null });
                }} />
              </div>
            </Section>
            <h3 className="side-h">Steps</h3>
            <ol className="step-list">
              {flow.steps.map((s, i) => (
                <li key={s.id} className={s.id === stepId ? "cur" : undefined}>
                  <button type="button" className="step-btn" aria-current={s.id === stepId ? "step" : undefined}
                    onClick={() => setState({ step: s.id, pick: null })}>
                    <span className="n">{i + 1}</span><span>{s.title || "Untitled step"}</span>
                  </button>
                  {s.id === stepId && (
                    <span className="mini">
                      <button type="button" aria-label="Move step up" disabled={i === 0} onClick={() => editFlow(flow.id, f => { const [x] = f.steps.splice(i, 1); f.steps.splice(i - 1, 0, x); })}>↑</button>
                      <button type="button" aria-label="Move step down" disabled={i === flow.steps.length - 1} onClick={() => editFlow(flow.id, f => { const [x] = f.steps.splice(i, 1); f.steps.splice(i + 1, 0, x); })}>↓</button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
            <div className="row">
              <button type="button" className="btn small" onClick={() => {
                const s = newStep(doc);
                const at = flow.steps.findIndex(x => x.id === stepId);
                editFlow(flow.id, f => { f.steps.splice(at < 0 ? f.steps.length : at + 1, 0, s); });
                setState({ step: s.id, pick: null });
              }}>Add a step</button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

const seconds = (ms: number) => { const s = ms / 1000; return `${s} second${s === 1 ? "" : "s"}`; };

// A closed move: one line with its number, route and kind
function MoveLine({ doc, m, i, onOpen }: { doc: Doc; m: Move; i: number; onOpen: () => void }) {
  const order = travelOrder(m);
  const what = m.kind === "pause" ? `Pause, ${seconds(m.ms || 500)}` : order.length ? order.map(id => elementName(doc, id)).join(" → ") : "No route yet";
  return (
    <div className="move closed">
      <button type="button" className="move-line" aria-label={`Open move ${i + 1}: ${what}, ${KIND_NAMES[m.kind]}`} onClick={onOpen}>
        <span className="move-n">{i + 1}</span>
        <span className="ml-route">{what}</span>
        <span className="ml-kind">{KIND_NAMES[m.kind]}</span>
      </button>
    </div>
  );
}

function PartMenu({ doc, last, showHidden, onPick, onClose }: {
  doc: Doc; last: string | undefined; showHidden: boolean; onPick: (id: string) => void; onClose: () => void;
}) {
  const { linked, others } = partChoices(doc, last, showHidden);
  const names = useMemo(() => menuNames(doc), [doc]);
  const item = (id: string) => <li key={id}><button type="button" onClick={() => onPick(id)}>{names.get(id)}</button></li>;
  return (
    <div className="part-menu" onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      {last && (linked.length ? (
        <>
          <p className="pm-h">Linked to {names.get(last)}</p>
          <ul>{linked.map(item)}</ul>
        </>
      ) : <p className="pm-none">Nothing is linked to {names.get(last)}.</p>)}
      <p className="pm-h">{last ? "Other parts" : "Parts"}</p>
      <ul className="pm-rest">{others.map(item)}</ul>
    </div>
  );
}

export function StepPanel() {
  const doc = useStore(s => s.doc);
  const flowId = useStore(s => s.flow);
  const stepId = useStore(s => s.step);
  const pick = useStore(s => s.pick);
  const openAt = useStore(s => s.open);
  const [menuFor, setMenuFor] = useState("");
  const scene = useScene();
  const flow = doc.flows.find(f => f.id === flowId);
  const step = flow?.steps.find(s => s.id === stepId);
  const idx = flow && step ? flow.steps.indexOf(step) : -1;

  const ctx = useMemo<Ctx>(() => {
    const nodeIds = new Set(doc.nodes.map(n => n.id));
    return { links: indexLinks(doc.links), geomOf: id => scene.geoms.get(id), isNode: id => nodeIds.has(id) };
  }, [doc.nodes, doc.links, scene]);

  const gaps = useMemo(() => {
    if (!step) return [];
    return step.moves.map(m => {
      if (m.kind === "pause" || m.route.length < 2) return [];
      return travelPath(m.route, ctx.links, ctx.geomOf).gaps.filter(([a, b]) => {
        const ga = ctx.geomOf(a), gb = ctx.geomOf(b);
        return !(ga && gb && nested(ga, gb));
      });
    });
  }, [step, ctx]);
  const light = useMemo(() => (step ? movesLight(step, ctx) : null), [step, ctx]);

  if (!flow || !step) {
    return (
      <aside className="side inspector" aria-label="Step">
        <div className="side-body help">
          <h2 className="panel-title">Steps</h2>
          <p>Add a flow on the left, then give each step a title, the text readers see, and the route the dot takes on the map.</p>
        </div>
      </aside>
    );
  }

  const set = (fn: (s: Step) => void, key?: string) => editStep(flow.id, step.id, fn, key);
  const nodes = doc.nodes;
  const open = openMoveOf(openAt, step);
  const om: Move | undefined = step.moves[open];
  const pickingMove = pick?.kind === "route" && pick.step === step.id ? pick.move : -1;
  const lighting = pick?.kind === "light" && pick.step === step.id;
  const match = light ? matchesMoves(step, light) : null;
  const sums = stepSums(step);
  const travels = step.moves.some(m => m.kind !== "pause" && m.route.length > 1);
  const menuKey = step.id + ":" + open;
  const menuOpen = !!om && om.kind !== "pause" && menuFor === menuKey;

  // Opening a move stops any picking on the map
  const show = (i: number, pickRoute = false) => setState({
    open: { step: step.id, move: i },
    pick: pickRoute ? { kind: "route", flow: flow.id, step: step.id, move: i } : null,
  });
  const goTo = (j: number) => { const s = flow.steps[j]; if (s) setState({ step: s.id, pick: null }); };
  const addMove = () => {
    const n = step.moves.length;
    set(s => { s.moves.push(newMove(s)); });
    show(n, true);
  };

  const rows = step.details?.rows || [];
  const used = [...new Set(doc.flows.flatMap(f => f.steps.flatMap(s => (s.details?.rows || []).map(r => r[0]))).filter(Boolean))];
  const rowLabels = used.length ? used : ROW_LABELS;
  const cards = Object.keys(doc.cards);

  const openMove = (m: Move, i: number) => {
    const order = travelOrder(m);
    const picking = pickingMove === i;
    return (
      <div key={i} className="move open active">
        <div className="mhead">
          <span className="move-n">{i + 1}</span>
          <div className="grow">
            {m.kind === "pause" ? <p className="route-text strong">Pause</p> : order.length ? (
              <div className="rchips" aria-label={`Route of move ${i + 1}`}>
                {order.map((id, k) => (
                  <Fragment key={k}>
                    {k > 0 && <span className="rarrow" aria-hidden="true">→</span>}
                    <span className="rchip">
                      {elementName(doc, id)}
                      <button type="button" className="rx" aria-label={`Take ${elementName(doc, id)} out of the route`} title="Take out of the route"
                        onClick={() => set(s => { removePart(s, i, k, ctx); })}>×</button>
                    </span>
                  </Fragment>
                ))}
              </div>
            ) : <p className="muted-i rchips-empty">No route yet. Add the first part.</p>}
          </div>
        </div>
        <div className="mbody">
          {m.kind !== "pause" && (
            <>
              {gaps[i]?.map(([a, b]) => (
                <p key={a + b} className="warn">No link between {elementName(doc, a)} and {elementName(doc, b)}, so the dot cuts straight across.</p>
              ))}
              <div className="row">
                <button type="button" className={"btn small" + (menuOpen ? " on" : "")} aria-expanded={menuOpen} onClick={() => setMenuFor(menuOpen ? "" : menuKey)}>
                  + Add a part {menuOpen ? "▴" : "▾"}
                </button>
                {picking
                  ? <button type="button" className="btn small primary" onClick={() => setState({ pick: null })}>Done</button>
                  : <button type="button" className="btn small" onClick={() => show(i, true)}>Pick on the map</button>}
              </div>
              {menuOpen && (
                <PartMenu doc={doc} last={order[order.length - 1]} showHidden={!!step.showHidden}
                  onPick={id => set(s => { addPart(s, i, id, ctx); })} onClose={() => setMenuFor("")} />
              )}
            </>
          )}
          <div className="segs kind-segs" role="group" aria-label={`Kind of move ${i + 1}`}>
            {KINDS.map(k => (
              <button key={k} type="button" className="seg" aria-pressed={m.kind === k} onClick={() => {
                set(s => { setKind(s.moves[i], k); });
                if (k === "pause" && picking) setState({ pick: null });
              }}>{KIND_NAMES[k]}</button>
            ))}
          </div>
          <p className="hint kind-hint">{KIND_HINTS[m.kind]}</p>
          {m.kind === "pause" && (
            <NumberField short label="How long, in seconds" value={(m.ms || 500) / 1000} min={0.1} max={10} step={0.1}
              onChange={v => set(s => { s.moves[i].ms = Math.max(100, Math.min(10000, Math.round(v * 1000))); }, "ms-" + step.id + i)} />
          )}
          {(m.kind === "move" || m.kind === "burst") && (
            <Check label="Red dot, for something refused or failing" checked={!!m.red} onChange={v => set(s => { setFlag(s.moves[i], "red", v); })} />
          )}
          {m.kind === "burst" && (
            <>
              <NumberField short label="How many dots" value={m.count || 5} min={1} max={20} onChange={v => set(s => { s.moves[i].count = Math.max(1, Math.min(20, Math.round(v))); }, "cnt-" + step.id + i)} />
              <Check label="Dots come back red, as when requests are refused" checked={!!m.back} onChange={v => set(s => { setFlag(s.moves[i], "back", v); })} />
            </>
          )}
          <div className="row mact">
            <span className="mini">
              <button type="button" aria-label={`Play move ${i + 1} earlier`} title="Play earlier" disabled={i === 0}
                onClick={() => { set(s => { shiftMove(s, i, i - 1); }); show(i - 1); }}>↑</button>
              <button type="button" aria-label={`Play move ${i + 1} later`} title="Play later" disabled={i === step.moves.length - 1}
                onClick={() => { set(s => { shiftMove(s, i, i + 1); }); show(i + 1); }}>↓</button>
            </span>
            {m.kind === "move" && m.route.length > 1 && (
              <button type="button" className="btn small" onClick={() => set(s => { turnAround(s.moves[i]); })}>Turn around</button>
            )}
            <button type="button" className="btn small" aria-label={`Remove move ${i + 1}`}
              onClick={() => { set(s => { removeMove(s, i, ctx); }); show(Math.max(0, Math.min(i, step.moves.length - 2))); }}>Remove</button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <aside className="side inspector" aria-label="Step">
      <div className="side-body">
        <div className="step-head">
          <p className="count">Step {idx + 1} of {flow.steps.length}</p>
          <span className="grow" />
          <button type="button" className="btn small" disabled={idx === 0} onClick={() => goTo(idx - 1)}>‹ Back</button>
          <button type="button" className="btn small" disabled={idx === flow.steps.length - 1} onClick={() => goTo(idx + 1)}>Next ›</button>
        </div>
        <Text label="Title" value={step.title} focusName="step-title" onChange={v => set(s => { s.title = v; }, "stitle-" + step.id)} />
        <AreaField label="What happens" value={step.text} rows={4} onChange={v => set(s => { s.text = v; }, "stext-" + step.id)} hint={MARKUP_HINT} />

        <Section title="What moves" id="step-moves" sum={sums.moves}>
          {!step.moves.length && <p className="muted">Nothing moves in this step.</p>}
          {step.moves.length > 1 && <p className="muted">The moves play in this order, one after another. Select one to open it.</p>}
          {step.moves.map((m, i) => (i === open ? openMove(m, i) : <MoveLine key={i} doc={doc} m={m} i={i} onOpen={() => show(i)} />))}
          {!travels && (
            <Choice label="The dot rests on" value={step.at || ""} options={[{ value: "", name: "Where the last step left it" }, ...nodes.map(n => ({ value: n.id, name: elementName(doc, n.id) }))]}
              onChange={v => set(s => { if (v) s.at = v; else delete s.at; })} />
          )}
          <div className="row">
            <button type="button" className="btn small" onClick={addMove}>Add a move</button>
            {om?.kind === "move" && om.route.length > 1 && (
              <button type="button" className="btn small" onClick={() => { set(s => { addWayBack(s, open); }); show(open + 1); }}>Add the way back</button>
            )}
          </div>
          <Check label="Hide the dot in this step" checked={!!step.hideDot} onChange={v => set(s => { setFlag(s, "hideDot", v); })} />
        </Section>

        <Section title="Lit up in this step" id="step-light" sum={sums.lit}>
          <p className="muted lit-list">{litText(doc, step)}</p>
          {match === true && <p className="muted">Same as what moves.</p>}
          {match === false && <p className="muted"><strong>Different from what moves.</strong></p>}
          <div className="row">
            <button type="button" className={"btn small" + (lighting ? " primary" : "")} onClick={() => setState({ pick: lighting ? null : { kind: "light", flow: flow.id, step: step.id } })}>
              {lighting ? "Done" : "Choose on the map"}
            </button>
            {match === false && <button type="button" className="btn small" onClick={() => set(s => { lightUp(s, movesLight(s, ctx)); })}>Match what moves</button>}
          </div>
        </Section>

        <Section title={doc.page.detailsTitle || "Details"} id="step-details" open={false} sum={sums.details}>
          <p className="muted">Rows and a code block shown under the step, such as where the request is and what it looks like.</p>
          {rows.map((r, i) => (
            <div key={i} className="row tight">
              <input className="field narrow" list="row-labels" aria-label={`Row ${i + 1} label`} value={r[0]} onChange={e => set(s => { s.details!.rows[i][0] = e.target.value; }, "rl-" + step.id + i)} />
              <input className="field" aria-label={`Row ${i + 1} text`} value={r[1]} onChange={e => set(s => { s.details!.rows[i][1] = e.target.value; }, "rv-" + step.id + i)} />
              <button type="button" className="btn small" aria-label={`Remove row ${i + 1}`} onClick={() => set(s => { s.details!.rows.splice(i, 1); })}>Remove</button>
            </div>
          ))}
          <datalist id="row-labels">{rowLabels.map(l => <option key={l} value={l} />)}</datalist>
          <div className="row">
            <button type="button" className="btn small" onClick={() => set(s => {
              s.details ||= { rows: [] };
              const taken = new Set(s.details.rows.map(r => r[0]));
              s.details.rows.push([rowLabels.find(l => !taken.has(l)) || "", ""]);
            })}>Add a row</button>
          </div>
          <AreaField label="Code block" mono rows={4} value={step.details?.code || ""}
            onChange={v => set(s => { s.details ||= { rows: [] }; if (v) s.details.code = v; else delete s.details.code; }, "code-" + step.id)}
            hint="Shown exactly as typed, such as an HTTP request or a SQL query." />
        </Section>

        <Section title="Note under the step" id="step-callout" open={false} sum={sums.note}>
          <Text label="Label" value={step.callout?.label || ""} placeholder="Such as: Known issue" onChange={v => set(s => { s.callout ||= { label: "", text: "" }; s.callout.label = v; if (!s.callout.label && !s.callout.text) delete s.callout; }, "col-" + step.id)} />
          <AreaField label="Text" rows={2} value={step.callout?.text || ""} onChange={v => set(s => { s.callout ||= { label: "", text: "" }; s.callout.text = v; if (!s.callout.label && !s.callout.text) delete s.callout; }, "cot-" + step.id)} />
        </Section>

        <Section title="Changes to the map in this step" id="step-state" open={false} sum={sums.changes}>
          <p className="muted">For stories where something fails or stands in for something else.</p>
          <span className="fld-lbl">Parts shown as failed</span>
          <div className="chips">
            {nodes.map(n => {
              const on = !!step.down?.includes(n.id);
              return (
                <button key={n.id} type="button" className="chip" aria-pressed={on}
                  onClick={() => set(s => { const d = new Set(s.down || []); if (on) d.delete(n.id); else d.add(n.id); if (d.size) s.down = [...d]; else delete s.down; })}>
                  {elementName(doc, n.id)}
                </button>
              );
            })}
          </div>
          <Choice label="Rename a part for this step" value="" options={[{ value: "", name: "Choose a part" }, ...nodes.filter(n => !step.relabel?.[n.id]).map(n => ({ value: n.id, name: elementName(doc, n.id) }))]}
            onChange={v => { if (v) set(s => { s.relabel ||= {}; s.relabel[v] = [...doc.nodes.find(n => n.id === v)!.label]; }); }} />
          {Object.entries(step.relabel || {}).map(([id, ls]) => {
            const n = doc.nodes.find(x => x.id === id);
            if (!n) return null;
            return (
              <div key={id} className="boxed">
                <p className="muted">{n.label.join(" ")} reads, in this step:</p>
                {n.label.map((orig, i) => (
                  <input key={i} className="field" aria-label={`Line ${i + 1}`} placeholder={orig} value={ls[i] ?? ""} onChange={e => set(s => { s.relabel![id][i] = e.target.value; }, `rel-${step.id}-${id}-${i}`)} />
                ))}
                <button type="button" className="btn small" onClick={() => set(s => { delete s.relabel![id]; if (!Object.keys(s.relabel!).length) delete s.relabel; })}>Keep its own name</button>
              </div>
            );
          })}
          <Choice label="Show another card for a part" value="" options={[{ value: "", name: "Choose a part" }, ...nodes.filter(n => !step.swapCard?.[n.id]).map(n => ({ value: n.id, name: elementName(doc, n.id) }))]}
            onChange={v => { if (v) set(s => { s.swapCard ||= {}; s.swapCard[v] = cards.find(c => c !== cardIdOf(doc.nodes.find(n => n.id === v)!)) || ""; }); }}
            hint="Such as a phone that stands for a bot in this story. Write the other card on the Page tab." />
          {Object.entries(step.swapCard || {}).map(([id, card]) => (
            <div key={id} className="row tight">
              <span className="muted">{elementName(doc, id)} shows</span>
              <select className="field" aria-label="Card to show" value={card} onChange={e => set(s => { s.swapCard![id] = e.target.value; })}>
                {cards.map(c => <option key={c} value={c}>{doc.cards[c].name || c}</option>)}
              </select>
              <button type="button" className="btn small" onClick={() => set(s => { delete s.swapCard![id]; if (!Object.keys(s.swapCard!).length) delete s.swapCard; })}>Remove</button>
            </div>
          ))}
          <Check label="Show the hidden links" checked={!!step.showHidden} onChange={v => set(s => { setFlag(s, "showHidden", v); })} />
        </Section>

        <div className="row step-nav">
          <button type="button" className="btn small" onClick={() => {
            const copy: Step = JSON.parse(JSON.stringify(step));
            copy.id = newStep(doc).id;
            editFlow(flow.id, f => { f.steps.splice(idx + 1, 0, copy); });
            setState({ step: copy.id, pick: null });
          }}>Make a copy</button>
          <button type="button" className="btn small danger" onClick={() => {
            const next = flow.steps[idx + 1] || flow.steps[idx - 1];
            editFlow(flow.id, f => { f.steps.splice(idx, 1); });
            setState({ step: next?.id || null, pick: null });
          }}>Delete step</button>
        </div>
      </div>
    </aside>
  );
}

function setFlag<T extends object>(o: T, k: keyof T, v: boolean) {
  if (v) (o as Record<string, unknown>)[k as string] = true;
  else delete (o as Record<string, unknown>)[k as string];
}
