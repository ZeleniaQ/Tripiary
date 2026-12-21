export type City = [
  string,
  string,
  string,
  string,
  number,
  number,
  string,
  string,
];
export type View = { lat: number; lon: number; k: number };
const D = Math.PI / 180;
export function project(c: City, v: View) {
  const a = c[4] * D,
    b = (c[5] - v.lon) * D,
    l = v.lat * D,
    y = Math.sin(a),
    z = Math.cos(a) * Math.cos(b);
  return [
    Math.cos(a) * Math.sin(b),
    z * Math.sin(l) - y * Math.cos(l),
    z * Math.cos(l) + y * Math.sin(l),
  ];
}
export function inverse(x: number, y: number, v: View) {
  const r = x * x + y * y;
  if (r > 1) return null;
  const z = Math.sqrt(1 - r),
    a = v.lat * D;
  return [
    Math.asin(z * Math.sin(a) - y * Math.cos(a)) / D,
    ((Math.atan2(x, z * Math.cos(a) + y * Math.sin(a)) / D + v.lon + 540) %
      360) -
      180,
  ];
}
// Project a cartographic relief onto the orthographic sphere. Both the relief
// mask and borders use the same vector coordinates at the date line.
export async function texture(
  world: Record<string, number[][][]>,
  water: import("../atlas/geo").Water,
) {
  const c = document.createElement("canvas"),
    W = 4096,
    H = 2048;
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const elevation = new Image();
  elevation.src = "./relief.png";
  await elevation.decode();
  ctx.drawImage(elevation, 0, 0, W, H);
  const alt = ctx.getImageData(0, 0, W, H).data;
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = "round";
  for (const [code, rings] of Object.entries(world)) {
    const p = new Path2D();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const x = ((ring[i][0] + 180) * W) / 360,
          y = ((90 - ring[i][1]) * H) / 180;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
    }
    const id = (code.charCodeAt(0) * 7 + code.charCodeAt(1) * 3) % 5;
    ctx.fillStyle = "rgb(" + (id + 1) * 40 + ",100,100)";
    ctx.fill(p, "evenodd");
  }
  ctx.save();
  ctx.setTransform(W / 360, 0, 0, -H / 180, W / 2, H / 2);
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  for (const [, , size, , , rings] of water.lakes) {
    if (size < 300) continue;
    ctx.beginPath();
    for (const ring of rings) {
      ctx.moveTo(...ring[0]);
      for (const p of ring) ctx.lineTo(...p);
      ctx.closePath();
    }
    ctx.fill("evenodd");
  }
  ctx.restore();
  const mask = ctx.getImageData(0, 0, W, H).data;
  const day = new Uint8ClampedArray(mask.length),
    night = new Uint8ClampedArray(mask.length);
  const palette = [
    [160, 211, 169],
    [201, 223, 163],
    [139, 204, 177],
    [180, 222, 183],
    [220, 224, 166],
  ];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        lat = Math.abs(y / H - 0.5) * 180;
      const noise =
        (((x * 961748927) ^ (y * 1073676287) ^ (x * y * 4271)) & 255) / 255 -
        0.5;
      const land = mask[i + 3] > 125;
      let a = 0,
        b = 0,
        e = 0;
      if (land) {
        const [r, g, h] =
          palette[Math.max(0, Math.min(4, Math.round(mask[i] / 40) - 1))];
        const z = alt[i] / 255,
          high = Math.min(1, z * 1.4),
          snow = Math.max(
            Math.min(1, (lat - 63) / 12),
            Math.min(1, Math.max(0, z - 0.46) * 2.4),
          );
        const ridge =
          alt[i - 8] - alt[i + 8] + alt[i - 4 * W * 2] - alt[i + 4 * W * 2] ||
          0;
        const grain = noise * 7 + Math.max(-35, Math.min(35, ridge * 0.54));
        a = (r + (222 - r) * high) * (1 - snow) + 246 * snow + grain;
        b = (g + (194 - g) * high) * (1 - snow) + 251 * snow + grain;
        e = (h + (144 - h) * high) * (1 - snow) + 244 * snow + grain;
      } else {
        const line = (x * 24) % W < 38 || (y * 12) % H < 19 ? 8 : 0;
        const t = (lat / 90) * 18 + noise * 5 + line;
        a = 70 + t;
        b = 176 + t;
        e = 202 + t;
      }
      day[i] = a;
      day[i + 1] = b;
      day[i + 2] = e;
      night[i] = land ? a * 0.34 : 11 + noise * 5;
      night[i + 1] = land ? b * 0.56 : 46 + noise * 5;
      night[i + 2] = land ? e * 0.63 + 12 : 78 + noise * 5;
    }
  return { day, night };
}
export function draw(
  c: HTMLCanvasElement,
  tex: Uint8ClampedArray,
  v: View,
  quick: boolean,
  diameter: number,
) {
  const width = c.clientWidth,
    h = c.clientHeight;
  if (!width || !h) return;
  const d = Math.min(
    quick ? 0.65 : 2,
    (quick ? 420 : 1500) / Math.min(width, h),
    devicePixelRatio,
  );
  c.width = Math.round(width * d);
  c.height = Math.round(h * d);
  const ctx = c.getContext("2d")!,
    frame = ctx.createImageData(c.width, c.height),
    o = frame.data;
  const s = Math.sin(v.lat * D),
    t = Math.cos(v.lat * D),
    lon = v.lon / 360 + 0.5;
  const R = diameter * d * v.k * 0.5;
  for (let py = 0; py < c.height; py++) {
    const y = (py + 0.5 - c.height / 2) / R;
    for (let px = 0; px < c.width; px++) {
      const x = (px + 0.5 - c.width / 2) / R,
        f = 1 - x * x - y * y;
      if (f < 0) continue;
      const z = Math.sqrt(f),
        ix =
          (4096 * (1 + lon + Math.atan2(x, z * t + y * s) / (2 * Math.PI))) &
          4095,
        iy = Math.min(
          2047,
          (2048 * (0.5 - Math.asin(z * s - y * t) / Math.PI)) | 0,
        );
      const j = (iy * 4096 + ix) * 4,
        i = (py * c.width + px) * 4;
      const light = 0.79 + 0.23 * z - 0.125 * y - 0.084 * x,
        edge = (1 - z) ** 3 * (0.89 - 0.42 * y - 0.21 * x),
        rim = Math.exp(-19 * z);
      o[i] = tex[j] * light + edge * 43 + rim * 85;
      o[i + 1] = tex[j + 1] * light + edge * 57 + rim * 93;
      o[i + 2] = tex[j + 2] * light + edge * 71 + rim * 97;
      o[i + 3] = 255;
    }
  }
  ctx.putImageData(frame, 0, 0);
}
