import { api } from "../account/client";
import { useEffect, useState, useRef } from "react";
import { X, ImagePlus } from "lucide-react";

type Translate = (zh: string, en: string) => string;
export function VisitDate({
  value,
  max,
  onChange,
  t,
}: {
  value: string;
  max: string;
  onChange: (v: string) => void;
  t: Translate;
}) {
  const [y, m, d = ""] = value.split("-");
  const range = (n: number) =>
    Array.from({ length: n }, (_, i) => String(i + 1).padStart(2, "0"));
  function days(year: string, month: string) {
    return year + "-" + month === max.slice(0, 7)
      ? Number(max.slice(8))
      : new Date(+year, +month, 0).getDate();
  }
  function set(year: string, month: string, date: string) {
    const ym = [year + "-" + month, max.slice(0, 7)].sort()[0];
    const n = days(ym.slice(0, 4), ym.slice(5));
    onChange(ym + (date && +date <= n ? "-" + date : ""));
  }
  return (
    <div className="month">
      <label>
        {t("月", "Month")}
        <select value={m} onChange={(e) => set(y, e.target.value, d)}>
          {range(12).map((mm) => (
            <option key={mm} disabled={y + "-" + mm > max}>
              {mm}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("日（选填）", "Day (optional)")}
        <select value={d} onChange={(e) => set(y, m, e.target.value)}>
          <option value="">—</option>
          {range(days(y, m)).map((dd) => (
            <option key={dd}>{dd}</option>
          ))}
        </select>
      </label>
      <label>
        {t("年", "Year")}
        <select value={y} onChange={(e) => set(e.target.value, m, d)}>
          {Array.from(
            { length: 150 },
            (_, i) => Number(max.slice(0, 4)) - i,
          ).map((yy) => (
            <option key={yy}>{yy}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

// Never persist new guest photos. A temporary edit can shadow a legacy album.
const temporary = new Map<string, string[]>();
export function clearGuestPhotos() {
  temporary.clear();
}
export async function photos(id: string, write?: string[]): Promise<string[]> {
  if (id.startsWith("account/")) {
    const [, owner, entry] = id.split("/");
    if (write) throw Error("Account photos are saved with entries");
    return api<string[]>("photos", { id: owner, entry });
  }
  if (write !== undefined) temporary.set(id, write);
  if (temporary.has(id)) return temporary.get(id)!;
  // Read albums from the previous release only when the new store has no record.
  const stored = await guestAlbum("Tripiary-photos", id);
  if (stored !== undefined) return stored;
  const oldKey = "LumaTerra-photos";
  if (
    indexedDB.databases &&
    !(await indexedDB.databases()).some((db) => db.name === oldKey)
  )
    return [];
  return (await guestAlbum(oldKey, id)) ?? [];
}
function guestAlbum(name: string, id: string): Promise<string[] | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("albums");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("albums", "readonly");
      const store = tx.objectStore("albums");
      // An empty album keeps deleted legacy photos from reappearing.
      const op = store.get(id);
      tx.oncomplete = () => {
        db.close();
        resolve(op.result as string[] | undefined);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
async function thumbnail(file: File) {
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(k * img.naturalWidth));
    canvas.height = Math.max(1, Math.round(k * img.naturalHeight));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.84);
    if (!data.startsWith("data:image/jpeg")) throw Error();
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function Album({
  id,
  t,
  change,
  working,
}: {
  id: string;
  t: Translate;
  change: (a: string[]) => void;
  working: (busy: boolean) => void;
}) {
  const [items, set] = useState<string[]>([]),
    [preview, view] = useState(""),
    [waiting, wait] = useState(true),
    [error, warn] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    let ok = true;
    photos(id)
      .then((a) => {
        if (ok) {
          set(a);
          wait(false);
        }
      })
      .catch(() => {
        if (ok)
          warn(
            t("此浏览器无法读取相册。", "Albums unavailable in this browser."),
          );
      });
    return () => {
      ok = false;
      active.current = false;
    };
  }, [id]);
  function modify(next: string[]) {
    set(next);
    change(next);
  }
  async function add(files: File[]) {
    if (!files.length) return;
    wait(true);
    working(true);
    warn("");
    try {
      const batch = [];
      for (const file of files) batch.push(await thumbnail(file));
      if (active.current) modify([...items, ...batch]);
    } catch {
      if (active.current)
        warn(
          t("有照片无法读取，请换用 JPG 或 PNG。", "Try a JPEG or PNG photo."),
        );
    } finally {
      if (active.current) {
        wait(false);
        working(false);
      }
    }
  }
  return (
    <div className="album">
      <input
        ref={input}
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          add(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      {items.map((src, i) => (
        <div key={i}>
          <button type="button" onClick={() => view(src)}>
            <img src={src} alt={t("旅途照片", "Trip photo") + " " + (i + 1)} />
          </button>
          <button
            className="discard"
            disabled={waiting}
            type="button"
            aria-label={t("移除照片", "Remove photo")}
            onClick={() => modify(items.filter((_, j) => i !== j))}
          >
            <X size={14} />
          </button>
        </div>
      ))}
      <button
        className="attach"
        disabled={waiting}
        type="button"
        onClick={() => input.current?.click()}
      >
        <ImagePlus size={21} />
        {t("添加照片", "Add photo")}
      </button>
      <small>
        {error ||
          (id.startsWith("account/")
            ? t(
                "照片随游记保存到本机账号。",
                "Photos are saved to your local account.",
              )
            : t(
                "访客照片仅本次打开有效。",
                "Guest photos last only for this page session.",
              ))}
      </small>
      {preview && (
        <button className="lightbox" type="button" onClick={() => view("")}>
          <img src={preview} alt={t("点击关闭", "Tap to close")} />
          <X />
        </button>
      )}
    </div>
  );
}
export function PhotoStrip({
  id,
  count,
  en,
}: {
  id: string;
  count: number;
  en: boolean;
}) {
  const [images, update] = useState<string[] | null>(null);
  useEffect(() => {
    let alive = true;
    photos(id)
      .then((a) => {
        if (alive) update(a);
      })
      .catch(() => {
        if (alive) update([]);
      });
    return () => {
      alive = false;
    };
  }, [id, count]);
  if (images && !images.length)
    return (
      <small>{en ? "Photos on the original device" : "照片保存在原设备"}</small>
    );
  return (
    <span className="thumbs">
      {images?.slice(0, 3).map((src, i) => (
        <img key={i} src={src} alt="" />
      ))}
      {count > 3 && <b>+{count - 3}</b>}
    </span>
  );
}
