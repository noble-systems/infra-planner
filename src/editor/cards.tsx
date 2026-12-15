import { useMemo, useState } from "react";
import type { Area, Basic, Card, MapNode } from "../model/types";
import { uid } from "../model/ids";
import { webUrl } from "../model/richtext";
import { LIBRARY_BASICS, entry } from "../library";
import { basicFor, basicKeyOfCard, cardIdOf, defaultBasicKey, defaultCard, elementName, isArea } from "../render/resolve";
import { Area as AreaField, Choice, MARKUP_HINT, Text } from "./fields";
import { edit, useStore } from "./store";

type El = MapNode | Area;

// The card to start from before anyone has written one
const newCard = (el: El | null): Card => (el ? defaultCard(el) : { name: "", kind: "", what: "" });

// Writes one field of a card, creating the card the first time
function setCardField(cardId: string, el: El | null, field: keyof Card, value: string) {
  edit(d => {
    if (!d.cards[cardId]) d.cards[cardId] = newCard(el);
    const card = d.cards[cardId];
    card[field] = value;
    if ((field === "here" || field === "note") && !value) delete card[field];
  }, `card-${cardId}-${field}`);
}

export function CardFields({ cardId, el }: { cardId: string; el: El | null }) {
  const doc = useStore(s => s.doc);
  const card: Card = doc.cards[cardId] || newCard(el);
  const set = (f: keyof Card) => (v: string) => setCardField(cardId, el, f, v);
  return (
    <>
      <Text label="Name" value={card.name} onChange={set("name")} hint="The card's title. The parts list uses it too." />
      <Text label="Kind" value={card.kind} onChange={set("kind")} hint="The small line above the name, such as Database or Front door." />
      <AreaField label="What it does" value={card.what} onChange={set("what")} hint={MARKUP_HINT} />
      <AreaField label="More detail" value={card.here || ""} onChange={set("here")} rows={2} placeholder="Optional second paragraph" />
      <AreaField label="Side note" value={card.note || ""} onChange={set("note")} rows={2} placeholder="Optional, shown in grey under the rest" />
    </>
  );
}

// Lets parts that are copies of each other, such as two API tasks, share one card
export function CardSharing({ el }: { el: El }) {
  const doc = useStore(s => s.doc);
  const own = cardIdOf(el);
  const options = useMemo(() => {
    const seen = new Set<string>();
    const out: { value: string; name: string }[] = [{ value: el.id, name: "Its own card" }];
    for (const e of [...doc.nodes, ...doc.areas]) {
      const c = cardIdOf(e);
      if (e.id === el.id || seen.has(c) || c === el.id) continue;
      seen.add(c);
      out.push({ value: c, name: `The card of ${doc.cards[c]?.name || elementName(doc, e.id)}` });
    }
    for (const c of Object.keys(doc.cards)) {
      if (seen.has(c) || c === el.id || [...doc.nodes, ...doc.areas].some(e => cardIdOf(e) === c)) continue;
      out.push({ value: c, name: `The card "${doc.cards[c].name}"` });
    }
    return out;
  }, [doc, el.id]);
  return (
    <Choice label="Card shown" value={own} options={options}
      hint="Parts that are copies of each other can share one card."
      onChange={v => edit(d => {
        const t = (isArea(el) ? d.areas : d.nodes).find(x => x.id === el.id) as El;
        if (v === el.id) delete t.card; else t.card = v;
      })} />
  );
}

export function ExplainerEditor({ cardId, el }: { cardId: string; el: El | null }) {
  const doc = useStore(s => s.doc);
  const [choosing, setChoosing] = useState(false);
  const [q, setQ] = useState("");
  const key = basicKeyOfCard(doc, cardId);
  const b = basicFor(doc, key);
  const own = !!(key && doc.basics[key]);
  const lib = !!(key && LIBRARY_BASICS[key]);
  const fallback = el ? defaultBasicKey(el) : null;

  const setKey = (k: string | null | undefined) => edit(d => {
    if (!d.cards[cardId]) d.cards[cardId] = newCard(el);
    if (k === undefined) delete d.cards[cardId].basic; else d.cards[cardId].basic = k;
  });
  const setField = (f: keyof Basic) => (v: string) => edit(d => {
    if (!key) return;
    if (!d.basics[key]) d.basics[key] = { ...(LIBRARY_BASICS[key] || { q: "", a: "" }) };
    d.basics[key][f] = v;
  }, `basic-${key}-${f}`);

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = Object.entries({ ...LIBRARY_BASICS, ...doc.basics });
    return (t ? all.filter(([k, v]) => v.q.toLowerCase().includes(t) || k.includes(t)) : all).slice(0, 40);
  }, [q, doc.basics]);

  if (choosing) {
    return (
      <div className="chooser">
        <input type="search" className="field" placeholder="Search the explainers" value={q} onChange={e => setQ(e.target.value)} autoFocus aria-label="Search the explainers" />
        <ul className="choose-list">
          {matches.map(([k, v]) => (
            <li key={k}><button type="button" onClick={() => { setKey(k === fallback ? undefined : k); setChoosing(false); }}>{v.q}</button></li>
          ))}
        </ul>
        <div className="row">
          <button type="button" className="btn small" onClick={() => {
            const k = uid("x", s => !!doc.basics[s] || !!LIBRARY_BASICS[s]);
            edit(d => {
              d.basics[k] = { q: `What is ${d.cards[cardId]?.name || (el ? el.label.join(" ") : "this")}?`, a: "" };
              if (!d.cards[cardId]) d.cards[cardId] = newCard(el);
              d.cards[cardId].basic = k;
            });
            setChoosing(false);
          }}>Write a new one</button>
          <button type="button" className="btn small" onClick={() => setChoosing(false)}>Cancel</button>
        </div>
      </div>
    );
  }

  if (!b) {
    return (
      <div>
        <p className="muted">{key === null || !fallback ? "No ? for this part." : "The library has no explainer for this icon yet."}</p>
        <div className="row">
          <button type="button" className="btn small" onClick={() => setChoosing(true)}>Choose or write one</button>
          {key === null && fallback && basicFor(doc, fallback) && <button type="button" className="btn small" onClick={() => setKey(undefined)}>Use the one for its icon</button>}
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="muted">
        {own ? (lib ? "Edited for this walkthrough. The library's version stays as it was." : "Written for this walkthrough.") : "From the library. Edit it to change it for this walkthrough only."}
      </p>
      <Text label="Question" value={b.q} onChange={setField("q")} />
      <AreaField label="Answer" value={b.a} onChange={setField("a")} hint={MARKUP_HINT} rows={4} />
      <Text label="Link for more" value={b.more || ""} onChange={setField("more")} placeholder="https://docs.aws.amazon.com/…"
        hint={b.more && !webUrl(b.more) ? "The page only shows links that start with https://." : undefined} />
      {b.more && !/docs\.aws\.amazon\.com|aws\.amazon\.com/.test(b.more) && (
        <Text label="Link text" value={b.src || ""} onChange={setField("src")} placeholder="More in the AWS docs" hint="Say whose docs the link goes to when they aren't AWS's." />
      )}
      <div className="row">
        <button type="button" className="btn small" onClick={() => setChoosing(true)}>Use a different one</button>
        {own && lib && <button type="button" className="btn small" onClick={() => edit(d => { delete d.basics[key!]; })}>Go back to the library's</button>}
        <button type="button" className="btn small" onClick={() => setKey(null)}>Don't show a ?</button>
      </div>
    </div>
  );
}

export function iconName(key: string) {
  return entry(key)?.name || key;
}
