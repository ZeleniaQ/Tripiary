import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, MapPin, Check } from "lucide-react";
import { Atlas } from "../atlas/atlas";
import type { City } from "../globe/earth";
import { VisitDate } from "../journal/memories";
const date = new Date();
const today = [
  date.getFullYear(),
  String(date.getMonth() + 1).padStart(2, "0"),
  String(date.getDate()).padStart(2, "0"),
].join("-");
export function Guide({ finish }: { finish: () => void }) {
  const [en, language] = useState(localStorage.lang === "en"),
    [step, next] = useState(0),
    [note, write] = useState(""),
    [day, setDay] = useState(today.slice(0, 7)),
    [cities, load] = useState<City[]>([]),
    [error, warn] = useState(false);
  const [action, send] = useState<{
    key: string;
    city?: City;
    stamp?: boolean;
  }>({ key: "" });
  const t = (zh: string, eng: string) => (en ? eng : zh);
  useEffect(() => {
    let alive = true;
    fetch("./cities.json")
      .then((r) => r.json())
      .then((c) => {
        if (alive) load(c);
      })
      .catch(() => warn(true));
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", esc);
    return () => {
      alive = false;
      window.removeEventListener("keydown", esc);
    };
  }, []);
  const city = cities.find((c) => c[0] === "1816670");
  const visited = cities.filter((c) =>
    [
      "1850147",
      "1609350",
      "1796236",
      ...(step >= 2 ? ["1816670"] : []),
    ].includes(c[0]),
  );
  return (
    <main
      className={
        "tour " + (localStorage.tripiaryTheme === "night" ? "" : "day")
      }
    >
      <div inert className={step ? "practice zoomed" : "practice"}>
        <Atlas
          action={action}
          onCity={() => {}}
          onRegion={() => {}}
          cities={cities}
          en={en}
          day={localStorage.tripiaryTheme !== "night"}
          visits={visited}
        />
      </div>
      <div className="topline">
        <strong>Tripiary</strong>
        <button
          onClick={() => {
            localStorage.lang = en ? "zh" : "en";
            language(!en);
          }}
        >
          {en ? "中文" : "English"}
        </button>
        <button onClick={finish}>{t("跳过", "Skip")}</button>
      </div>
      <section className="sheet lesson" aria-live="polite">
        <div className="progress">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={step >= i ? "on" : ""} />
          ))}
        </div>
        <small>{t("新手练习 · 不会保存", "Practice · Nothing is saved")}</small>
        {step === 0 && (
          <>
            <h2>{t("你的旅程，从一个点开始", "Start with a place")}</h2>
            <p>
              {t(
                "这张练习地图上已经点亮了上海、东京和曼谷。一起去北京，试着留下第一枚足迹。",
                "Shanghai, Tokyo and Bangkok are already lit up. Try adding Beijing and a journal entry.",
              )}
            </p>
            <button
              className="primary"
              disabled={!city && !error}
              onClick={() => {
                if (error) return finish();
                send({ key: "CN", city });
                next(1);
              }}
            >
              {error
                ? t("进入我的地图", "Open my map")
                : t("前往北京", "Explore Beijing")}
              <ArrowRight />
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <h2>{t("北京 · 中国", "Beijing · China")}</h2>
            <p>
              {t(
                "选第一次到访的年月。忘了具体哪天也没关系。",
                "Choose the month and year of your first visit. The day is optional.",
              )}
            </p>
            <VisitDate value={day} max={today} onChange={setDay} t={t} />
            <button
              className="primary"
              onClick={() => {
                send({ key: "CN", city, stamp: true });
                next(2);
              }}
            >
              <MapPin />
              {t("点亮北京", "Mark Beijing")}
            </button>
          </>
        )}
        {step === 2 && (
          <>
            <h2>{t("给北京写篇游记", "Write about Beijing")}</h2>
            <p>
              {t(
                "以后点开亮起的地方，就能写多篇游记，首次打卡日期会保留。",
                "Reopen any visited place to add more entries without changing your first visit.",
              )}
            </p>
            <textarea
              maxLength={240}
              value={note}
              placeholder={t("还记得那天的什么细节？", "What do you remember?")}
              onChange={(e) => write(e.target.value)}
            />
            <button
              className="primary"
              disabled={!note.trim()}
              onClick={() => next(3)}
            >
              <BookOpen />
              {t("预览游记", "Preview entry")}
            </button>
          </>
        )}
        {step === 3 && (
          <>
            <h2>{t("北京 · 中国", "Beijing · China")}</h2>
            <small>
              {t("首次到访", "First visit")} · {day}
            </small>
            <blockquote>{note}</blockquote>
            <p>
              {t(
                "练习完成。进入自己的地图后，拖动地球，点击国家或搜索地点开始记录。",
                "Drag the globe and select a country, or search for a place on your own map.",
              )}
            </p>
            <button className="primary" onClick={finish}>
              <Check />
              {t("进入我的地图", "Open my map")}
            </button>
          </>
        )}
      </section>
    </main>
  );
}
