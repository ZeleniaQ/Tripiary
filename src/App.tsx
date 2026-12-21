import { Guide } from "./onboarding/Guide";
import { clearGuestPhotos } from "./journal/memories";
import { cloud, photosEnabled } from "./features";
import { CloudAccount } from "./account/CloudAccount";
import { Account as LocalAccount } from "./account/Account";
import { api, type User } from "./account/client";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  BookOpen,
  Sun,
  Moon,
  Plus,
  Search,
  MapPin,
  Languages,
  X,
  Check,
  Trash2,
  Download,
  UserRound,
  ChevronRight,
} from "lucide-react";
import {
  migrate,
  firstVisit,
  changeStory,
  timeline,
  type Visit,
  type Legacy,
  type Story,
} from "./journal/journal";
import { Album, VisitDate, photos, PhotoStrip } from "./journal/memories";
import { Atlas } from "./atlas/atlas";
import type { City } from "./globe/earth";
import states from "./atlas/states.json";
const stateNames: Record<string, string[]> = states;
type Remap = Record<string, string>;
async function canonical(rows: Legacy[], map: Remap) {
  return Promise.all(
    rows.map(async (r) =>
      migrate(
        r,
        map,
        r.entries
          ? 0
          : await photos(r.id)
              .then((p) => p.length)
              .catch(() => 0),
      ),
    ),
  );
}
const province: Record<string, string> = {
  苏州: "Jiangsu",
  锦州: "Liaoning",
  伊春: "Heilongjiang",
  泰州: "Jiangsu",
  台州: "Zhejiang",
  宿州: "Anhui",
  福州: "Fujian",
  萍乡: "Jiangxi",
  吉安: "Jiangxi",
  宜春: "Jiangxi",
  抚州: "Jiangxi",
  滨州: "Shandong",
  玉林: "Guangxi",
  榆林: "Shaanxi",
  武威: "Gansu",
  陇南: "Gansu",
  晋州: "Hebei",
  凤城: "Liaoning",
  集安: "Jilin",
  新沂: "Jiangsu",
  无为: "Anhui",
  龙南: "Jiangxi",
  丰城: "Jiangxi",
  舞钢: "Henan",
  武冈: "Hunan",
  鹤山: "Guangdong",
  信宜: "Guangdong",
  合山: "Guangxi",
  凭祥: "Guangxi",
  彬州: "Shaanxi",
};
function visitId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (n, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0"),
  ).join("");
}
const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’' .-]/g, "")
    .trim();
const Account = cloud ? CloudAccount : LocalAccount;
export default function App() {
  const resume = useRef<City | null>(null);
  const [guide, showGuide] = useState(false);
  const guideKey = "tripiary.guide.seen";
  function dismissGuide() {
    showGuide(false);
    try {
      localStorage.setItem(guideKey, "1");
    } catch {
      // Browsing can continue even if the preference cannot be saved.
    }
  }
  const [session, change] = useState<User | null | undefined>();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api<User | null>("session")
      .then((account) => {
        change(account);
        if (account) {
          dismissGuide();
        } else {
          try {
            showGuide(localStorage.getItem(guideKey) !== "1");
          } catch {
            showGuide(true);
          }
        }
      })
      .catch(() => change(undefined))
      .finally(() => setReady(true));
  }, []);
  if (ready && guide) return <Guide finish={dismissGuide} />;
  if (!ready) return <main className="veil">Tripiary…</main>;
  return (
    <JournalMap
      key={session?.id || "guest"}
      user={session}
      change={change}
      resume={resume}
    />
  );
}
function JournalMap({
  resume,
  user,
  change,
}: {
  resume: { current: City | null };
  user: User | null | undefined;
  change: (u: User | null) => void;
}) {
  const version = useRef(user?.revision);
  const album = (id: string) => (user ? "account/" + user.id + "/" + id : id);
  const [en, lang] = useState(localStorage.lang === "en"),
    t = (zh: string, enText: string) => (en ? enText : zh);
  const mapping = useRef<Remap>({});
  const [changes, stage] = useState<string[] | undefined>(undefined);
  const [draft, write] = useState<Story | null>(null);
  const [placesTab, tab] = useState(false);
  const [origin, from] = useState("city");
  const [processing, working] = useState(false);
  const [day, setDay] = useState(true),
    [region, setRegion] = useState(""),
    [legacy, setLegacy] = useState<Record<string, City>>({}),
    [action, send] = useState<{ key: string; city?: City; stamp?: boolean }>({
      key: "",
    });
  const [cities, load] = useState<City[]>([]),
    [records, setRecords] = useState<Visit[]>([]),
    [panel, show] = useState(""),
    [query, search] = useState(""),
    [near, nearby] = useState<City[]>([]),
    [sel, select] = useState<City | null>(null),
    [status, sync] = useState("loading"),
    [msg, notify] = useState(""),
    [entry, edit] = useState<Visit | null>(null),
    [busy, lock] = useState(false),
    [err, error] = useState("");
  const toastTime = useRef<number>(0);
  const toast = (m: string) => {
    notify(m);
    clearTimeout(toastTime.current);
    toastTime.current = setTimeout(() => notify(""), 2600);
  };
  const data = records;
  const index = useMemo(
    () => new Map([...Object.values(legacy), ...cities].map((c) => [c[0], c])),
    [cities, legacy],
  );
  useEffect(() => {
    if (cities.length && records.some((r) => !index.has(r.city)))
      fetch("./legacy.json")
        .then((r) => r.json() as Promise<Record<string, City>>)
        .then(setLegacy)
        .catch(() => error("旧记录加载失败"));
  }, [cities, records]);
  const initial = useMemo(
    () =>
      !records.length
        ? undefined
        : index.get(
            records.slice().sort((a, b) => b.day.localeCompare(a.day))[0].city,
          ),
    [records, index],
  );
  const list = Array.from(new Set(data.map((r) => r.city)))
    .map((id) => index.get(id))
    .filter(Boolean) as City[];
  const loc = useMemo(
    () => new Intl.DisplayNames([en ? "en" : "zh-CN"], { type: "region" }),
    [en],
  );
  const country = (c: City) =>
      (loc.of(c[3]) || c[3]) +
      (en && c[3] === "CN" && province[c[2]] ? " · " + province[c[2]] : ""),
    name = (c: City) => (en ? c[1] : c[2] || c[1]);
  const regions = useMemo(
    () => Array.from(new Set(cities.map((c) => c[3]))).sort(),
    [cities],
  );
  const zhNames = useMemo(
    () => new Intl.DisplayNames(["zh-CN"], { type: "region" }),
    [],
  );
  const enNames = useMemo(
    () => new Intl.DisplayNames(["en"], { type: "region" }),
    [],
  );
  const foundRegion = query.trim()
    ? regions.find((k) =>
        [zhNames.of(k), enNames.of(k), k].some(
          (n) => n && norm(n) === norm(query),
        ),
      )
    : undefined;
  const labels = useMemo(
    () =>
      cities.map((c) => [
        norm(c[1]),
        c[2],
        norm(country(c)),
        c[3].toLowerCase().replace(/[’' .-]/g, ""),
      ]),
    [cities, en],
  );
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
  }, [en]);
  const [aliases, setAliases] = useState<string[][]>([]);
  const aliasQuery = norm(query).replace(/市$/, "");
  const aliasLabel = useMemo(() => {
    const results = new Map<string, string>();
    if (!aliasQuery) return results;
    for (const [to, a, b] of aliases) {
      if (aliasQuery === norm(a) || aliasQuery === b)
        results.set(to, en ? a : b);
    }
    return results;
  }, [aliasQuery, en, aliases]);
  const onlyVisited = near.length > 0 && near.every((a) => list.includes(a));
  const matches = useMemo(() => {
    if (!query.trim())
      return near.length
        ? near
        : [
            "1850147",
            "2988507",
            "5368361",
            "1816670",
            "1796236",
            "2643743",
            "5128581",
            "1880252",
            "2147714",
            "1609350",
            "1857910",
            "4887398",
          ]
            .map((id) => index.get(id)!)
            .filter(Boolean);
    const q = norm(query).replace(/市$/, "");
    const matchesAlias = new Set(aliasLabel.keys());
    const prefix = new Set(
      aliases
        .filter(
          ([, a, b]) =>
            q.length >= 2 && (norm(a).startsWith(q) || b.startsWith(q)),
        )
        .map(([to]) => to),
    );
    if (["tw", "taiwan", "台湾", "台湾省"].includes(q))
      for (const c of cities)
        if (
          (c[3] === "CN" && c[5] > 119.5 && c[4] < 25.6) ||
          (c[3] === "CN" && ["金门县", "澎湖县"].includes(c[2]))
        )
          matchesAlias.add(c[0]);
    const state = Object.keys(states).find(
      (ab) =>
        stateNames[ab].some(
          (n) => norm(n) === q || norm(n).replace(/州$/, "") === q,
        ) ||
        (ab.toLowerCase() === q && !foundRegion),
    );
    if (state)
      for (const c of cities)
        if (c[3] === "US" && c[7] === state) matchesAlias.add(c[0]);
    if (q === "hk") matchesAlias.add("1819729");
    if (q === "mo" || q === "macao") matchesAlias.add("1821274");
    let results: number[][] = [];
    labels.forEach(([a, b, d, e], i) => {
      const score = matchesAlias.has(cities[i][0])
        ? -1
        : foundRegion === cities[i][3]
          ? 2
          : a === q || b === q
            ? 0
            : a.startsWith(q) || b.startsWith(q) || prefix.has(cities[i][0])
              ? 1
              : e === q || d === q
                ? 2
                : a.includes(q) || b.includes(q) || d.includes(q)
                  ? 3
                  : 4;
      if (score < 4) results.push([score, i]);
    });
    return results
      .filter(([, i]) => !onlyVisited || near.includes(cities[i]))
      .sort((a, b) => a[0] - b[0])
      .slice(0, 150)
      .map((r) => cities[r[1]]);
  }, [
    query,
    near,
    labels,
    foundRegion,
    onlyVisited,
    aliases,
    aliasLabel,
    index,
  ]);
  useEffect(() => {
    let stop = false;
    lang(localStorage.lang === "en");
    setDay(localStorage.tripiaryTheme !== "night");
    import("./atlas/aliases.json")
      .then((m) => {
        if (!stop) setAliases(Object.values(m.default));
      })
      .catch(() => error("地名索引加载失败，请刷新"));
    const maps = fetch("./remap.json").then((r) => r.json() as Promise<Remap>);
    fetch("./cities.json")
      .then((r) => r.json() as Promise<City[]>)
      .then(load)
      .catch(() => error("城市数据加载失败，请刷新"));
    async function refresh() {
      try {
        mapping.current = await maps;
        if (stop) return;
        const rows = user
          ? user.rows
          : cloud
            ? []
            : JSON.parse(localStorage.trips || "[]");
        const items = await canonical(rows, mapping.current);
        if (!stop) {
          setRecords(items);
          sync(user ? "account" : "local");
        }
      } catch {
        sync("failed");
      }
    }
    refresh();

    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") show("");
    }
    window.addEventListener("keydown", esc);
    return () => {
      stop = true;

      window.removeEventListener("keydown", esc);
    };
  }, []);
  function openSearch(arr: City[] = []) {
    search("");
    nearby(arr);
    show("find");
  }
  function pick(c: City) {
    const existing = firstVisit(data, c[0]);
    select(c);
    send({ key: c[3], city: c });
    stage(undefined);
    working(false);
    write(null);
    edit(
      existing || { id: "", city: c[0], day: today().slice(0, 7), entries: [] },
    );
    show(existing ? "city" : user ? "edit" : "guest");
  }
  useEffect(() => {
    if (user && status === "account" && cities.length && resume.current) {
      const chosen = resume.current;
      resume.current = null;
      pick(chosen);
    }
  }, [user, status, cities]);
  function changeAccount(next: User | null) {
    if (!user && next) {
      resume.current = panel === "auth" ? sel : null;
      clearGuestPhotos();
    }
    change(next);
  }
  function openStory(v: Visit, story?: Story) {
    const c = index.get(v.city);
    if (!c) return;
    select(c);
    edit(v);
    stage(undefined);
    working(false);
    write(
      story || {
        id: visitId(),
        day: today(),
        note: "",
        created: Date.now(),
        photoCount: 0,
      },
    );
    from(panel === "book" ? "book" : "city");
    show("story");
    if (panel === "book") send({ key: c[3], city: c });
  }
  const here = sel ? data.filter((v) => v.city === sel[0]) : [];
  const first = sel ? firstVisit(data, sel[0]) : undefined;
  const feed = timeline(data);
  const count = changes?.length ?? draft?.photoCount ?? 0;
  const canWrite = !!(draft?.note.trim() || (photosEnabled && count));
  async function save(
    row: Visit,
    op: "checkin" | "save" | "delete" | "remove",
  ) {
    if (busy || processing) return;
    const fresh = op === "checkin",
      remove = op === "remove";
    const story = op === "save" || op === "delete" ? draft : null;
    if (op === "save" && !canWrite) return;

    lock(true);
    try {
      if (status === "loading" || status === "failed") throw Error();
      const previous = records;
      const duplicate = firstVisit(previous, row.city);
      if (fresh && duplicate) {
        setRecords(previous);
        edit(duplicate);
        show("city");
        return;
      }
      const base = previous.find((v) => v.id === row.id);
      if (!fresh && !base) throw Error("stale");
      const next = fresh
        ? { ...row, id: visitId() }
        : story
          ? changeStory(base!, { ...story, photoCount: count }, op === "delete")
          : base!;
      const rows = [
        ...(remove ? [] : [next]),
        ...previous.filter((v) => v.id !== next.id),
      ];
      if (user) {
        version.current = await api<number>("save", {
          id: user.id,
          revision: version.current,
          rows,
          entry: story?.id,
          images: op === "save" ? changes : undefined,
        });
      } else {
        if (op === "save" && changes && story) {
          await photos(story.id, changes);
        }

        if (remove || op === "delete") {
          const ids = remove ? next.entries.map((e) => e.id) : [story!.id];
          await Promise.all(
            ids.map((id) => photos(id, []).catch(() => undefined)),
          );
        }
      }
      setRecords(rows);
      if (fresh) {
        show("");
        const c = index.get(next.city)!;
        send({ key: c[3], city: c, stamp: true });
        setTimeout(() => toast(t("已留下足迹 · ", "Saved · ") + name(c)), 3100);
      } else {
        show(remove ? "" : origin);
        edit(next);
        write(null);
        stage(undefined);
        toast(
          remove || op === "delete"
            ? t("已删除", "Deleted")
            : user
              ? t("游记已保存", "Entry saved")
              : t("临时游记已添加", "Temporary entry added"),
        );
      }
    } catch (err) {
      if ((err as Error).message === "409")
        return toast(
          t(
            "其他设备上有更新。请复制草稿后刷新。",
            "Changes detected. Copy your draft and reload.",
          ),
        );
      if ((err as Error).message === "413")
        return toast(
          t(
            "记录容量已满，请导出备份。",
            "Storage limit reached. Export a backup.",
          ),
        );
      toast(
        t(
          "保存失败，请检查登录、存储空间或刷新后重试",
          "Unable to save. Check sign-in, storage or reload.",
        ),
      );
    } finally {
      lock(false);
    }
  }
  const cards = (items: ReturnType<typeof timeline>) =>
    items.map(({ visit, story }) => {
      const c = index.get(visit.city);
      if (!c) return null;
      return (
        <button
          className="journal-card"
          key={story.id}
          onClick={() => openStory(visit, story)}
        >
          <span className="journal-meta">
            <time>{story.day}</time>
            <small>
              <MapPin />
              {name(c)} · {loc.of(c[3])}
            </small>
          </span>
          {story.note && <span className="excerpt">{story.note}</span>}
          {!!story.photoCount && (
            <PhotoStrip id={album(story.id)} count={story.photoCount} en={en} />
          )}
        </button>
      );
    });
  const close = () => {
    if (!busy) show("");
  };
  return (
    <main className={(day ? "day " : "") + (region ? "mapped" : "")}>
      <Atlas
        cities={cities}
        visits={list}
        day={day}
        en={en}
        onCity={pick}
        onRegion={setRegion}
        initial={initial}
        action={action}
      />
      {err && <div className="toast">{err}</div>}
      <header>
        <div className="tools">
          <button
            className="round theme"
            title={
              day ? t("切换夜间", "Night mode") : t("切换白天", "Day mode")
            }
            onClick={() => {
              localStorage.tripiaryTheme = day ? "night" : "day";
              setDay(!day);
            }}
          >
            {day ? <Moon /> : <Sun />}
          </button>
          <button
            className="round"
            aria-label="English / 中文"
            onClick={() => {
              localStorage.lang = en ? "zh" : "en";
              lang(!en);
            }}
          >
            <Languages />
          </button>
          <button
            className="round"
            aria-label={t("设置", "Settings")}
            onClick={() => show("settings")}
          >
            {user ? (
              <strong className="initial" title={user.login}>
                {Array.from(user.login)[0].toUpperCase()}
              </strong>
            ) : (
              <UserRound />
            )}
          </button>
        </div>
      </header>
      <section className="summary">
        <h1>{t("我的足迹", "My travels")}</h1>
        <div className="stats">
          {[
            [list.length, t("地点", "Places")],
            [
              new Set(list.map((c) => c[3])).size,
              t("国家 / 地区", "Countries"),
            ],
            [new Set(list.map((c) => c[6])).size, t("大洲", "Continents")],
          ].map(([n, title]) => (
            <div key={title}>
              <strong>{n}</strong>
              <span>{title}</span>
            </div>
          ))}
        </div>
      </section>
      {!region && (
        <div className="guide">
          {t(
            "拖动旋转 · 点击国家展开地图",
            "Drag to rotate · Select a country",
          )}
        </div>
      )}
      <footer>
        <div className="dock">
          <button onClick={() => openSearch()}>
            <Search />
            {t("搜索", "Search")}
          </button>
          <button
            className="primary"
            onClick={() => openSearch(cities.filter((c) => c[3] === region))}
          >
            <MapPin />
            {t("留下足迹", "Add visit")}
          </button>
          <button
            onClick={() => {
              tab(false);
              show("book");
            }}
          >
            <BookOpen />
            {t("旅记", "Journal")}
          </button>
        </div>
      </footer>
      {panel && (
        <div
          className="veil"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section role="dialog" aria-modal="true" className="sheet">
            <button className="close" onClick={close} aria-label="Close">
              <X />
            </button>
            {panel === "guest" && sel && (
              <>
                <h2>{t("要保存这次足迹吗？", "Save this visit?")}</h2>
                <p>
                  {name(sel)} · {country(sel)}
                </p>
                <p>
                  {cloud
                    ? t(
                        "登录或注册后，足迹和文字游记会保存到云端。访客记录在刷新、关闭页面或登录后消失。",
                        "Sign in to save visits and notes online. Guest changes disappear on reload, close or sign-in.",
                      )
                    : t(
                        "登录或注册后，足迹、游记和照片会保存在本机账号里。选择访客打卡，刷新、关闭页面或登录后，本次临时记录就会消失。",
                        "Sign in or register to keep visits, entries and photos in a local account. Guest changes disappear when you reload, close this page or sign in.",
                      )}
                </p>
                {user === undefined ? (
                  <p>
                    {t(
                      "当前为静态版或账号服务不可用。",
                      "Account service unavailable in this build.",
                    )}
                  </p>
                ) : (
                  <button className="primary" onClick={() => show("auth")}>
                    <UserRound />
                    {t("登录 / 注册", "Sign in / Register")}
                  </button>
                )}
                <button
                  className={
                    user === undefined ? "primary" : "link guest-choice"
                  }
                  onClick={() => show("edit")}
                >
                  {t("依旧打卡", "Continue as guest")}
                </button>
              </>
            )}
            {panel === "auth" && (
              <>
                <h2>{t("登录 / 注册", "Sign in / Register")}</h2>
                <Account user={user} change={changeAccount} t={t} />
                <button className="link" onClick={() => show("guest")}>
                  {t("返回打卡", "Back to visit")}
                </button>
              </>
            )}
            {panel === "settings" && (
              <>
                <h2>{t("账号与设置", "Account & settings")}</h2>
                <Account user={user} change={changeAccount} t={t} />
                {status === "failed" && (
                  <p role="alert">
                    {t(
                      "无法加载足迹，请刷新。",
                      "Unable to load visits. Reload the page.",
                    )}
                  </p>
                )}
                <button
                  className="row"
                  onClick={async () => {
                    const a = document.createElement("a");
                    let backup;
                    try {
                      backup = await Promise.all(
                        records.map(async (r) => ({
                          ...r,
                          place: index.get(r.city),
                          entries: await Promise.all(
                            r.entries.map(async (s) => ({
                              ...s,
                              photos: photosEnabled
                                ? await photos(album(s.id))
                                : [],
                            })),
                          ),
                        })),
                      );
                    } catch {
                      toast(
                        t(
                          "相册读取失败，导出已停止",
                          "Album unavailable. Export stopped.",
                        ),
                      );
                      return;
                    }
                    a.href = URL.createObjectURL(
                      new Blob([JSON.stringify(backup, null, 2)], {
                        type: "application/json",
                      }),
                    );
                    a.download = "Tripiary.json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 500);
                  }}
                >
                  <Download />
                  {t("导出个人足迹", "Export personal visits")} (
                  {records.length})
                </button>
                <p className="credit">
                  Cities ·{" "}
                  <a href="https://www.geonames.org/" target="_blank">
                    GeoNames
                  </a>{" "}
                  (CC BY 4.0) / geonamescache
                  <br />
                  Maps · Natural Earth / DataV / U.S. Census Bureau
                  <br />
                  KOSTAT 2013 · three-globe relief
                  <br /> ABS 2021 · IBGE · Statistics Canada · geoBoundaries
                </p>
              </>
            )}
            {panel === "find" && (
              <>
                <h2>{t("探索地点", "Explore places")}</h2>
                <label className="input">
                  <Search />
                  <input
                    autoFocus={!near.length}
                    placeholder={t(
                      "搜索城市、国家或地区",
                      "Search city or country",
                    )}
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <p>
                  {query
                    ? t("搜索结果", "Results")
                    : near.length
                      ? onlyVisited
                        ? t("已打卡", "Visited")
                        : t("当前地图", "On this map")
                      : t("热门城市", "Popular cities")}
                </p>
                <div className="scroll">
                  {foundRegion && !onlyVisited && (
                    <button
                      className="row"
                      onClick={() => {
                        show("");
                        send({ key: foundRegion });
                      }}
                    >
                      <MapPin />
                      {loc.of(foundRegion)} · {t("展开地图", "Open map")}
                    </button>
                  )}
                  {matches.map((c) => (
                    <button key={c[0]} className="row" onClick={() => pick(c)}>
                      <MapPin />
                      <div>
                        {name(c)}
                        <small>
                          {aliasLabel.has(c[0]) &&
                          aliasLabel.get(c[0]) !== name(c)
                            ? aliasLabel.get(c[0]) + " → " + name(c) + " · "
                            : ""}
                          {country(c)}{" "}
                          {c[3] === "US" && c[7]
                            ? " · " + (stateNames[c[7]]?.[en ? 0 : 1] || c[7])
                            : ""}{" "}
                        </small>
                      </div>
                      {list.includes(c) ? <Check /> : <ChevronRight />}
                    </button>
                  ))}
                  {!foundRegion && !matches.length && (
                    <p>
                      {t(
                        "没有找到，试试英文名",
                        "No match. Try another spelling.",
                      )}
                    </p>
                  )}
                </div>
              </>
            )}
            {panel === "book" && (
              <>
                <h2>{t("旅行游记", "Travel journal")}</h2>
                <div className="journal-tabs">
                  <button aria-pressed={!placesTab} onClick={() => tab(false)}>
                    {t("按时间", "Timeline")} · {feed.length}
                  </button>
                  <button aria-pressed={placesTab} onClick={() => tab(true)}>
                    {t("已打卡", "Places")} · {list.length}
                  </button>
                </div>

                {placesTab ? (
                  <div className="scroll">
                    {list
                      .slice()
                      .sort((a, b) =>
                        firstVisit(data, b[0]).day.localeCompare(
                          firstVisit(data, a[0]).day,
                        ),
                      )
                      .map((c) => (
                        <button
                          key={c[0]}
                          className="row"
                          onClick={() => pick(c)}
                        >
                          <MapPin />
                          <div>
                            {name(c)} · {loc.of(c[3])}
                            <small>
                              {t("首次打卡", "First visit")} ·{" "}
                              {firstVisit(data, c[0]).day}
                            </small>
                          </div>
                          <ChevronRight />
                        </button>
                      ))}
                  </div>
                ) : (
                  <div className="scroll">
                    {cards(feed)}
                    {!feed.length && (
                      <p>
                        {list.length
                          ? t(
                              "打开已打卡的地点，写下第一篇游记。",
                              "Choose a visited place to start writing.",
                            )
                          : t(
                              "打卡后就可以写游记了。",
                              "Check in to start a journal.",
                            )}
                      </p>
                    )}
                  </div>
                )}
                <button
                  className="primary"
                  onClick={() =>
                    list.length ? openSearch(list) : openSearch()
                  }
                >
                  <Plus />
                  {list.length
                    ? t("选择地点写游记", "Write an entry")
                    : t("留下足迹", "Add visit")}
                </button>
              </>
            )}
            {panel === "city" && sel && first && (
              <>
                <h2>{name(sel)}</h2>
                <p className="first-visit">
                  <MapPin />
                  {country(sel)} · {t("首次打卡", "First visit")}{" "}
                  {!user && t(" · 临时记录", " · Temporary")} {first.day}
                </p>
                <h3>
                  {t("旅行游记", "Travel journal")} · {timeline(here).length}
                </h3>
                <div className="scroll">{cards(timeline(here))}</div>
                {!timeline(here).length && (
                  <p>
                    {cloud
                      ? t(
                          "这里还没有游记，写下第一段回忆吧。",
                          "Write your first memory here.",
                        )
                      : t(
                          "这里还没有游记。可以写一段文字，也可以只放照片。",
                          "Add your first note or photo here.",
                        )}
                  </p>
                )}
                <button className="primary" onClick={() => openStory(first)}>
                  <Plus />
                  {t("写游记", "New entry")}
                </button>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        cloud
                          ? t(
                              "删除这次打卡及所有关联的游记？",
                              "Delete this visit and its entries?",
                            )
                          : t(
                              "删除这次打卡和关联的所有游记及照片？",
                              "Delete this visit and its entries and photos?",
                            ),
                      )
                    )
                      save(first, "remove");
                  }}
                >
                  <Trash2 />
                  {t("删除打卡", "Delete visit")}
                </button>
              </>
            )}
            {panel === "edit" && entry && sel && !entry.id && (
              <>
                <h2>{name(sel)}</h2>
                <p>
                  {country(sel)} · {t("首次打卡", "First visit")}{" "}
                  {!user && t(" · 临时记录", " · Temporary")}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(entry, "checkin");
                  }}
                >
                  <VisitDate
                    value={entry.day}
                    max={today()}
                    t={t}
                    onChange={(day) => edit({ ...entry, day })}
                  />
                  <button className="primary" disabled={busy}>
                    <Check />
                    {t("留下足迹", "Add visit")}
                  </button>
                </form>
              </>
            )}
            {panel === "story" && entry && sel && draft && (
              <>
                {!user && (
                  <p>
                    {t(
                      "访客游记仅本次打开有效。",
                      "Guest entries last only for this page session.",
                    )}
                  </p>
                )}
                <button
                  className="crumb"
                  disabled={busy || processing}
                  onClick={() => show(origin)}
                >
                  ‹ {t("旅行游记", "Travel journal")}
                </button>
                <h2>
                  {name(sel)} · {loc.of(sel[3])}
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(entry, "save");
                  }}
                >
                  <label>
                    {t("游记日期", "Journal date")}
                    <input
                      required
                      type={draft.day.length === 7 ? "month" : "date"}
                      max={today().slice(0, draft.day.length === 7 ? 7 : 10)}
                      value={draft.day}
                      onChange={(e) => write({ ...draft, day: e.target.value })}
                    />
                  </label>
                  <label>
                    {t("文字", "Notes")}
                    <textarea
                      rows={4}
                      placeholder={t(
                        "今天想记住什么？",
                        "What do you want to remember?",
                      )}
                      maxLength={10000}
                      value={draft.note}
                      onChange={(e) =>
                        write({ ...draft, note: e.target.value })
                      }
                    />
                  </label>
                  {!photosEnabled ? (
                    <div className="album">
                      <button
                        type="button"
                        className="attach"
                        onClick={() =>
                          toast(
                            t(
                              "照片上传暂未开放",
                              "Photo uploads are not available yet.",
                            ),
                          )
                        }
                      >
                        {t("添加照片 · 暂未开放", "Add photo · Coming soon")}
                      </button>
                    </div>
                  ) : (
                    <Album
                      key={draft.id}
                      id={album(draft.id)}
                      change={stage}
                      working={working}
                      t={t}
                    />
                  )}
                  {!canWrite && (
                    <p className="guidance">
                      {cloud
                        ? t("请填写游记文字。", "Write a note to save.")
                        : t(
                            "至少写一段文字或添加一张照片。",
                            "Add a note or at least one photo.",
                          )}
                    </p>
                  )}
                  <button
                    className="primary"
                    disabled={!draft.day || busy || processing || !canWrite}
                  >
                    <Check />
                    {t("保存游记", "Save entry")}
                  </button>
                </form>
                {entry.entries.some((s) => s.id === draft.id) && (
                  <button
                    className="link"
                    disabled={busy || processing}
                    onClick={() => {
                      if (
                        confirm(
                          cloud
                            ? t(
                                "删除这篇游记？首次打卡会保留。",
                                "Delete this entry and keep the visit?",
                              )
                            : t(
                                "删除这篇游记和关联照片？首次打卡会保留。",
                                "Delete this entry and photos? Your first visit stays.",
                              ),
                        )
                      )
                        save(entry, "delete");
                    }}
                  >
                    <Trash2 />
                    {t("删除游记", "Delete entry")}
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      )}
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </main>
  );
}
