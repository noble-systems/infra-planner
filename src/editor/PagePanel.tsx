import { useState } from "react";
import type { Doc, PageText } from "../model/types";
import { uid } from "../model/ids";
import { LIBRARY_BASICS } from "../library";
import { autoGroups, inPartsList } from "../render/compile";
import { cardIdOf, cardOf, elementName } from "../render/resolve";
import { CardFields, ExplainerEditor } from "./cards";
import { Area as AreaField, MARKUP_HINT, Section, Text } from "./fields";
import { edit, useStore } from "./store";

const setPage = (k: keyof PageText) => (v: string) => edit(d => { d.page[k] = v; }, "page-" + k);

// The page's automatic groups, as a starting point for groups of your own
function startingGroups(doc: Doc): Doc["groups"] {
  const taken = new Set<string>();
  return autoGroups(doc, k => inPartsList(doc, k)).map(g => {
    const id = uid("g", s => taken.has(s));
    taken.add(id);
    return { id, name: g.name, cards: g.keys };
  });
}

export function PagePanel() {
  const doc = useStore(s => s.doc);
  const P = doc.page;
  const [openCard, setOpenCard] = useState<string | null>(null);
  const used = new Set([...doc.nodes, ...doc.areas].map(cardIdOf));
  const extra = Object.keys(doc.cards).filter(k => !used.has(k));
  const allCards = [...new Set([...[...doc.nodes, ...doc.areas].map(cardIdOf), ...Object.keys(doc.cards)])];
  const nameOf = (k: string) => {
    const el = [...doc.nodes, ...doc.areas].find(e => cardIdOf(e) === k);
    return doc.cards[k]?.name || (el ? cardOf(doc, el).name : k);
  };
  const grouped = new Set(doc.groups.flatMap(g => g.cards));

  return (
    <div className="page-editor">
      <div className="page-col">
        <h2 className="panel-title">Page</h2>
        <p className="muted">The text around the map. A field that says Optional can be left empty to leave it off the page.</p>

        <Section title="Top of the page" id="page-top">
          <Text label="Small line above the title" value={P.eyebrow} onChange={setPage("eyebrow")} placeholder="Optional. Such as: Acme · proposed production on AWS" />
          <Text label="Title" value={doc.title} onChange={v => edit(d => { d.title = v; }, "title")} />
          <AreaField label="Introduction" value={P.intro} onChange={setPage("intro")} rows={4} hint={MARKUP_HINT} placeholder="Optional" />
        </Section>

        <Section title="Around the map" id="page-map">
          <AreaField label="Caption under the map" value={P.caption} onChange={setPage("caption")} rows={2} placeholder="Optional" />
          <div className="grid2">
            <Text label="Legend: solid line" value={P.legendSolid} onChange={setPage("legendSolid")} />
            <Text label="Legend: dashed line" value={P.legendDashed} onChange={setPage("legendDashed")} />
            <Text label="Legend: the dot" value={P.legendDot} onChange={setPage("legendDot")} />
            <Text label="Legend: the ?" value={P.legendQ} onChange={setPage("legendQ")} />
          </div>
          <p className="hint">The page only shows the legend lines the map uses.</p>
        </Section>

        <Section title="The step panel" id="page-player">
          <div className="grid2">
            <Text label="Start button" value={P.sendLabel} onChange={setPage("sendLabel")} />
            <Text label="Button after the last step" value={P.againLabel} onChange={setPage("againLabel")} />
          </div>
          <Text label="Heading over a step's details" value={P.detailsTitle} onChange={setPage("detailsTitle")} />
          <Text label="Small print under the details" value={P.detailsNote} onChange={setPage("detailsNote")} placeholder="Optional" />
          <div className="grid2">
            <Text label="Card button back from the ?" value={P.backLabel} onChange={setPage("backLabel")} />
            <Text label="Link text under an explainer" value={P.docsLabel} onChange={setPage("docsLabel")} />
          </div>
        </Section>

        <Section title="Parts list" id="page-parts">
          <Text label="Heading" value={P.partsTitle} onChange={setPage("partsTitle")} />
          <AreaField label="Introduction" value={P.partsIntro} onChange={setPage("partsIntro")} rows={2} placeholder="Optional" />
          {!doc.groups.length ? (
            <div className="boxed">
              <p className="muted">Parts are grouped by kind of service for now.</p>
              <button type="button" className="btn small" onClick={() => edit(d => { d.groups = startingGroups(d as Doc); })}>Arrange the groups myself</button>
            </div>
          ) : (
            <>
              {doc.groups.map((g, gi) => (
                <div key={g.id} className="boxed group">
                  <div className="row tight">
                    <input className="field" aria-label={`Group ${gi + 1} name`} value={g.name} onChange={e => edit(d => { d.groups[gi].name = e.target.value; }, "gname-" + g.id)} />
                    <span className="mini">
                      <button type="button" aria-label="Move group up" disabled={gi === 0} onClick={() => edit(d => { const [x] = d.groups.splice(gi, 1); d.groups.splice(gi - 1, 0, x); })}>↑</button>
                      <button type="button" aria-label="Move group down" disabled={gi === doc.groups.length - 1} onClick={() => edit(d => { const [x] = d.groups.splice(gi, 1); d.groups.splice(gi + 1, 0, x); })}>↓</button>
                    </span>
                  </div>
                  <ol className="group-cards">
                    {g.cards.map((k, ci) => (
                      <li key={k}>
                        <span>{nameOf(k)}</span>
                        <span className="mini">
                          <button type="button" aria-label="Move up" disabled={ci === 0} onClick={() => edit(d => { const c = d.groups[gi].cards; [c[ci - 1], c[ci]] = [c[ci], c[ci - 1]]; })}>↑</button>
                          <button type="button" aria-label="Move down" disabled={ci === g.cards.length - 1} onClick={() => edit(d => { const c = d.groups[gi].cards; [c[ci + 1], c[ci]] = [c[ci], c[ci + 1]]; })}>↓</button>
                          <button type="button" aria-label={`Take ${nameOf(k)} out of the group`} onClick={() => edit(d => { d.groups[gi].cards.splice(ci, 1); })}>×</button>
                        </span>
                      </li>
                    ))}
                  </ol>
                  <div className="row tight">
                    <select className="field" aria-label="Add a part to this group" value="" onChange={e => { const v = e.target.value; if (v) edit(d => { d.groups[gi].cards.push(v); }); }}>
                      <option value="">Add a part</option>
                      {allCards.filter(k => !grouped.has(k)).map(k => <option key={k} value={k}>{nameOf(k)}</option>)}
                    </select>
                    <button type="button" className="btn small danger" onClick={() => edit(d => { d.groups.splice(gi, 1); })}>Delete group</button>
                  </div>
                </div>
              ))}
              <div className="row">
                <button type="button" className="btn small" onClick={() => edit(d => { d.groups.push({ id: uid("g", id => d.groups.some(x => x.id === id)), name: "New group", cards: [] }); })}>Add a group</button>
                <button type="button" className="btn small" onClick={() => edit(d => { d.groups = []; })}>Group them automatically again</button>
              </div>
              {allCards.some(k => !grouped.has(k)) && (
                <p className="hint">Not in any group, so not in the list: {allCards.filter(k => !grouped.has(k)).map(nameOf).join(", ")}.</p>
              )}
            </>
          )}
        </Section>

        <Section title="Cards that aren't on the map" id="page-extra">
          <p className="muted">For things worth explaining that the map doesn't draw, such as security groups, or a card a step shows in place of another.</p>
          {extra.map(k => (
            <div key={k} className="boxed">
              <div className="row tight">
                <strong className="grow">{doc.cards[k].name || "Untitled card"}</strong>
                <button type="button" className="btn small" onClick={() => setOpenCard(openCard === k ? null : k)}>{openCard === k ? "Close" : "Edit"}</button>
                <button type="button" className="btn small danger" onClick={() => edit(d => {
                  delete d.cards[k];
                  for (const g of d.groups) g.cards = g.cards.filter(x => x !== k);
                  for (const f of d.flows) for (const s of f.steps) for (const [n, c] of Object.entries(s.swapCard || {})) if (c === k) delete s.swapCard![n];
                })}>Delete</button>
              </div>
              {openCard === k && (
                <>
                  <CardFields cardId={k} el={null} />
                  <h4 className="sub-h">The ? explainer</h4>
                  <ExplainerEditor cardId={k} el={null} />
                </>
              )}
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn small" onClick={() => {
              const id = uid("k", s => !!doc.cards[s] || [...doc.nodes, ...doc.areas].some(e => e.id === s));
              edit(d => { d.cards[id] = { name: "New card", kind: "", what: "", basic: null }; if (d.groups.length) d.groups[d.groups.length - 1].cards.push(id); });
              setOpenCard(id);
            }}>Add a card</button>
          </div>
        </Section>

        <Section title="Explainers written for this walkthrough" id="page-basics" open={false}>
          {Object.keys(doc.basics).length ? (
            <ul className="plain">
              {Object.entries(doc.basics).map(([k, b]) => (
                <li key={k}>
                  <strong>{b.q}</strong> <span className="muted">{LIBRARY_BASICS[k] ? "(edited from the library)" : "(written here)"}</span>
                  <span className="muted"> Used by: {[...doc.nodes, ...doc.areas].filter(e => {
                    const c = doc.cards[cardIdOf(e)];
                    return c ? c.basic === k : false;
                  }).map(e => elementName(doc, e.id)).join(", ") || "parts whose icon uses it"}</span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">None yet. Every ? on the map uses the library's explainers. Edit one from a part's panel on the Map tab.</p>}
        </Section>

        <Section title="Bottom of the page" id="page-foot">
          <AreaField label="Footer" value={P.footer} onChange={setPage("footer")} rows={4} hint={MARKUP_HINT} placeholder="Optional" />
        </Section>
      </div>
    </div>
  );
}
