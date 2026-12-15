import { createRoot } from "react-dom/client";
import { App } from "./editor/App";
import { Crash } from "./editor/Crash";
import { getState, setState } from "./editor/store";
import { MAP_CSS, TOKENS_CSS } from "./viewer/styles";
import "./editor/editor.css";

// The page's colours and map styles, shared with the exported walkthrough
const style = document.createElement("style");
style.textContent = TOKENS_CSS + MAP_CSS;
document.head.prepend(style);

// The end-to-end tests read and set the editor's state through this, in development only
if (import.meta.env.DEV) (window as unknown as { __wb: unknown }).__wb = { getState, setState };

createRoot(document.getElementById("root")!).render(<Crash><App /></Crash>);
