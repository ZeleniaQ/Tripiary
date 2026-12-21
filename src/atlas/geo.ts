import type { City } from "../globe/earth";
export type Point = [number, number];
export type Rings = Point[][];
export type World = Record<string, Rings>;
export type Region = {
  land: Rings;
  box: number[];

  local: [string | null, Rings][];
};
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(v, b));
export const wrap = (v: number) => (((v % 360) + 540) % 360) - 180;
export function contains(rings: Rings, x: number, y: number) {
  let parity = false;
  for (const r of rings) {
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [a, b] = r[i],
        [u, v] = r[j];
      if (b > y != v > y && x < ((u - a) * (y - b)) / (v - b) + a)
        inside = !inside;
    }
    if (inside) parity = !parity;
  }
  return parity;
}
export const center = (c: City): Point => [c[5], c[4]];
export const D = Math.PI / 180;
export function pin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: number,
) {
  // The pin is a solid of revolution with a steel tip and a lacquered head.
  const fall = clamp((p - 0.25) / 0.24, 0, 1),
    fade = clamp((0.79 - p) / 0.12, 0, 1);
  if (!fade) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = fade;
  const height = 180 * (1 - fall * fall);
  ctx.fillStyle = "rgba(1,10,22,.38)";
  ctx.beginPath();
  ctx.ellipse(17, -4, 30 - height * 0.08, 6, 0.05, 0, 7);
  ctx.fill();
  ctx.translate(0, -height + Math.max(0, fall - 0.89) * 91);
  ctx.rotate(0.47);
  const metal = ctx.createLinearGradient(-3, 0, 3, 0);
  metal.addColorStop(0, "#537189");
  metal.addColorStop(0.55, "white");
  metal.addColorStop(1, "#4b5868");
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(0, -height * 0.02);
  ctx.lineTo(-3, -50);
  ctx.lineTo(3, -50);
  ctx.fill();
  for (const [base, top, r, b] of [
    [-41, -48, 24, 23],
    [-48, -59, 23, 12],
    [-59, -82, 12, 15],
    [-82, -93, 19, 20],
  ]) {
    const red = ctx.createLinearGradient(-r, 0, r, 0);
    ["#92202a", "#fe5751", "#ff8880", "#ee322f", "#aa1426"].forEach((s, i) =>
      red.addColorStop(i / 4, s),
    );
    ctx.fillStyle = red;
    ctx.beginPath();
    ctx.ellipse(0, base, r, r * 0.28, 0, 0, Math.PI);
    ctx.lineTo(-b, top);
    ctx.ellipse(0, top, b, b * 0.28, 0, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = "#ff6b61";
    ctx.beginPath();
    ctx.ellipse(0, top, b, b * 0.28, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#ffb5a8";
    ctx.stroke();
  }
  ctx.restore();
}
export type Water = {
  lakes: [string, string, number, number, number, Rings][];
  rivers: [number, Rings][];
};
export type MapLabels = {
  centers: [string, number, number, number][];
  areas: Record<string, string[]>;
  hints: Record<string, string[]>;
  changed: string[];
};
