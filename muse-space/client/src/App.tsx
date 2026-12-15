import { useEffect, useRef } from "react";
import { api } from "./api";
import { MARKUP } from "./markup";
import { initMathChat } from "./mathchat";
import "katex/dist/katex.min.css";
import "./mathchat.css";

// The page itself is the original math-chat.html (markup + logic ported in
// markup.ts / mathchat.ts); React only mounts it once and hands it the
// typed action client for generation and persistence.
export function App() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.init) return;
    el.dataset.init = "1";
    el.innerHTML = MARKUP;
    initMathChat(api);
  }, []);
  return <div ref={ref} className="mc-root" />;
}
