"use client";

import { useEffect, useRef } from "react";

/*
 * Android back button: the newest open layer (modal, sheet, menu) closes first,
 * before the app navigates back or exits. Layers register while they are open.
 */
const layers: { current: () => void }[] = [];

export function useBackLayer(open: boolean, close: () => void) {
  const ref = useRef(close);
  useEffect(() => {
    ref.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const layer = { get current() { return ref.current; } };
    layers.push(layer);
    return () => {
      const i = layers.lastIndexOf(layer);
      if (i >= 0) layers.splice(i, 1);
    };
  }, [open]);
}

/** Closes the top layer; false when nothing was open. */
export function closeTopLayer() {
  const top = layers.at(-1);
  if (!top) return false;
  top.current();
  return true;
}
