/* Bencho Card swap, adapted from https://bencho.dev/r/card-swap.json.
   Copyright (c) 2026 Lorenzo Cabra. MIT: /licenses/bencho-card-swap.txt.
   Original perspective, slot order and drag/settle algorithm; blog-provided cards,
   accessible forward/back navigation, static fallback and no autoplay. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createRoot } from "react-dom/client";

/* ══ Card swap ════════════════════════════════════════════
   A stack of photo cards in depth, each a step further back and up
   to the right, slanted. Press the front card, or drag and fling it,
   and it goes straight to the back while the rest step forward.

   ── A CARD IS ITS SLOT ──────────────────────────────────
   The order is the only state: which card is in front, which is
   behind it. A slot is a fixed transform, so moving a card is
   changing its slot and letting the transition carry it — the card
   sent back takes the back slot's paint order AT ONCE and travels
   there behind the others. That needs the paint order to be the
   z-index and not the depth, so the stage is flat (no preserve-3d)
   and the perspective sits on the stage itself, aimed at the
   block's middle as it was when it sat on .csw. */

const STEP_X = 34;
const STEP_Y = 26;
const STEP_Z = 70;

type Card = { id: string; title: string; src: string; alt: string; role: string };

const slot = (k: number) =>
  `translate3d(${k * STEP_X}px, ${-k * STEP_Y}px, ${-k * STEP_Z}px) skewY(6deg)`;

function CardSwap({ cards }: { cards: Card[] }) {
  const [order, setOrder] = useState(cards.map((c) => c.id));
  const els = useRef<Record<string, HTMLButtonElement | null>>({});
  const st = useRef({ drag: null as null | { pid: number; x: number; y: number; dx: number; dy: number; t: number } });
  const reduced = useRef(window.matchMedia("(prefers-reduced-motion: reduce)"));

  /* send the front card to the back: it takes the back slot now, from
     wherever it is — the front slot, or where a drag left it */
  /* every card goes back to its slot: no drag survives a swap, so a
     card can never be left holding where a hand once put it */
  const settle = () => {
    for (const el of Object.values(els.current)) if (el) { el.style.transition = ""; el.style.transform = ""; }
  };

  const swap = (back = false) => {
    unhook.current();
    st.current.drag = null;
    settle();
    setOrder((o) => back ? [o[o.length - 1], ...o.slice(0, -1)] : [...o.slice(1), o[0]]);
  };

  /* ── the drag ────────────────────────────────────────────
     Only the card that was grabbed moves, and the window hears the
     gesture, so it cannot be lost off the edge of the block or picked
     up by a card the pointer passes over. The rubber band and clipping
     keep the drag within the area reserved for the deck. */
  const unhook = useRef(() => {});
  useEffect(() => () => unhook.current(), []);
  const grab = (e: ReactPointerEvent<HTMLButtonElement>, front: boolean) => {
    const s = st.current;
    if (!front || s.drag || e.button !== 0 || !e.isPrimary) return;
    // Keep keyboard focus in the consistently available arrow controls; if script
    // or a keyboard ever focused the card, transfer it before moving it back.
    e.preventDefault();
    const el = e.currentTarget;
    s.drag = { pid: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, t: performance.now() };
    el.style.transition = "none";
    const rub = (d: number) => 160 * Math.tanh(d / 160);
    const mine = (ev: PointerEvent) => !!s.drag && ev.pointerId === s.drag.pid;
    const mv = (ev: PointerEvent) => {
      if (!mine(ev) || !s.drag) return;
      const d = s.drag;
      d.dx = ev.clientX - d.x;
      d.dy = ev.clientY - d.y;
      if (reduced.current.matches) return;
      const x = rub(d.dx), y = rub(d.dy);
      el.style.transform = `${slot(0)} translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(x * 0.05).toFixed(2)}deg)`;
    };
    const up = (ev: PointerEvent) => {
      if (!mine(ev) || !s.drag) return;
      const d = s.drag;
      s.drag = null;
      unhook.current();
      const far = Math.hypot(d.dx, d.dy);
      const quick = far / Math.max(1, performance.now() - d.t) > 0.6;
      /* a press, or a drag far or quick enough: to the back */
      const horizontal = ev.pointerType === "mouse" || Math.abs(d.dx) >= Math.abs(d.dy);
      if (ev.type !== "pointercancel" && (far < 6 || (horizontal && (far > 70 || (quick && far > 24))))) {
        advanceFromCard();
        return;
      }
      /* not far enough: it springs back into the front slot */
      settle();
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    unhook.current = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      unhook.current = () => {};
    };
  };

  const current = cards.find((c) => c.id === order[0])!;
  const next = useRef<HTMLButtonElement>(null);
  const advanceFromCard = () => { if (document.activeElement === els.current[current.id]) next.current?.focus(); swap(); };

  return (
    <div className="field-deck-live">
      <div className="csw" role="group" aria-label="代表项目封面" aria-describedby="field-deck-help">
        <div className="csw-stage">
          {cards.map((c) => {
            const k = order.indexOf(c.id);
            const front = k === 0;
            return (
              <button type="button"
                key={c.id}
                ref={(el) => { els.current[c.id] = el; }}
                className="csw-card"
                data-front={front || undefined}
                aria-hidden={!front || undefined}
                aria-label={`翻到下一张项目卡；当前为${c.title}`}
                tabIndex={front ? 0 : -1}
                style={{ zIndex: cards.length - k, ["--t" as string]: slot(k) }}
                onPointerDown={(e) => grab(e, front)}
                onClick={(e) => { if (front && e.detail === 0) advanceFromCard(); }}
              >
                <img className="csw-photo" src={c.src} alt={c.alt} draggable={false} />
              </button>
            );
          })}
        </div>
        <small className="csw-caption">概念插画，非比赛实录</small>
      </div>
      <div className="field-deck-meta">
        <div className="field-deck-current" aria-live="polite" aria-atomic="true">
          <span className="field-deck-count">{String(cards.indexOf(current) + 1).padStart(2, "0")} / {String(cards.length).padStart(2, "0")}</span>
          <h3>{current.title}</h3>
          <p>{current.role}</p>
        </div>
        <a className="text-link field-deck-open" href={current.id}>打开档案 <svg className="field-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><path d="M6 18 18 6M8 6h10v10" /></svg></a>
        <div className="field-deck-controls" role="group" aria-label="翻看项目卡片">
          <button type="button" aria-label="上一张项目卡" onClick={() => swap(true)}>←</button>
          <button type="button" ref={next} aria-label="下一张项目卡" onClick={() => swap()}>→</button>
        </div>
        <p id="field-deck-help">点击或横划封面翻卡</p>
      </div>
    </div>
  );
}

const mount = document.getElementById("about-card-swap");
if (mount) {
  const cards = Array.from(mount.querySelectorAll<HTMLAnchorElement>("[data-cover]"), (a) => ({
    id: a.getAttribute("href")!, title: a.textContent!, src: a.dataset.cover!, alt: a.dataset.alt!, role: a.dataset.role!
  }));
  if (cards.length > 1) createRoot(mount).render(<CardSwap cards={cards} />);
}
