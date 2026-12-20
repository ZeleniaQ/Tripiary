"use client";
import { useRef, useEffect, useState } from "react";
import { NotebookPen, Globe2, Compass, Plus, Minus } from "lucide-react";
import { draw, texture, inverse, project, type City, type View } from "./earth";
import {
  D,
  clamp,
  wrap,
  contains,
  pin,
  type Region,
  type World,
  type Water,
  type MapLabels,
  type Rings,
  type Point,
} from "./geo";

type Props = {
  cities: City[];
  visits: City[];
  day: boolean;
  en: boolean;
  onCity: (c: City) => void;
  onRegion: (k: string) => void;
  initial?: City;
  action: { key: string; city?: City; stamp?: boolean };
};
const home = { lon: 108, lat: 23, k: 1 };
const smooth = (x: number) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const get = async <T,>(url: string) => {
  const r = await fetch("./" + url + ".json");
  if (!r.ok) throw Error(url);
  return (await r.json()) as T;
};
function path(r: Rings, closed = true) {
  const p = new Path2D();
  for (const ring of r) {
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      if (!i) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    if (closed) p.closePath();
  }
  return p;
}
function bounds(rings: Rings) {
  let left = 180,
    right = -180,
    top = -90,
    bottom = 90;
  for (const ring of rings)
    for (const [lon, lat] of ring) {
      left = Math.min(left, lon);
      right = Math.max(right, lon);
      top = Math.max(top, lat);
      bottom = Math.min(bottom, lat);
    }
  return { left, right, top, bottom };
}
function prepare(g: Region) {
  return {
    ...g,
    coast: path(g.land),

    zones: g.local.map(([id, r]) => ({ id, r, path: path(r), ...bounds(r) })),
  };
}
type MapData = ReturnType<typeof prepare>;
export function Atlas(props: Props) {
  const el = useRef<HTMLDivElement>(null),
    latest = useRef(props),
    api = useRef<any>(null);
  latest.current = props;
  const [region, regionSet] = useState(""),
    [err, setErr] = useState(""),
    [loading, setLoading] = useState(true),
    [stamping, stampSet] = useState(false);
  const [hint, setHint] = useState<{
    x: number;
    y: number;
    label: string;
    visited?: boolean;
  } | null>(null);
  const t = (zh: string, en: string) => (props.en ? en : zh);
  useEffect(() => {
    const root = el.current!,
      [base, overlay, ground, fx] = Array.from(root.querySelectorAll("canvas"));
    const plane = ground.parentElement!,
      globe = base.parentElement!,
      halo = globe.querySelector("div")!;
    const o = overlay.getContext("2d")!,
      m = ground.getContext("2d")!,
      f = fx.getContext("2d")!;
    function buildWater(water: Water) {
      return {
        lakes: water.lakes.map(([en, zh, area, x, y, r]) => ({
          en,
          zh,
          area,
          x,
          y,
          r,
          path: path(r),
          ...bounds(r),
        })),
        rivers: water.rivers.map(([rank, r]) => ({
          rank,
          path: path(r, false),
          ...bounds(r),
        })),
      };
    }
    let hydro = buildWater({ lakes: [], rivers: [] });
    let regions: MapLabels = { centers: [], areas: {}, hints: {}, changed: [] };
    let countries: { code: string; x: number; y: number; half: number }[] = [];
    let little: { code: string; x: number; y: number }[] = [];
    let riversOnGlobe: Rings = [];
    let riverPaths = new Path2D();
    let metro: City[] = [];
    function lakeAt([x, y]: Point) {
      return hydro.lakes.find(
        (l) =>
          x >= l.left &&
          x <= l.right &&
          y >= l.bottom &&
          y <= l.top &&
          contains(l.r, x, y),
      );
    }
    const waterName = (l: (typeof hydro.lakes)[number]) =>
      latest.current.en ? l.en : l.zh;
    let alive = true,
      world: World = {},
      caps: Record<string, string> = {},
      textures: Awaited<ReturnType<typeof texture>> | undefined;
    let w = 0,
      h = 0,
      d = 1,
      diam = 0,
      v = { ...home },
      cam = { lon: 0, lat: 0, k: 1 },
      sx = 1,
      fit = 1;
    let key = "",
      hover = "",
      hoverCity = "",
      map: MapData | undefined,
      animation = 0,
      raf = 0,
      still = 0,
      running = false,
      drag = false,
      busy = false,
      focus = "",
      seq = 0;
    let visited = new Set<string>(),
      cities: City[] = [],
      all = new Map<string, City>(),
      names = new Intl.DisplayNames(["zh-CN"], { type: "region" });
    let hiddenId = "",
      lastVisit = "",
      pressed = 0;
    let hits: { x: number; y: number; w: number; c: City }[] = [],
      paths: Record<string, Path2D> = {};
    const cache = new Map<string, MapData>();
    const pointers = new Map<number, Point>();
    const title = (c: City) => (latest.current.en ? c[1] : c[2]);
    const setKey = (k: string) => {
      key = k;
      regionSet(k);
      latest.current.onRegion(k);
    };
    function resize() {
      w = root.clientWidth;
      h = root.clientHeight;
      d = Math.min(devicePixelRatio, 2, 2200 / Math.max(w, h));
      diam = Math.min(
        w * 0.91,
        h * (w < 700 ? 0.52 : w / h < 1.3 ? 0.63 : 0.69),
      );
      for (const c of [overlay, ground, fx]) {
        c.width = w * d;
        c.height = h * d;
        c.getContext("2d")!.setTransform(d, 0, 0, d, 0, 0);
      }
      if (map) {
        const z = cam.k / fit;
        measure(map);
        cam.k = fit * z;
      }
      paint();
    }
    function measure(a: MapData) {
      const [l, b, r, u] = a.box;
      sx = Math.max(0.24, Math.cos(((b + u) * D) / 2));
      fit = Math.min(
        (w * (w < 700 ? 0.87 : 0.79)) / ((r - l) * sx),
        (h * 0.61) / (u - b),
      );
    }
    function defaultCam(a: MapData) {
      const [l, b, r, u] = a.box;
      return { lon: (l + r) / 2, lat: (b + u) / 2, k: fit };
    }
    function maxZoom() {
      const pixels = Math.min(w, h);
      return Math.max(
        fit * 1.55,
        Math.min(
          fit * 44,
          pixels *
            (key === "AQ"
              ? 0.035
              : key === "KR"
                ? 1.65
                : key === "CN"
                  ? 0.73
                  : 0.62),
        ),
      );
    }
    function refocus(c: City) {
      return {
        lon: c[5],
        lat: c[4],
        k: Math.min(
          maxZoom(),
          Math.max(
            fit * 1.12,
            Math.min(w, h) *
              (key === "AQ"
                ? 0.024
                : key === "KR"
                  ? 0.82
                  : key === "US"
                    ? 0.19
                    : 0.26),
          ),
        ),
      };
    }
    function drawGlobe(fast = false) {
      if (!textures) return;
      const R = (diam * v.k) / 2;
      root.classList.toggle("close-up", v.k > 1.42);
      halo.style.width = halo.style.height = R * 2 + "px";
      draw(
        base,
        latest.current.day ? textures.day : textures.night,
        v,
        fast,
        diam,
      );
      paths = {};
      const a = v.lat * D,
        s = Math.sin(a),
        t = Math.cos(a);
      for (const [code, rings] of Object.entries(world)) {
        const path = new Path2D();
        for (const ring of rings) {
          let pen = false;
          for (const [lon, lat] of ring) {
            const b = (lon - v.lon) * D,
              cl = Math.cos(lat * D),
              y = Math.sin(lat * D),
              z = cl * Math.cos(b);
            if (z * t + y * s < 0) {
              pen = false;
              continue;
            }
            const X = w / 2 + R * cl * Math.sin(b),
              Y = h / 2 + R * (z * s - y * t);
            if (!pen) path.moveTo(X, Y);
            else path.lineTo(X, Y);
            pen = true;
          }
        }
        paths[code] = path;
      }
      riverPaths = new Path2D();
      if (v.k > 1.12)
        for (const line of riversOnGlobe) {
          let pen = false;
          for (const [lon, lat] of line) {
            const b = (lon - v.lon) * D,
              cl = Math.cos(lat * D),
              y = Math.sin(lat * D),
              z = cl * Math.cos(b);
            if (z * t + y * s < 0) {
              pen = false;
              continue;
            }
            const X = w / 2 + R * cl * Math.sin(b),
              Y = h / 2 + R * (z * s - y * t);
            if (pen) riverPaths.lineTo(X, Y);
            else riverPaths.moveTo(X, Y);
            pen = true;
          }
        }
      borders();
    }
    function borders() {
      const day = latest.current.day;
      o.clearRect(0, 0, w, h);
      o.lineWidth = Math.min(1.55, v.k * 0.48);
      o.strokeStyle = day ? "#62b9d3aa" : "#67c2d499";
      o.stroke(riverPaths);
      o.lineWidth = 1.05;
      o.strokeStyle = day ? "#266c73bb" : "#98dcecaa";
      for (const p of Object.values(paths)) o.stroke(p);
      if (hover && paths[hover]) {
        o.save();
        o.translate(w / 2, h / 2 - 4);
        o.scale(1.014, 1.014);
        o.translate(-w / 2, -h / 2);
        o.shadowBlur = v.k < 1.65 ? 5 : 0;
        o.shadowColor = day ? "#003444" : "#59e7ff";
        o.fillStyle = day ? "#fff2ac66" : "#6ce4ff55";
        o.strokeStyle = day ? "#fffbda" : "#a2f4ff";
        o.lineWidth = 1.7;
        o.fill(paths[hover], "evenodd");
        o.stroke(paths[hover]);
        o.restore();
      }
      const R = (diam * v.k) / 2;
      hits = [];
      countries = [];
      little = [];
      for (const c of latest.current.visits) {
        const [x, y, z] = project(c, v);
        if (z > 0.06) dot(o, w / 2 + x * R, h / 2 + y * R, true, false);
      }
      // Keep country labels fixed during hover. The cursor must never move a target.
      const dayInk = day ? "#195158" : "#edfaff";
      o.save();
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.lineJoin = "round";
      for (const [code, lon, lat, size] of regions.centers) {
        const [dx, dy, z] = project(["", "", "", code, lat, lon, "", ""], v);
        if (z < 0.28) continue;
        const x = w / 2 + dx * R,
          y = h / 2 + dy * R;
        const text = names.of(code) || code;
        const extent = Math.sqrt(size) * R * D;
        if (extent < 8 && v.k >= 3.2) {
          little.push({ code, x, y });
          o.beginPath();
          o.arc(x, y, 3.8, 0, Math.PI * 2);
          o.fillStyle = day ? "#167c88" : "#93dfeb";
          o.fill();
          o.lineWidth = 1.4;
          o.strokeStyle = day ? "#ffffff" : "#123f56";
          o.stroke();
        }
        const big = extent > 74;
        o.font = (big ? "650 15px" : "600 12px") + " system-ui";
        const half = o.measureText(text).width / 2 + 4;
        if (
          x - half < 6 ||
          x + half > w - 6 ||
          y < 74 ||
          y > h - 96 ||
          Math.hypot(Math.abs(dx * R) + half, dy * R) > R - 3
        )
          continue;
        if (extent < Math.min(half * 1.16, 21) && v.k < 3.2) continue;
        if (
          countries.some(
            (a) =>
              Math.abs(a.x - x) < half + a.half + 9 && Math.abs(a.y - y) < 29,
          )
        )
          continue;
        if (countries.length > (w < 680 ? 14 : 26) * Math.sqrt(v.k)) continue;
        countries.push({ code, x, y, half });
        o.strokeStyle = day ? "#fafff1de" : "#0d2735cf";
        o.lineWidth = 3.6;
        o.strokeText(text, x, y);
        o.fillStyle = dayInk;
        o.fillText(text, x, y);
      }
      o.restore();
      if (v.k >= 3.6) {
        const visible = [
          ...latest.current.visits,
          ...Object.values(caps).map((id) => all.get(id)),
          ...metro,
        ];
        for (const c of visible) {
          if (!c) continue;
          const [dx, dy, z] = project(c, v),
            x = w / 2 + dx * R,
            y = h / 2 + dy * R;
          if (
            z < 0.32 ||
            x < 12 ||
            x > w - 12 ||
            y < 74 ||
            y > h - 115 ||
            countries.some(
              (a) =>
                Math.abs(a.x - x) < a.half + 40 && Math.abs(a.y - y - 13) < 34,
            )
          )
            continue;
          const n = regions.hints[c[0]];
          if (!n && regions.changed.includes(c[3]) && !visited.has(c[0]))
            continue;
          if (hits.length > Math.min(20, w / 58)) break;
          label(
            o,
            n ? [c[0], n[0], n[1], c[3], c[4], c[5], c[6], c[7]] : c,
            x,
            y,
            caps[c[3]] === c[0],
            visited.has(c[0]),
          );
        }
      }
    }
    function dot(
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      on: boolean,
      capital: boolean,
    ) {
      const day = latest.current.day;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = on
        ? day
          ? "#ff782e"
          : "#fff3ae"
        : day
          ? "#174568"
          : "#d8f5ff";
      ctx.strokeStyle = on
        ? day
          ? "#fff"
          : "#ffbd50"
        : day
          ? "#fff"
          : "#17648b";
      if (on) {
        ctx.shadowBlur = 13;
        ctx.shadowColor = day ? "#e6600c" : "#ffae2e";
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.globalAlpha = 0.68;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      if (capital) {
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5,
            r = i % 2 ? 3.1 : 7;
          ctx.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
        }
        ctx.closePath();
      } else ctx.arc(0, 0, on ? 5 : 3, 0, Math.PI * 2);
      ctx.lineWidth = on ? 1.8 : 1.2;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
    function label(
      ctx: CanvasRenderingContext2D,
      c: City,
      x: number,
      y: number,
      capital: boolean,
      on: boolean,
    ) {
      const text = title(c),
        day = latest.current.day,
        gl = ctx === o;
      ctx.font =
        (on || capital ? "600 " : "500 ") +
        (w < 600 ? "13px" : "14px") +
        " system-ui";
      const half = ctx.measureText(text).width / 2 + 8;
      if (
        x - half < 0 ||
        x + half > w ||
        hits.some(
          (a) =>
            Math.abs(a.x - x) < a.w + half + 4 &&
            Math.abs(a.y - y) < (gl ? 49 : 39),
        )
      )
        return;
      hits.push({ x, y, w: half, c });
      dot(ctx, x, y, on, capital);
      ctx.save();
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.textAlign = "center";
      ctx.strokeStyle = day ? "#f8ffffef" : "#07182eb8";
      ctx.fillStyle = day
        ? on
          ? "#9b3604"
          : "#103e56"
        : on
          ? "#ffdf91"
          : "white";
      ctx.strokeText(text, x, y + 23);
      ctx.fillText(text, x, y + 23);
      ctx.restore();
    }
    function mapXY(lon: number, lat: number): Point {
      return [
        w / 2 + wrap(lon - cam.lon) * cam.k * sx,
        h / 2 + (cam.lat - lat) * cam.k,
      ];
    }
    function geo(x: number, y: number): Point {
      return [
        wrap(cam.lon + (x - w / 2) / (cam.k * sx)),
        cam.lat - (y - h / 2) / cam.k,
      ];
    }
    function drawMap() {
      if (!map) return;
      const day = latest.current.day,
        k = cam.k,
        z = k / fit;
      m.clearRect(0, 0, w, h);
      const sea = m.createLinearGradient(0, 0, w, h);
      sea.addColorStop(0, day ? "#d3eff1" : "#11334a");
      sea.addColorStop(1, day ? "#aadce3" : "#0a2238");
      m.fillStyle = sea;
      m.fillRect(0, 0, w, h);
      m.strokeStyle = day ? "#39799b1f" : "#76d8ff14";
      m.lineWidth = 1;
      const step = 10 ** Math.ceil(Math.log10(42 / k));
      m.beginPath();
      for (
        let i =
          w / 2 -
          (cam.lon % step) * k * sx -
          Math.ceil(w / (2 * k * sx * step)) * k * sx;
        i < w;
        i += k * sx * step
      ) {
        m.moveTo(i, 0);
        m.lineTo(i, h);
      }
      for (
        let j =
          h / 2 +
          (cam.lat % step) * k -
          Math.ceil(h / (2 * k * step)) * k * step;
        j < h;
        j += k * step
      ) {
        m.moveTo(0, j);
        m.lineTo(w, j);
      }
      m.stroke();
      m.save();
      m.translate(w / 2, h / 2);
      m.scale(k * sx, -k);
      m.translate(-cam.lon, -cam.lat);
      const line = (p: Path2D, color: string, width: number) => {
        m.lineWidth = width / k;
        m.strokeStyle = color;
        m.stroke(p);
      };
      for (const shift of [-360, 0, 360]) {
        if (Math.abs(cam.lon - shift) > 180 + w / (2 * k * sx)) continue;
        m.save();
        m.translate(shift, 0);
        const halfX = w / (2 * k * sx),
          halfY = h / (2 * k);
        for (const [code, layer] of Object.entries(backdrop)) {
          if (
            code === key ||
            layer.left + shift > cam.lon + halfX ||
            layer.right + shift < cam.lon - halfX ||
            layer.top < cam.lat - halfY ||
            layer.bottom > cam.lat + halfY
          )
            continue;
          const p = layer.path;
          m.fillStyle = day ? "#d2e3de" : "#1a3548";
          m.fill(p, "evenodd");
          line(p, day ? "#accccc" : "#29465d", 0.7);
        }
        m.save();
        m.fillStyle = day ? "#e4f1dc" : "#245066";
        m.fill(map.coast, "evenodd");
        m.lineCap = "round";
        m.lineJoin = "round";
        const seams = new Path2D();

        for (const zone of map.zones) {
          if (
            zone.left + shift > cam.lon + halfX ||
            zone.right + shift < cam.lon - halfX ||
            zone.top < cam.lat - halfY ||
            zone.bottom > cam.lat + halfY
          )
            continue;
          const active =
              zone.id && zone.id !== hiddenId && visited.has(zone.id),
            over = zone.id && hoverCity === zone.id;
          const hue = Number(zone.id) % 5;
          m.fillStyle = active
            ? day
              ? "#ffb963"
              : "#e5a24b"
            : over
              ? day
                ? "#7bd4be"
                : "#4f99a4"
              : (day
                  ? ["#ddf0d5", "#d6ebcf", "#d0e9d3", "#e6f0d4", "#c9e5d0"]
                  : ["#215268", "#254e62", "#24586a", "#285569", "#274f66"])[
                  hue
                ];
          m.fill(zone.path, "evenodd");
          seams.addPath(zone.path);
        }
        const inView = (a: ReturnType<typeof bounds>) =>
          a.left + shift <= cam.lon + halfX &&
          a.right + shift >= cam.lon - halfX &&
          a.top >= cam.lat - halfY &&
          a.bottom <= cam.lat + halfY;
        for (const river of hydro.rivers) {
          if (!inView(river) || (river.rank > 3 && k < 14)) continue;
          line(
            river.path,
            day ? "#65b9d2aa" : "#7acde294",
            river.rank < 3 ? 1.65 : 1.05,
          );
        }
        line(seams, day ? "#578e85" : "#89b8c6", z > 2 ? 1.15 : 0.76);
        line(map.coast, day ? "#296e70" : "#b5e4ec", 1.6);
        // Lakes mask all administrative boundaries, including international crossings.
        for (const l of hydro.lakes) {
          if (!inView(l)) continue;
          m.fillStyle = day ? "#a5deed" : "#174868";
          m.fill(l.path, "evenodd");
          line(l.path, day ? "#69b7cb" : "#599bb3", 0.78);
        }
        m.restore();
        m.restore();
      }
      m.restore();
      hits = [];
      const lakeLabels: { x: number; y: number; half: number }[] = [];
      m.save();
      m.font = "italic 12px system-ui";
      m.textAlign = "center";
      m.textBaseline = "middle";
      m.fillStyle = day ? "#23687e" : "#ace8ff";
      for (const l of hydro.lakes) {
        const name = waterName(l);
        if (!name || l.area < 400 || (Math.sqrt(l.area) * k) / 111 < 32)
          continue;
        const [x, y] = mapXY(l.x, l.y);
        if (x < 0 || x > w || y < 74 || y > h - 88) continue;
        const half = m.measureText(name).width / 2;
        if (
          half * 1.9 > (l.right - l.left) * k * sx ||
          lakeLabels.some(
            (a) =>
              Math.abs(a.x - x) < a.half + half + 8 && Math.abs(a.y - y) < 22,
          )
        )
          continue;
        lakeLabels.push({ x, y, half });
        m.fillText(name, x, y);
      }
      m.restore();
      const ordered = cities.slice().sort((a, b) => rank(b) - rank(a));
      for (const c of ordered) {
        const [x, y] = mapXY(c[5], c[4]);
        if (x < 8 || y < (w < 700 ? 115 : 82) || x > w - 8 || y > h - 105)
          continue;
        const cap = caps[key] === c[0],
          on = visited.has(c[0]);
        if (c[0] === hiddenId) continue;
        const minorUS =
          key === "US" && !regions.hints[c[0]] && !on && c[0] !== focus;
        if (minorUS && k < Math.min(w, h) * 0.31) continue;
        if (on || (!minorUS && k > 180 && k / fit > 1.5)) dot(m, x, y, on, cap);
        if (busy && c[0] === focus) continue;
        if (
          !on &&
          !cap &&
          c[0] !== focus &&
          k / fit < 1.25 &&
          hits.length > (w < 700 ? 13 : 32)
        )
          continue;
        if (x > w - 96 && y > h * 0.32 && y < h * 0.68 && !on && c[0] !== focus)
          continue;
        if (
          !on &&
          c[0] !== focus &&
          lakeLabels.some(
            (a) =>
              Math.abs(a.x - x) < a.half + 27 && Math.abs(a.y - y - 18) < 24,
          )
        )
          continue;
        if (hits.length < Math.max(18, (w * h) / 4500)) {
          const n =
            z > 1.8 || cap || on || c[0] === focus
              ? regions.hints[c[0]]
              : regions.areas[c[0]];
          label(
            m,
            n ? [c[0], n[0], n[1], c[3], c[4], c[5], c[6], c[7]] : c,
            x,
            y,
            cap,
            on,
          );
        }
      }
    }
    function rank(c: City) {
      return c[0] === focus
        ? 10
        : caps[key] === c[0]
          ? 7
          : visited.has(c[0])
            ? 4
            : regions.hints[c[0]]
              ? 1
              : 0;
    }
    const backdrop: Record<
      string,
      ReturnType<typeof bounds> & { path: Path2D }
    > = {};
    function update() {
      const p = latest.current;
      names = new Intl.DisplayNames([p.en ? "en" : "zh-CN"], {
        type: "region",
      });
      visited = new Set(p.visits.map((c) => c[0]));
      all = new Map(p.cities.map((c) => [c[0], c]));
      metro = p.cities
        .filter((c) => regions.hints[c[0]] || c[3] === "CN" || c[3] === "KR")
        .slice(0, 620);
      cities = p.cities.filter((c) => c[3] === key);
      paint();
    }
    function paint(fast = false) {
      if (map) drawMap();
      else drawGlobe(fast);
    }
    function request() {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          paint(true);
        });
      clearTimeout(still);
      still = window.setTimeout(() => paint(), 130);
    }
    function tween(ms: number, frame: (p: number) => void, end = () => {}) {
      cancelAnimationFrame(animation);
      running = true;
      const start = performance.now();
      function loop(now: number) {
        if (!alive) return;
        const p = clamp((now - start) / ms, 0, 1);
        frame(p);
        if (p < 1) animation = requestAnimationFrame(loop);
        else {
          running = false;
          end();
        }
      }
      animation = requestAnimationFrame(loop);
    }
    function interpolate(a: View, b: View, p: number) {
      return {
        lon: wrap(a.lon + wrap(b.lon - a.lon) * p),
        lat: a.lat + (b.lat - a.lat) * p,
        k: a.k * (b.k / a.k) ** p,
      };
    }
    function fly(target: View, after = () => {}) {
      const start = map ? cam : v;
      if (
        map &&
        Math.abs(wrap(start.lon - target.lon)) < 0.000001 &&
        Math.abs(start.lat - target.lat) < 0.000001 &&
        Math.abs(start.k - target.k) < 0.000001
      ) {
        cancelAnimationFrame(animation);
        running = false;
        drawMap();
        after();
        return;
      }
      tween(
        490,
        (p) => {
          if (map) cam = interpolate(start, target, smooth(p));
          else v = interpolate(start, target, smooth(p));
          paint(true);
        },
        () => {
          paint();
          after();
        },
      );
    }
    function stamp(c: City) {
      busy = true;
      stampSet(true);
      focus = c[0];
      drawMap();
      const unit = Math.min(w, h),
        horizon = Math.min(h * 0.24, unit * 0.36);
      const bg = f.createLinearGradient(0, 0, 0, horizon + 65);
      const sky = latest.current.day ? "#8dd0ef" : "#09162e";
      bg.addColorStop(0, sky);
      bg.addColorStop(0.72, latest.current.day ? "#e0ffff" : "#33769c");
      bg.addColorStop(1, "transparent");
      tween(
        2600,
        (p) => {
          if (p > 0.485 && hiddenId) {
            hiddenId = "";
            drawMap();
          }
          const tilt = smooth(p / 0.31) * (1 - smooth((p - 0.7) / 0.3));
          ground.style.transform =
            "perspective(" +
            Math.round(h * 1.05) +
            "px) rotateX(" +
            tilt * 69 +
            "deg) scale(" +
            (1 + tilt * 1.6) +
            ")";
          f.clearRect(0, 0, w, h);
          f.globalAlpha = tilt;
          f.fillStyle = bg;
          f.fillRect(0, 0, w, horizon + 65);
          f.globalAlpha = 1;
          if (p > 0.485) {
            const q = (p - 0.485) / 0.515;
            f.save();
            f.translate(w / 2, h / 2);
            f.scale(1, 1 - tilt * 0.68);
            const glow = f.createRadialGradient(0, 0, 0, 0, 0, 120);
            glow.addColorStop(0, "#fff5a4");
            glow.addColorStop(0.28, "#ffb52aaa");
            glow.addColorStop(1, "#ffb52a00");
            f.globalAlpha = Math.sin(q * Math.PI);
            f.fillStyle = glow;
            f.fillRect(-120, -120, 240, 240);
            f.beginPath();
            f.arc(0, 0, 6 + q * unit * 0.38, 0, 7);
            f.strokeStyle = "#ffd875";
            f.lineWidth = 3;
            f.stroke();
            f.restore();
          }
          pin(f, w / 2, h / 2, p);
        },
        () => {
          ground.style.transform = "";
          f.clearRect(0, 0, w, h);
          busy = false;
          stampSet(false);
          drawMap();
        },
      );
    }
    function clearHover() {
      hover = "";
      hoverCity = "";
      setHint(null);
    }
    async function enter(code: string, c?: City, mark = false) {
      if (!code || busy) return;
      clearHover();
      const id = ++seq;
      focus = c?.[0] || "";
      hiddenId = mark ? focus : "";
      if (mark) lastVisit = focus;
      if (key === code && map) {
        plane.style.opacity = "1";
        globe.style.visibility = "hidden";
        ground.style.transform = "";
        fly(c ? refocus(c) : defaultCam(map), () => {
          if (mark && c) stamp(c);
        });
        return;
      }
      setErr("");
      setLoading(true);
      try {
        const layer =
          cache.get(code) ?? prepare(await get<Region>("atlas/" + code));
        if (!alive || id !== seq) return;
        if (cache.size > 4) cache.clear();
        cache.set(code, layer);
        measure(layer);
        const goal = defaultCam(layer),
          dest = c ? refocus(c) : goal;
        const start = v,
          fromGlobe = !map;
        if (!fromGlobe) v = { ...goal, k: 2 };
        map = layer;
        setKey(code);
        cam = goal;
        update();
        setLoading(false);
        const projected = {
          lon: goal.lon,
          lat: goal.lat,
          k: clamp((fit * 114) / diam, 1.6, 4.6),
        };
        const fromScale = fromGlobe
          ? clamp((projected.k * diam) / (114 * goal.k), 0.78, 1)
          : 1;
        plane.style.visibility = "visible";
        globe.style.visibility = "visible";
        tween(
          fromGlobe ? 930 : 440,
          (p) => {
            const fade = smooth((p - 0.32) / 0.65);
            if (fromGlobe) {
              v = interpolate(start, projected, smooth(p / 0.85));
              drawGlobe(true);
              globe.style.opacity = String(1 - fade);
            }
            plane.style.opacity = String(fromGlobe ? fade : smooth(p));
            ground.style.transform =
              "scale(" + (fromScale + (1 - fromScale) * smooth(p)) + ")";
          },
          () => {
            globe.style.visibility = "hidden";
            ground.style.transform = "";
            drawMap();
            if (c)
              fly(dest, () => {
                if (mark) stamp(c);
              });
          },
        );
      } catch {
        if (id !== seq) return;
        hiddenId = "";
        setLoading(false);
        setErr(
          latest.current.en
            ? "Map unavailable. Try again."
            : "地图暂时无法加载，请重试",
        );
      }
    }
    function back() {
      if (busy || hiddenId) return;
      ++seq;
      hiddenId = "";
      clearHover();
      setErr("");
      setLoading(false);
      focus = "";
      if (!map) {
        fly({ ...home });
        return;
      }
      const recent = all.get(lastVisit);
      const center =
        recent && recent[3] === key && visited.has(lastVisit)
          ? { lon: recent[5], lat: recent[4] }
          : cam;
      const a = {
        lon: center.lon,
        lat: clamp(center.lat, -89, 89),
        k: Math.max(v.k, 2.25),
      };
      globe.style.visibility = "visible";
      tween(
        640,
        (p) => {
          const q = smooth(p);
          v = interpolate(a, { ...a, k: w < 700 ? 1.28 : 1.32 }, q);
          drawGlobe(true);
          globe.style.opacity = String(q);
          plane.style.opacity = String(1 - q);
          ground.style.transform = "scale(" + (1 - 0.35 * q) + ")";
        },
        () => {
          ground.style.transform = "";
          plane.style.visibility = "hidden";
          map = undefined;
          setKey("");
          update();
        },
      );
    }
    function hit(x: number, y: number) {
      if (!map) return hits.find((a) => Math.hypot(x - a.x, y - a.y) < 11)?.c;
      const [lon, lat] = geo(x, y);
      if (lakeAt([lon, lat])) return undefined;
      const zone = map.zones.find(
        (z) =>
          lon >= z.left &&
          lon <= z.right &&
          lat >= z.bottom &&
          lat <= z.top &&
          contains(z.r, lon, lat),
      );
      return zone?.id ? all.get(zone.id) : undefined;
    }
    function find(x: number, y: number) {
      const R = (diam * v.k) / 2,
        point = inverse((x - w / 2) / R, (y - h / 2) / R, v);
      if (!point) return "";
      const [lat, lon] = point;
      if (lakeAt([lon, lat])) return "";
      const tiny = little
        .filter((a) => Math.hypot(a.x - x, a.y - y) < 8)
        .sort(
          (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
        )[0];
      if (tiny) return tiny.code;
      const badge = countries.find(
        (a) => Math.abs(a.x - x) < a.half && Math.abs(a.y - y) < 9,
      );
      if (badge && v.k > 2.5) return badge.code;
      return (
        Object.keys(world).find((k) => contains(world[k], lon, lat)) ||
        hit(x, y)?.[3] ||
        ""
      );
    }
    function scale(by: number, x = w / 2, y = h / 2) {
      if (busy || running) return;
      clearHover();
      if (map) {
        const a = geo(x, y);
        cam.k = clamp(cam.k * by, fit * 0.83, maxZoom());
        cam.lon = wrap(a[0] - (x - w / 2) / (sx * cam.k));
        cam.lat = clamp(a[1] + (y - h / 2) / cam.k, -88, 88);
      } else {
        const k = clamp(v.k * by, 0.8, 6);
        const R = (diam * v.k) / 2,
          p = inverse((x - w / 2) / R, (y - h / 2) / R, v);
        if (p && by > 1 && k !== v.k) {
          v.lon = wrap(v.lon + wrap(p[1] - v.lon) * (1 - v.k / k));
          v.lat = clamp(v.lat + (p[0] - v.lat) * (1 - v.k / k), -88, 88);
        }
        v.k = k;
      }
      request();
    }
    function distance() {
      const [a, b] = Array.from(pointers.values());
      return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
    }
    function down(e: PointerEvent) {
      if (running || e.button !== 0) return;
      pressed = performance.now();
      root.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      drag = pointers.size > 1;
    }
    function move(e: PointerEvent) {
      if (running) return;
      const x = e.clientX,
        y = e.clientY,
        pt = pointers.get(e.pointerId);
      if (!pt) {
        if (e.pointerType !== "mouse") return;
        if (map) {
          const lake = lakeAt(geo(x, y));
          const city = lake ? undefined : hit(x, y);
          const detail =
            city && regions.hints[city[0]]?.[latest.current.en ? 0 : 1];
          const labelText = city
            ? title(city) +
              (detail && detail !== title(city) ? " · " + detail : "")
            : "";
          setHint(
            lake && waterName(lake)
              ? {
                  x: Math.min(x + 13, w - 160),
                  y: y - 50,
                  label: waterName(lake),
                }
              : city
                ? {
                    x: Math.min(x + 13, w - 220),
                    y: y - 54,
                    label: labelText,
                    visited: visited.has(city[0]),
                  }
                : null,
          );
          if (hoverCity !== (city?.[0] || "")) {
            hoverCity = city?.[0] || "";
            request();
          }
          root.style.cursor = city ? "pointer" : "grab";
        } else {
          const code = find(x, y);
          if (hover !== code) {
            hover = code;
            borders();
          }
          root.style.cursor = code ? "pointer" : "grab";
          setHint(
            code
              ? {
                  x: Math.min(x + 16, w - 138),
                  y: y - 48,
                  label: names.of(code) || code,
                }
              : null,
          );
        }
        return;
      }
      const dx = x - pt[0],
        dy = y - pt[1],
        before = distance();
      if (!drag && Math.hypot(dx, dy) < (e.pointerType === "touch" ? 9 : 5))
        return;
      drag = true;
      clearHover();
      pointers.set(e.pointerId, [x, y]);
      if (before) {
        const [a, b] = Array.from(pointers.values());
        scale(distance() / before, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        return;
      }
      if (map) {
        cam.lon = wrap(cam.lon - dx / (sx * cam.k));
        cam.lat = clamp(cam.lat + dy / cam.k, -89, 89);
      } else {
        v.lon = wrap(v.lon - (dx * 130) / (diam * v.k));
        v.lat = clamp(v.lat + (dy * 130) / (diam * v.k), -88, 88);
      }
      request();
    }
    function up(e: PointerEvent) {
      const start = pointers.get(e.pointerId);
      if (
        !pointers.delete(e.pointerId) ||
        !start ||
        drag ||
        running ||
        performance.now() - pressed > 550 ||
        Math.hypot(e.clientX - start[0], e.clientY - start[1]) >
          (e.pointerType === "touch" ? 9 : 5)
      )
        return;
      const x = e.clientX,
        y = e.clientY;
      if (map) {
        const c = hit(x, y);
        if (c) {
          clearHover();
          latest.current.onCity(c);
        } else if (!lakeAt(geo(x, y))) back();
      } else enter(find(x, y));
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      scale(
        Math.exp(-clamp(e.deltaY * 0.006, -0.58, 0.58)),
        e.clientX,
        e.clientY,
      );
    }
    root.onpointerdown = down;
    root.onpointermove = move;
    root.onpointerup = up;
    root.onpointercancel = (e) => pointers.delete(e.pointerId);
    root.onpointerleave = () => {
      clearHover();
      if (!map) borders();
      else request();
    };
    // Map gestures use pointer events. Suppress the follow-up tap on a newly opened sheet.
    const consumeTap = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault();
    };
    root.addEventListener("touchend", consumeTap, { passive: false });
    root.addEventListener("wheel", wheel, { passive: false });
    const ro = new ResizeObserver(resize);
    ro.observe(root);
    resize();
    api.current = {
      update,
      enter,
      back,
      scale,
      reset: () => {
        if (!running) fly(map ? defaultCam(map) : home);
      },
      initial: (c: City) => {
        if (!map && !running) {
          lastVisit = c[0];
          v = { lat: c[4], lon: c[5], k: 1 };
          paint();
        }
      },
    };
    Promise.all([
      Promise.all([
        get<World>("world"),
        get<Water>("water"),
        get<MapLabels>("labels"),
      ]).then(async ([b, w, meta]) => {
        hydro = buildWater(w);
        riversOnGlobe = w.rivers
          .filter(([rank]) => rank <= 2)
          .flatMap(([, lines]) => lines);
        regions = meta;
        return { b, t: await texture(b, w) };
      }),
      get<Record<string, string>>("capitals"),
    ])
      .then(([{ b, t }, c]) => {
        if (!alive) return;
        world = b;
        caps = c;
        textures = t;
        for (const [code, r] of Object.entries(b))
          backdrop[code] = { ...bounds(r), path: path(r) };
        update();
        setLoading(false);
      })
      .catch(() => {
        if (alive) {
          setLoading(false);
          setErr("地图加载失败 · Reload to retry");
        }
      });
    return () => {
      alive = false;
      ro.disconnect();
      cancelAnimationFrame(animation);
      cancelAnimationFrame(raf);
      clearTimeout(still);
      root.removeEventListener("touchend", consumeTap);
      root.removeEventListener("wheel", wheel);
    };
  }, []);
  useEffect(() => {
    api.current?.update();
  }, [
    props.day,
    props.en,
    props.cities,
    props.visits.map((c) => c[0]).join(","),
  ]);
  useEffect(() => {
    if (props.initial) api.current?.initial(props.initial);
  }, [props.initial]);
  useEffect(() => {
    const { city, key, stamp } = props.action;
    if (key) api.current?.enter(key, city, stamp);
  }, [props.action]);
  return (
    <>
      <div className="atlas" ref={el}>
        <div className="sphere">
          <div className="aura" />
          <canvas />
          <canvas />
        </div>
        <div className="flat">
          <canvas />
        </div>
        <canvas />
      </div>
      {hint && (
        <div className="tip" style={{ left: hint.x, top: hint.y }}>
          {hint.visited && (
            <NotebookPen aria-label={t("写游记", "Write an entry")} />
          )}
          <span>{hint.label}</span>
        </div>
      )}
      {loading || err ? (
        <div className="loader">
          {err || t("正在加载地图…", "Loading map…")}
        </div>
      ) : null}
      {region && !stamping && (
        <>
          <button className="back" onClick={() => api.current.back()}>
            <Globe2 />
            {t("全览", "Overview")}
          </button>
          <div className="caption">
            <b>
              {new Intl.DisplayNames([props.en ? "en" : "zh-CN"], {
                type: "region",
              }).of(region)}
            </b>
            <small>
              {region === "CN"
                ? t("地市分区", "Prefecture regions")
                : region === "US"
                  ? t("县及同级区", "Counties & equivalents")
                  : region === "AU"
                    ? t("统计分区", "Statistical regions")
                    : region === "JP"
                      ? t("都道府县", "Prefectures")
                      : region === "CA"
                        ? t("经济区", "Economic regions")
                        : region === "BR"
                          ? t("中间地理区", "Intermediate regions")
                          : region === "AQ"
                            ? t("地理分区", "Geographic sectors")
                            : t("旅行分区", "Travel regions")}
            </small>
          </div>
        </>
      )}
      {!stamping && (
        <aside>
          <button
            className="round north"
            title={t("重置视角", "Reset")}
            onClick={() => api.current.reset()}
          >
            <Compass />
          </button>
          <div className="zoom">
            {[1.55, 1 / 1.55].map((x) => (
              <button
                key={x}
                aria-label={x > 1 ? "Zoom in" : "Zoom out"}
                onClick={() => api.current.scale(x)}
              >
                {x > 1 ? <Plus /> : <Minus />}
              </button>
            ))}
          </div>
        </aside>
      )}
    </>
  );
}
