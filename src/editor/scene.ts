import { useMemo } from "react";
import type { Doc } from "../model/types";
import { buildScene, type Scene } from "../render/svg";
import { measure } from "./assets";
import { useStore } from "./store";

let last: { doc: Doc; tick: number; scene: Scene } | null = null;

export function sceneOf(doc: Doc, tick: number): Scene {
  if (last && last.doc === doc && last.tick === tick) return last.scene;
  const scene = buildScene(doc, measure);
  last = { doc, tick, scene };
  return scene;
}

export function useScene(): Scene {
  const doc = useStore(s => s.doc);
  const tick = useStore(s => s.fontTick);
  return useMemo(() => sceneOf(doc, tick), [doc, tick]);
}
