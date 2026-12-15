import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { setState, useStore } from "./store";

let fieldN = 0;
const useId = (prefix: string) => {
  const r = useRef<string>("");
  if (!r.current) r.current = `${prefix}-${++fieldN}`;
  return r.current;
};

// Puts the cursor in a field when something asks for it, such as a double-click on a part
function useFocusRequest(name: string | undefined, ref: React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>) {
  const focus = useStore(s => s.focus);
  useEffect(() => {
    if (!name || focus !== name || !ref.current) return;
    ref.current.focus();
    ref.current.select();
    setState({ focus: null });
  }, [focus, name, ref]);
}

export function Text({ label, value, onChange, hint, focusName, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; focusName?: string; placeholder?: string;
}) {
  const id = useId("f");
  const ref = useRef<HTMLInputElement>(null);
  useFocusRequest(focusName, ref);
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={ref} className="field" value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Area({ label, value, onChange, hint, focusName, rows = 3, mono, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; focusName?: string; rows?: number; mono?: boolean; placeholder?: string;
}) {
  const id = useId("a");
  const ref = useRef<HTMLTextAreaElement>(null);
  useFocusRequest(focusName, ref);
  // Grow with the text, so nothing hides behind a scrollbar
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(420, el.scrollHeight + 4) + "px";
  }, [value]);
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} ref={ref} className={"field" + (mono ? " mono" : "")} rows={rows} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: ReactNode }) {
  return (
    <div className="fld">
      <label className="check">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
        <span>{label}</span>
      </label>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, onChange, hint }: {
  label: string; value: T; options: { value: T; name: string }[]; onChange: (v: T) => void; hint?: ReactNode;
}) {
  const id = useId("c");
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="field" value={value} onChange={e => onChange(e.target.value as T)}>
        {options.map(o => <option key={o.value} value={o.value}>{o.name}</option>)}
      </select>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function Segments<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; name: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="fld">
      <span className="fld-lbl">{label}</span>
      <div className="segs" role="group" aria-label={label}>
        {options.map(o => (
          <button key={o.value} type="button" className="seg" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.name}</button>
        ))}
      </div>
    </div>
  );
}

export function NumberField({ label, value, onChange, min, max, step = 1, short }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; short?: boolean;
}) {
  const id = useId("n");
  const [text, setText] = useState(String(value));
  const typing = useRef(false);
  // Leave the text alone while someone types, so "0." can become "0.9"
  useEffect(() => { if (!typing.current) setText(String(value)); }, [value]);
  return (
    <div className={"fld num" + (short ? " short" : "")}>
      <label htmlFor={id}>{label}</label>
      <input id={id} className="field" type="number" value={text} min={min} max={max} step={step}
        onFocus={() => { typing.current = true; }}
        onBlur={() => { typing.current = false; setText(String(value)); }}
        onChange={e => { setText(e.target.value); const v = parseFloat(e.target.value); if (isFinite(v)) onChange(v); }} />
    </div>
  );
}

export function Section({ title, children, open = true, id, sum }: { title: string; children: ReactNode; open?: boolean; id?: string; sum?: string }) {
  const [isOpen, setOpen] = useState(() => {
    if (!id) return open;
    try { const v = localStorage.getItem("wb.sec." + id); return v === null ? open : v === "1"; } catch { return open; }
  });
  const toggle = () => {
    setOpen(!isOpen);
    if (id) try { localStorage.setItem("wb.sec." + id, isOpen ? "0" : "1"); } catch { /* storage blocked */ }
  };
  return (
    <section className="sec">
      <h3>
        <button type="button" className="sec-btn" aria-expanded={isOpen} onClick={toggle}>
          <span className="sec-t">{title}</span>
          {sum && !isOpen && <span className="sum">{sum}</span>}
        </button>
      </h3>
      {isOpen && <div className="sec-body">{children}</div>}
    </section>
  );
}

export const MARKUP_HINT = <>Write <code>`code`</code>, <code>**bold**</code> and <code>[a link](https://…)</code>. A blank line starts a new paragraph.</>;

// A delete button that asks once more in place, since claude.ai pages can't show confirm()
export function ConfirmButton({ label, ask, onConfirm, className = "btn small danger" }: { label: string; ask: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={className + (armed ? " armed" : "")} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? ask : label}
    </button>
  );
}
