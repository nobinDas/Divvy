// Divvy launch splash — transcribed from the divvy-splash design file:
// the logo builds itself on orange (ink node pops in, two white nodes fly
// out, the triangle draws), the "divvy" letters appear one by one, then the
// whole lockup shrinks and glides up into the header wordmark while the
// background fades to the app background — and the home screen appears below.
import { useEffect, useRef, useState } from 'react';

const ORANGE = '#ec3013';
const INK = '#201e1d';
const DURATION_MS = 3400;

function remap(t, a, b) {
  if (a === b) return t < a ? 0 : 1;
  const v = (t - a) / (b - a);
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPt = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  const n = parseInt(hex, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function colorLerp(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return `rgb(${Math.round(lerp(a.r, b.r, t))},${Math.round(lerp(a.g, b.g, t))},${Math.round(lerp(a.b, b.b, t))})`;
}

// Design-space geometry (1080×1920 canvas from the source file).
const R = 26;
const LW = 11;
const FINAL_BLACK = { x: 67, y: 42 };
const FINAL_TOP = { x: 0, y: -83 };
const FINAL_LEFT = { x: -67, y: 42 };
const INTER_A = { x: -120, y: -60 };
const INTER_B = { x: 140, y: 20 };
const LETTERS = ['d', 'i', 'v', 'v', 'y'];
const LETTER_X = [0, 62, 96, 150, 204];
// Height of the triangle glyph in design units (top node top → base node bottom).
const GLYPH_H = FINAL_LEFT.y + R - (FINAL_TOP.y - R); // 177

export default function Splash({ onDone }) {
  const [t, setT] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const rafRef = useRef(0);
  const doneRef = useRef(false);
  const themeRef = useRef({ bg: '#f8fafd', text: '#1f1f1f' });
  const targetRef = useRef(null); // where the header wordmark logo sits

  useEffect(() => {
    document.documentElement.classList.add('splashing');
    const cs = getComputedStyle(document.documentElement);
    themeRef.current = {
      bg: (cs.getPropertyValue('--bg') || '#f8fafd').trim(),
      text: (cs.getPropertyValue('--text') || '#1f1f1f').trim(),
    };
    const logo = document.querySelector('.top-bar .wordmark-logo');
    if (logo) {
      const r = logo.getBoundingClientRect();
      targetRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height };
    }

    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / DURATION_MS);
      setT(p);
      if (p < 1 && !doneRef.current) rafRef.current = requestAnimationFrame(tick);
      else finish();
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      document.documentElement.classList.remove('splashing');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    cancelAnimationFrame(rafRef.current);
    document.documentElement.classList.remove('splashing');
    setLeaving(true);
    setTimeout(onDone, 280);
  };

  const w = window.innerWidth;
  const h = window.innerHeight;
  const k = Math.min(w / 1080, h / 1920); // design → screen scale

  // --- choreography timeline (fractions of the scene, from the source) ---
  const pA0 = 0.0, pA1 = 0.07;   // ink node pops in
  const pB0 = 0.07, pB1 = 0.2;   // white nodes fly out
  const pC0 = 0.2, pC1 = 0.4;    // triangle assembles, lines 1+2 draw
  const pD0 = 0.4, pD1 = 0.45;   // base line draws
  const pF0 = 0.5, pF1 = 0.72;   // letters appear, lockup shifts left
  const pH0 = 0.78, pH1 = 0.97;  // morph up into the header

  const blackScale = ease(remap(t, pA0, pA1));
  const blackLocal =
    t < pC0 ? { x: 0, y: 0 } : lerpPt({ x: 0, y: 0 }, FINAL_BLACK, ease(remap(t, pC0, pC1)));

  const whiteScale = ease(remap(t, pB0, pB1));
  let topLocal, leftLocal;
  if (t < pB0) {
    topLocal = { x: 0, y: 0 };
    leftLocal = { x: 0, y: 0 };
  } else if (t < pC0) {
    const wt = ease(remap(t, pB0, pB1));
    topLocal = lerpPt({ x: 0, y: 0 }, INTER_A, wt);
    leftLocal = lerpPt({ x: 0, y: 0 }, INTER_B, wt);
  } else {
    const ct = ease(remap(t, pC0, pC1));
    topLocal = lerpPt(INTER_A, FINAL_TOP, ct);
    leftLocal = lerpPt(INTER_B, FINAL_LEFT, ct);
  }

  const line1Op = remap(t, pC0, pC0 + 0.03);
  const line3Op = remap(t, pD0, pD1);
  const morphT = ease(remap(t, pH0, pH1));
  const grow12 = ease(remap(t, pC0, pC0 + 0.12));
  const line1End = lerpPt(blackLocal, topLocal, grow12);
  const line2End = lerpPt(blackLocal, leftLocal, grow12);
  const line3End = lerpPt(topLocal, leftLocal, ease(line3Op));

  const shiftProgress = ease(remap(t, pF0, pF1));
  const groupShiftX = lerp(0, -150, shiftProgress);

  const { bg: themeBg, text: themeText } = themeRef.current;
  const bg = colorLerp(ORANGE, themeBg, morphT);
  const nodeWhiteColor = colorLerp('#ffffff', themeText, morphT);
  const nodeBlackColor = colorLerp(INK, ORANGE, morphT);
  const textColor = colorLerp('#ffffff', themeText, morphT);
  const line12Color = colorLerp(INK, '#ffffff', remap(t, pC0, pC1) * (1 - morphT));
  const line3Color = colorLerp('#ffffff', themeText, morphT);

  // --- placement: centered lockup morphing onto the real header logo ---
  const target = targetRef.current ?? { x: 30, y: 32, h: 24 };
  const finalScale = target.h / GLYPH_H; // absolute design→px scale at the end
  const scaleNow = lerp(k, finalScale, morphT);
  // Triangle bbox center in design space is (0, (top-node top + base bottom)/2).
  const glyphCy = (FINAL_TOP.y - R + FINAL_LEFT.y + R) / 2; // ≈ -20.5
  const start = { x: w / 2 + groupShiftX * k, y: h / 2 };
  const end = { x: target.x, y: target.y - glyphCy * finalScale };
  const group = lerpPt(start, end, morphT);

  return (
    <div
      className={`splash-overlay${leaving ? ' leaving' : ''}`}
      style={{ background: bg }}
      onClick={finish}
      role="presentation"
      aria-hidden="true"
    >
      <svg width={w} height={h} style={{ position: 'absolute', inset: 0 }}>
        <g transform={`translate(${group.x},${group.y}) scale(${scaleNow})`}>
          {line1Op > 0 && (
            <line x1={blackLocal.x} y1={blackLocal.y} x2={line1End.x} y2={line1End.y} stroke={line12Color} strokeWidth={LW} />
          )}
          {line1Op > 0 && (
            <line x1={blackLocal.x} y1={blackLocal.y} x2={line2End.x} y2={line2End.y} stroke={line12Color} strokeWidth={LW} />
          )}
          {line3Op > 0 && (
            <line x1={topLocal.x} y1={topLocal.y} x2={line3End.x} y2={line3End.y} stroke={line3Color} strokeWidth={LW} />
          )}
          {whiteScale > 0 && <circle cx={topLocal.x} cy={topLocal.y} r={R * whiteScale} fill={nodeWhiteColor} />}
          {whiteScale > 0 && <circle cx={leftLocal.x} cy={leftLocal.y} r={R * whiteScale} fill={nodeWhiteColor} />}
          {blackScale > 0 && <circle cx={blackLocal.x} cy={blackLocal.y} r={R * blackScale} fill={nodeBlackColor} />}
          {LETTERS.map((ch, i) => {
            const lStart = pF0 + (i * (pF1 - pF0)) / LETTERS.length;
            const lEnd = lStart + ((pF1 - pF0) / LETTERS.length) * 0.7;
            const op = remap(t, lStart, lEnd);
            if (op <= 0) return null;
            return (
              <text
                key={i}
                x={130 + LETTER_X[i]}
                y={8}
                textAnchor="start"
                dominantBaseline="middle"
                style={{
                  fontFamily: "'Archivo', system-ui, sans-serif",
                  fontWeight: 600,
                  fontSize: 110,
                  fill: textColor,
                  opacity: op,
                }}
              >
                {ch}
              </text>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
