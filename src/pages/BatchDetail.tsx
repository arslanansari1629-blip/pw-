import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getBatchLive, type Batch } from "../data/catalog";
import { fetchAryaVidyaKhazana, fetchAryaVidyaSubjectContent, type ApiKhazanaItem } from "../lib/contentApi";
import { StarRating } from "../components/StarRating";
import { PlayIcon, FileIcon, SearchIcon } from "../components/Icons";
import { DashboardLayout } from "../components/Layout";

const TYPE_LABEL: Record<string, string> = {
  video: "Video",
  notes: "Notes",
  dpp: "DPP",
  test: "Quiz",
};

type LoadState = "loading" | "ready" | "error";
type Tab = "subjects" | "khazana";
type SearchType = "lectures" | "dpp" | "notes" | "quiz";
type ContentTab = "chapters" | "extra" | "material" | "notes";

// Subject icon mapping — returns a colored gradient + emoji-style label
function getSubjectStyle(name: string): { gradient: string; abbr: string } {
  const n = name.toLowerCase();
  if (n.includes("physics") || n.includes("science")) return { gradient: "linear-gradient(135deg,#4facfe,#00f2fe)", abbr: "Ph" };
  if (n.includes("chemistry")) return { gradient: "linear-gradient(135deg,#43e97b,#38f9d7)", abbr: "Ch" };
  if (n.includes("math")) return { gradient: "linear-gradient(135deg,#fa709a,#fee140)", abbr: "Ma" };
  if (n.includes("biology")) return { gradient: "linear-gradient(135deg,#a8edea,#fed6e3)", abbr: "Bi" };
  if (n.includes("hindi")) return { gradient: "linear-gradient(135deg,#ff9a9e,#fad0c4)", abbr: "Hi" };
  if (n.includes("english")) return { gradient: "linear-gradient(135deg,#a18cd1,#fbc2eb)", abbr: "En" };
  if (n.includes("sanskrit")) return { gradient: "linear-gradient(135deg,#84fab0,#8fd3f4)", abbr: "Sa" };
  if (n.includes("social")) return { gradient: "linear-gradient(135deg,#fccb90,#d57eeb)", abbr: "Sc" };
  if (n.includes("computer")) return { gradient: "linear-gradient(135deg,#667eea,#764ba2)", abbr: "Co" };
  if (n.includes("economic")) return { gradient: "linear-gradient(135deg,#f093fb,#f5576c)", abbr: "Ec" };
  return { gradient: "linear-gradient(135deg,#5ee7df,#b490ca)", abbr: name.slice(0, 2).toUpperCase() };
}

export function BatchDetail() {
  const { id = "" } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [tab, setTab] = useState<Tab>("subjects");
  const [searchType, setSearchType] = useState<SearchType>("lectures");
  const [searchQuery, setSearchQuery] = useState("");
  const [contentTab, setContentTab] = useState<ContentTab>("chapters");
  const [khazana, setKhazana] = useState<ApiKhazanaItem[]>([]);
  const [khazanaLoading, setKhazanaLoading] = useState(false);
  const [subjectLectures, setSubjectLectures] = useState<Record<string, Record<string, import("../data/catalog").Lecture[]>>>({});
  const [subjectContentError, setSubjectContentError] = useState<string>("");
  const [subjectLecturesLoading, setSubjectLecturesLoading] = useState(false);

  // Fetch batch content on mount / when id changes.
  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setBatch(null);
    setSelectedSubject("");
    setErrorMsg("");
    setKhazana([]);
    setTab("subjects");

    getBatchLive(id)
      .then((b) => {
        if (cancelled) return;
        setBatch(b);
        setSelectedSubject(b.subjects[0]?.id ?? "");
        setContentTab("chapters");
        setState("ready");
      })
      .catch((err: any) => {
        if (cancelled) return;
        setErrorMsg(err?.message ?? "Failed to load batch content");
        setState("error");
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Fetch subject lecture items (videos, notes, DPPs, quizzes) when subject is selected
  useEffect(() => {
    if (!id || !selectedSubject) return;
    if (subjectLectures[selectedSubject]) return;
    let cancelled = false;
    setSubjectLecturesLoading(true);
    setSubjectContentError("");
    fetchAryaVidyaSubjectContent(id, selectedSubject)
      .then((content) => {
        if (!cancelled || !content) return;
        // Map lectures to internal Lecture type, keyed by ${subjectId}__${topicId}
        const mapped: Record<string, import("../data/catalog").Lecture[]> = {};
        for (const [key, ls] of Object.entries(content.lectures)) {
          mapped[key] = ls.map((l) => ({
            id: l.id,
            title: l.title,
            duration: l.duration,
            type: l.contentType === "notes" ? "notes" : l.contentType === "dpp" ? "dpp" : l.contentType === "test" ? "test" : "video",
            done: l.isDone,
            videoId: l.videoId,
            subjectId: l.subjectId,
            topicId: l.topicId,
            video_url: l.video_url,
            video_name: l.video_name,
            video_img: l.video_img,
            image: l.image,
            findKey: l.findKey,
            schedule_id: l.schedule_id,
            lecture_type: l.lecture_type,
            urlType: l.urlType,
            isLive: l.isLive,
            sammy_play: l.sammy_play,
          }));
        }
        console.log("[PW] Subject content loaded:", selectedSubject, "topics:", content.topics.length, "lectureKeys:", Object.keys(content.lectures).length, "totalItems:", Object.values(content.lectures).reduce((s: number, a: any[]) => s + a.length, 0));
        setSubjectLectures((prev) => ({ ...prev, [selectedSubject]: mapped as Record<string, import("../data/catalog").Lecture[]> }));
      })
      .catch((err: any) => {
        if (!cancelled) {
          console.error("[PW] Subject content fetch failed:", err?.message ?? err);
          setSubjectContentError(err?.message ?? "Failed to load subject content");
        }
      })
      .finally(() => {
        if (!cancelled) setSubjectLecturesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, selectedSubject]);

  // Fetch khazana when tab is opened or batch changes.
  useEffect(() => {
    if (tab !== "khazana" || !id || !batch) return;
    if (khazana.length > 0) return;
    let cancelled = false;
    setKhazanaLoading(true);
    fetchAryaVidyaKhazana(id)
      .then((items) => {
        if (!cancelled) setKhazana(items);
      })
      .catch(() => {
        if (!cancelled) setKhazana([]);
      })
      .finally(() => {
        if (!cancelled) setKhazanaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, id, batch, khazana.length]);

  const subject = useMemo(
    () => batch?.subjects.find((s) => s.id === selectedSubject) ?? batch?.subjects[0],
    [batch, selectedSubject]
  );

  // Merge topics with fetched lecture items — each topic gets its lectures
  const mergedSubject = useMemo(() => {
    if (!subject) return null;
    const slMap = subjectLectures[subject.id] ?? {};
    const chapters = subject.chapters.map((ch) => {
      const lectures = slMap[`${subject.id}__${ch.id}`] ?? ch.lectures;
      return { ...ch, lectures: lectures ?? ch.lectures };
    });
    return { ...subject, chapters };
  }, [subject, subjectLectures]);

  // Filter lectures by search type and query
  const filteredLectures = useMemo(() => {
    if (!mergedSubject) return [];
    return mergedSubject.chapters.flatMap((ch) =>
      ch.lectures
        .filter((lec) => {
          if (searchType === "lectures" && lec.type !== "video") return false;
          if (searchType === "dpp" && lec.type !== "dpp") return false;
          if (searchType === "notes" && lec.type !== "notes") return false;
          if (searchType === "quiz" && lec.type !== "test") return false;
          if (searchQuery && !lec.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
          return true;
        })
        .map((lec) => ({ ...lec, chapterName: ch.name, chapterId: ch.id }))
    );
  }, [mergedSubject, searchType, searchQuery]);

  if (state === "loading") {
    return (
      <DashboardLayout>
        <main className="wrap av-main">
          <div className="av-loader">
            <div className="av-spinner" />
            <p>Loading batch content…</p>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  if (state === "error" || !batch) {
    return (
      <DashboardLayout>
        <main className="wrap av-main">
          <div className="av-error">
            <p className="av-error__title">Could not load batch content.</p>
            <p className="av-error__msg">{errorMsg}</p>
            <Link to="/batches" className="av-btn av-btn--primary">
              Back to batches
            </Link>
          </div>
        </main>
      </DashboardLayout>
    );
  }

  const totalLectures = batch.subjects.reduce(
    (a, s) => a + s.chapters.reduce((b, c) => b + c.lectures.length, 0),
    0
  );

  return (
    <DashboardLayout>
      <main className="wrap av-main">
        <Link to="/batches" className="av-back">
          ← All batches
        </Link>

        {/* Batch header */}
        <div className="av-hero">
          <div className="av-hero__badge">{batch.tag} · {batch.exam}</div>
          <h1 className="av-hero__title">{batch.title}</h1>
          <p className="av-hero__desc">{batch.description}</p>
          <div className="av-hero__stats">
            <span className="av-hero__stat">
              <strong>{batch.subjects.length}</strong> Subjects
            </span>
            <span className="av-hero__stat">
              <strong>{totalLectures}</strong> Lectures
            </span>
            <span className="av-hero__stat">
              <StarRating value={batch.rating} count={batch.students} />
            </span>
          </div>
        </div>

        {/* Tab bar: Subjects / Khazana */}
        <div className="av-tabbar">
          <button
            className={"av-tabbar__btn" + (tab === "subjects" ? " active" : "")}
            onClick={() => setTab("subjects")}
          >
            Subjects
          </button>
          <button
            className={"av-tabbar__btn" + (tab === "khazana" ? " active" : "")}
            onClick={() => setTab("khazana")}
          >
            Khazana
          </button>
        </div>

        {/* Subjects tab */}
        {tab === "subjects" && (
          <>
            {/* Search bar with type tabs */}
            <div className="av-searchbar">
              <div className="av-searchbar__types">
                <button
                  className={"av-searchbar__type" + (searchType === "lectures" ? " active" : "")}
                  onClick={() => setSearchType("lectures")}
                >
                  Search for Lectures
                </button>
                <button
                  className={"av-searchbar__type" + (searchType === "dpp" ? " active" : "")}
                  onClick={() => setSearchType("dpp")}
                >
                  Search for DPPs
                </button>
                <button
                  className={"av-searchbar__type" + (searchType === "notes" ? " active" : "")}
                  onClick={() => setSearchType("notes")}
                >
                  Search for Notes
                </button>
                <button
                  className={"av-searchbar__type" + (searchType === "quiz" ? " active" : "")}
                  onClick={() => setSearchType("quiz")}
                >
                  Search for Quizzes
                </button>
              </div>
              <div className="av-searchbar__input">
                <SearchIcon />
                <input
                  type="text"
                  placeholder={`Search ${searchType}...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Subject cards grid */}
            <div className="av-subject-grid">
              {batch.subjects.map((s) => {
                const style = getSubjectStyle(s.name);
                const lecCount = s.chapters.reduce((a, c) => a + c.lectures.length, 0);
                return (
                  <button
                    key={s.id}
                    className={"av-subject-card" + (s.id === subject?.id ? " active" : "")}
                    onClick={() => setSelectedSubject(s.id)}
                  >
                    <div className="av-subject-card__icon" style={{ background: style.gradient }}>
                      <span>{style.abbr}</span>
                    </div>
                    <div className="av-subject-card__body">
                      <span className="av-subject-card__name">{s.name}</span>
                      <span className="av-subject-card__counts">
                        {lecCount} Lectures {s.chapters.length} Chapters
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected subject content */}
            {subject && mergedSubject && (
              <div className="av-content">
                <div className="av-content__head">
                  <h2 className="av-content__title">{mergedSubject.name}</h2>
                  <span className="av-content__count">
                    {mergedSubject.chapters.length} chapters ·{" "}
                    {mergedSubject.chapters.reduce((a, c) => a + c.lectures.length, 0)} lectures
                  </span>
                  {subjectLecturesLoading && (
                    <span className="av-loading-inline">Loading subject content…</span>
                  )}
                  {subjectContentError && (
                    <span className="av-error-inline">⚠ {subjectContentError}</span>
                  )}
                </div>

                {/* Sub-tabs: All Chapters / Extra Lectures / Study Material */}
                <div className="av-subtabs">
                  <button
                    className={"av-subtab" + (contentTab === "chapters" ? " active" : "")}
                    onClick={() => setContentTab("chapters")}
                  >
                    All Chapters
                  </button>
                  <button
                    className={"av-subtab" + (contentTab === "extra" ? " active" : "")}
                    onClick={() => setContentTab("extra")}
                  >
                    Extra Lectures
                  </button>
                  <button
                    className={"av-subtab" + (contentTab === "material" ? " active" : "")}
                    onClick={() => setContentTab("material")}
                  >
                    Study Material
                  </button>
                  <button
                    className={"av-subtab" + (contentTab === "notes" ? " active" : "")}
                    onClick={() => setContentTab("notes")}
                  >
                    Notes
                  </button>
                </div>

                {contentTab === "chapters" && (
                  <>
                    {/* Search bar within chapters view */}
                    {(searchQuery || searchType !== "lectures") ? (
                      filteredLectures.length > 0 ? (
                        <div className="av-search-results">
                          {filteredLectures.map((lec, idx) => (
                            <Link
                              to={`/watch/${batch.id}/${lec.id}`}
                              className="av-lecture"
                              key={lec.id}
                            >
                              <span className="av-lecture__play">
                                <PlayIcon size={16} />
                              </span>
                              <span className="av-lecture__main">
                                <span className="av-lecture__title">
                                  {lec.done ? "✅ " : ""}
                                  {lec.title}
                                </span>
                                <span className="av-lecture__meta">
                                  {lec.chapterName} · {lec.duration || `Item ${idx + 1}`}
                                </span>
                              </span>
                              <span className={"av-lecture__type av-lecture__type--" + lec.type}>
                                {TYPE_LABEL[lec.type] ?? "Video"}
                              </span>
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <div className="av-empty">
                          No {searchType} found for "{searchQuery}" in {mergedSubject.name}.
                        </div>
                      )
                    ) : (
                      /* PW-style chapter cards */
                      mergedSubject.chapters.map((ch, idx) => {
                        const videos = ch.lectures.filter((l) => l.type === "video").length;
                        const exercises = ch.lectures.filter((l) => l.type === "dpp").length;
                        const notes = ch.lectures.filter((l) => l.type === "notes").length;
                        return (
                          <div className="av-topic-card" key={ch.id}>
                            <div className="av-topic-card__head">
                              <span className="av-topic-card__num">{idx + 1}</span>
                              <span className="av-topic-card__name">{ch.name}</span>
                            </div>
                            <div className="av-topic-card__counts">
                              <span className="av-topic-card__count">{videos} Videos</span>
                              <span className="av-topic-card__count">{exercises} Exercises</span>
                              <span className="av-topic-card__count">{notes} Notes</span>
                            </div>
                            {/* Show lecture list when chapter has content */}
                            {(videos > 0 || exercises > 0 || notes > 0) && (
                              <div className="av-topic-card__body">
                                {ch.lectures.map((lec, leidx) => (
                                  <Link
                                    to={`/watch/${batch.id}/${lec.id}`}
                                    className="av-lecture"
                                    key={lec.id}
                                  >
                                    <span className="av-lecture__play">
                                      <PlayIcon size={16} />
                                    </span>
                                    <span className="av-lecture__main">
                                      <span className="av-lecture__title">
                                        {lec.done ? "✅ " : ""}
                                        {lec.title}
                                      </span>
                                      <span className="av-lecture__meta">
                                        {lec.duration || `Lecture ${leidx + 1}`}
                                      </span>
                                    </span>
                                    <span className={"av-lecture__type av-lecture__type--" + lec.type}>
                                      {TYPE_LABEL[lec.type] ?? "Video"}
                                    </span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                    {!searchQuery && searchType === "lectures" && mergedSubject.chapters.length === 0 && (
                      <div className="av-empty">No chapters available for this subject.</div>
                    )}
                  </>
                )}

                {contentTab === "extra" && (
                  <ExtraLecturesView batch={batch} subject={mergedSubject} />
                )}

                {contentTab === "material" && (
                  <StudyMaterialView batch={batch} subject={mergedSubject} khazana={khazana} khazanaLoading={khazanaLoading} />
                )}

                {contentTab === "notes" && (
                  <NotesView batch={batch} subject={mergedSubject} khazana={khazana} khazanaLoading={khazanaLoading} />
                )}
              </div>
            )}
          </>
        )}

        {/* Khazana tab */}
        {tab === "khazana" && (
          <div className="av-content">
            <div className="av-content__head">
              <h2 className="av-content__title">Khazana · Study Materials</h2>
              <span className="av-content__count">
                {khazana.length} materials
              </span>
            </div>

            {khazanaLoading && (
              <div className="av-loader av-loader--inline">
                <div className="av-spinner" />
                <p>Loading study materials…</p>
              </div>
            )}

            {!khazanaLoading && khazana.length === 0 && (
              <div className="av-khazana-empty">
                <FileIcon size={48} />
                <p className="av-khazana-empty__title">No study materials available</p>
                <p className="av-khazana-empty__msg">
                  Khazana materials haven't been published for this batch yet. Check back later.
                </p>
              </div>
            )}

            {!khazanaLoading && khazana.length > 0 && (
              <div className="av-khazana-grid">
                {khazana.map((item) => (
                  <div className="av-khazana-card" key={item.id}>
                    <div className="av-khazana-card__icon">
                      <FileIcon size={24} />
                    </div>
                    <div className="av-khazana-card__body">
                      <span className="av-khazana-card__title">{item.title}</span>
                      {(item.subject || item.chapter || item.topic) && (
                        <span className="av-khazana-card__subject">
                          {item.subject && <>{item.subject}</>}
                          {item.chapter && (item.subject ? " · " : "")}{item.chapter}
                          {item.topic && (item.chapter ? " · " : "")}{item.topic}
                        </span>
                      )}
                      {item.type && (
                        <span className="av-khazana-card__type">{item.type}</span>
                      )}
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="av-khazana-card__link"
                        >
                          Open material ↗
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </DashboardLayout>
  );
}

// ---- Extra Lectures view ----

function ExtraLecturesView({ batch, subject }: { batch: Batch; subject: NonNullable<Batch["subjects"][number]> }) {
  // Collect all non-video lectures across all chapters
  const extras = subject.chapters.flatMap((ch) =>
    ch.lectures
      .filter((l) => l.type !== "video")
      .map((l) => ({ ...l, chapterName: ch.name }))
  );

  if (extras.length === 0) {
    return <div className="av-empty">No extra lectures available for this subject.</div>;
  }

  return (
    <div className="av-search-results">
      {extras.map((lec, idx) => (
        <Link
          to={`/watch/${batch.id}/${lec.id}`}
          className="av-lecture"
          key={lec.id}
        >
          <span className="av-lecture__play">
            <PlayIcon size={16} />
          </span>
          <span className="av-lecture__main">
            <span className="av-lecture__title">
              {lec.done ? "✅ " : ""}
              {lec.title}
            </span>
            <span className="av-lecture__meta">
              {lec.chapterName} · {lec.duration || `Item ${idx + 1}`}
            </span>
          </span>
          <span className={"av-lecture__type av-lecture__type--" + lec.type}>
            {TYPE_LABEL[lec.type] ?? "Video"}
          </span>
        </Link>
      ))}
    </div>
  );
}

// ---- Study Material view ----

function StudyMaterialView({
  batch,
  subject,
  khazana,
  khazanaLoading,
}: {
  batch: Batch;
  subject: NonNullable<Batch["subjects"][number]>;
  khazana: ApiKhazanaItem[];
  khazanaLoading: boolean;
}) {
  // Collect notes and DPPs from chapters as study materials
  const chapterMaterials = subject.chapters.flatMap((ch) => {
    const notes = ch.lectures.filter((l) => l.type === "notes");
    const dpps = ch.lectures.filter((l) => l.type === "dpp");
    return [
      ...notes.map((l) => ({ ...l, chapterName: ch.name, materialType: "Notes" })),
      ...dpps.map((l) => ({ ...l, chapterName: ch.name, materialType: "DPP" })),
    ];
  });

  const hasContent = chapterMaterials.length > 0 || khazana.length > 0;

  if (!hasContent) {
    return (
      <div className="av-khazana-empty">
        <FileIcon size={48} />
        <p className="av-khazana-empty__title">No study materials available</p>
        <p className="av-khazana-empty__msg">
          Study materials haven't been published for {subject.name} yet. Check back later.
        </p>
      </div>
    );
  }

  return (
    <div className="av-material-list">
      {/* Chapter notes and DPPs */}
      {chapterMaterials.length > 0 && (
        <>
          <h3 className="av-material-section__title">Chapter Materials</h3>
          <div className="av-khazana-grid">
            {chapterMaterials.map((item) => (
              <div className="av-khazana-card" key={item.id}>
                <div className="av-khazana-card__icon">
                  <FileIcon size={24} />
                </div>
                <div className="av-khazana-card__body">
                  <span className="av-khazana-card__title">{item.title}</span>
                  <span className="av-khazana-card__subject">
                    {item.chapterName} · {item.materialType}
                  </span>
                  <span className="av-khazana-card__type">{item.materialType}</span>
                  <Link
                    to={`/watch/${batch.id}/${item.id}`}
                    className="av-khazana-card__link"
                  >
                    Open ↗
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Khazana materials from API */}
      {khazana.length > 0 && (
        <>
          <h3 className="av-material-section__title">Khazana Materials</h3>
          <div className="av-khazana-grid">
            {khazana.map((item) => (
              <div className="av-khazana-card" key={item.id}>
                <div className="av-khazana-card__icon">
                  <FileIcon size={24} />
                </div>
                <div className="av-khazana-card__body">
                  <span className="av-khazana-card__title">{item.title}</span>
                  {(item.subject || item.chapter || item.topic) && (
                    <span className="av-khazana-card__subject">
                      {item.subject && <>{item.subject}</>}
                      {item.chapter && (item.subject ? " · " : "")}{item.chapter}
                      {item.topic && (item.chapter ? " · " : "")}{item.topic}
                    </span>
                  )}
                  {item.type && (
                    <span className="av-khazana-card__type">{item.type}</span>
                  )}
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="av-khazana-card__link"
                    >
                      Open material ↗
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {khazanaLoading && khazana.length === 0 && chapterMaterials.length === 0 && (
        <div className="av-loader av-loader--inline">
          <div className="av-spinner" />
          <p>Loading study materials…</p>
        </div>
      )}
    </div>
  );
}

// ---- Notes view ----

function NotesView({
  batch,
  subject,
  khazana,
  khazanaLoading,
}: {
  batch: Batch;
  subject: NonNullable<Batch["subjects"][number]>;
  khazana: ApiKhazanaItem[];
  khazanaLoading: boolean;
}) {
  // Collect all notes from chapters, grouped by chapter
  const chapterNotes = subject.chapters
    .map((ch) => {
      const notes = ch.lectures.filter((l) => l.type === "notes");
      return { chapter: ch, notes };
    })
    .filter((cn) => cn.notes.length > 0);

  // Also collect khazana items that look like notes
  const khazanaNotes = khazana.filter((k) => {
    const t = (k.type ?? "").toLowerCase();
    return t.includes("note") || t.includes("pdf") || t === "";
  });

  const hasContent = chapterNotes.length > 0 || khazanaNotes.length > 0;

  if (!hasContent) {
    return (
      <div className="av-khazana-empty">
        <FileIcon size={48} />
        <p className="av-khazana-empty__title">No notes available</p>
        <p className="av-khazana-empty__msg">
          Notes haven't been published for {subject.name} yet. Check back later.
        </p>
      </div>
    );
  }

  return (
    <div className="av-material-list">
      {/* Chapter notes */}
      {chapterNotes.length > 0 && (
        <>
          <h3 className="av-material-section__title">Chapter Notes</h3>
          {chapterNotes.map((cn) => (
            <div className="av-topic-card" key={cn.chapter.id}>
              <div className="av-topic-card__head">
                <span className="av-topic-card__name">{cn.chapter.name}</span>
              </div>
              <div className="av-topic-card__body">
                {cn.notes.map((note) => (
                  <Link
                    to={`/watch/${batch.id}/${note.id}`}
                    className="av-lecture"
                    key={note.id}
                  >
                    <span className="av-lecture__play">
                      <FileIcon size={16} />
                    </span>
                    <span className="av-lecture__main">
                      <span className="av-lecture__title">
                        {note.done ? "✅ " : ""}
                        {note.title}
                      </span>
                      <span className="av-lecture__meta">
                        Note · {note.duration || `Note ${cn.notes.indexOf(note) + 1}`}
                      </span>
                    </span>
                    <span className="av-lecture__type av-lecture__type--notes">
                      Notes
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      {/* Khazana notes */}
      {khazanaNotes.length > 0 && (
        <>
          <h3 className="av-material-section__title">Khazana Notes</h3>
          <div className="av-khazana-grid">
            {khazanaNotes.map((item) => (
              <div className="av-khazana-card" key={item.id}>
                <div className="av-khazana-card__icon">
                  <FileIcon size={24} />
                </div>
                <div className="av-khazana-card__body">
                  <span className="av-khazana-card__title">{item.title}</span>
                  {(item.subject || item.chapter || item.topic) && (
                    <span className="av-khazana-card__subject">
                      {item.subject && <>{item.subject}</>}
                      {item.chapter && (item.subject ? " · " : "")}{item.chapter}
                      {item.topic && (item.chapter ? " · " : "")}{item.topic}
                    </span>
                  )}
                  {item.type && (
                    <span className="av-khazana-card__type">{item.type}</span>
                  )}
                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="av-khazana-card__link"
                    >
                      Open note ↗
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {khazanaLoading && khazanaNotes.length === 0 && chapterNotes.length === 0 && (
        <div className="av-loader av-loader--inline">
          <div className="av-spinner" />
          <p>Loading notes…</p>
        </div>
      )}
    </div>
  );
}
