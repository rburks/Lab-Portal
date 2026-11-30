import { useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { byId, type Session } from "../content/course";
import { useAuth } from "../auth";
import { useStudentData } from "./useStudentData";
import { store, isAttachment, attachmentName, type Grade, type Material, type Progress, type Recording, type Submission } from "../lib/store";
import { useEffect } from "react";
import { compressImage, isResubmitted, isUnlocked } from "../lib/logic";
import Sandbox from "../components/Sandbox";
import GuidedLab from "../components/GuidedLab";
import { SharePicker } from "./Showcase";

type Tab = "lab" | "sandbox" | "lens" | "quiz" | "submit" | "resources";

export default function SessionPage() {
  const { id } = useParams();
  const s = byId(id || "");
  const { user, toast } = useAuth();
  const data = useStudentData();
  const [tab, setTab] = useState<Tab>("lab");
  const [mats, setMats] = useState<Material[]>([]);
  useEffect(() => { store.materials().then(m => setMats(m.filter(x => x.session_id === id))); }, [id]);
  const [recs, setRecs] = useState<Recording[]>([]);
  useEffect(() => { store.recordings().then(r => setRecs(r.filter(x => x.session_id === id))).catch(() => setRecs([])); }, [id]);
  if (!s) return <Navigate to="/" />;
  if (data.loading) return <div className="empty">Loading…</div>;
  if (!isUnlocked(s.id, user!.id, data.releases)) return <div className="card empty">This session is locked. Your instructor will open it when the class gets there.<br /><Link to="/">Back to course</Link></div>;
  const p = data.progress.find(x => x.session_id === s.id);
  const subs = data.subs.filter(x => x.session_id === s.id);
  const grade = data.grades.find(g => g.session_id === s.id);
  const save = async (patch: Partial<Progress>) => { await store.saveProgress({ session_id: s.id, ...patch }); await data.reload(); };
  const tabs: [Tab, string][] = [["lab", "Lab"], ...(s.sandbox ? [["sandbox", "Sandbox"] as [Tab, string]] : []), ["lens", "Exam Lens"], ["quiz", "Quiz"], ["submit", subs.length ? `Submit (${subs.length})` : "Submit"], ["resources", "Resources"]];

  if (!s.built) return (
    <div className="card pad-lg reading stack">
      <span className="eyebrow">Week {s.week} · Day {s.day}</span><h1>{s.title}</h1>
      <div className="callout">This session's lab, quiz, and Exam Lens are being built. Check back before class.</div>
      <Link to="/">← Back to course</Link>
    </div>
  );
  return (
    <div className="session">
      <div className="row between">
        <div><Link to="/" className="small">← Course</Link><div className="eyebrow" style={{ marginTop: 6 }}>Week {s.week} · Day {s.day}</div><h1>{s.title}</h1></div>
        {grade?.score != null && <div className="card" style={{ padding: "10px 14px", maxWidth: 380 }}><span className="eyebrow">Graded</span><div className="bignum">{grade.score}</div>{grade.feedback && <p className="small" style={{ margin: "4px 0 0" }}>{grade.feedback}</p>}
          {s.rubric && grade.rubric && <div className="stack small" style={{ gap: 3, marginTop: 8 }}>{s.rubric.items.map(it => { const ok = grade.rubric!.includes(it.id); return <div key={it.id} className="row" style={{ gap: 6, alignItems: "flex-start", flexWrap: "nowrap" }}><span style={{ color: ok ? "var(--good)" : "var(--mute)" }}>{ok ? "✓" : "○"}</span><span className={ok ? "" : "muted"}>{it.label} <span className="mono muted">· {it.points}</span></span></div>; })}</div>}</div>}
      </div>
      {recs.length > 0 && <RecordingBar recs={recs} toast={toast} />}
      {(s.tools?.length || mats.length > 0) && <div className="row" style={{ gap: 8 }}>
        {mats.filter(m => m.kind === "student_guide").map(m => <a key={m.id} className="btn sm" href={m.url || "#"} target="_blank" rel="noreferrer">📄 Download student guide</a>)}
        {mats.filter(m => m.kind !== "student_guide" && !isAttachment(m.kind)).map(m => <a key={m.id} className="btn ghost sm" href={m.url || "#"} target="_blank" rel="noreferrer">{m.title} ↗</a>)}
        {mats.filter(m => isAttachment(m.kind)).map(m => <a key={m.id} className="btn ghost sm" href={m.url || "#"} target="_blank" rel="noreferrer" title={m.file_path ? attachmentName(m.file_path) : undefined}>📎 {m.title}</a>)}
        {s.tools?.map(t => <a key={t.name} className="pill acc" href={t.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }} title={t.use}>{t.name} ↗</a>)}
      </div>}
      <div className="card pad-lg">
        <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
        <div style={{ marginTop: 18 }}>
          {tab === "lab" && <GuidedLab s={s} p={p} subs={subs} save={save} reload={data.reload} toast={toast} onGoTo={t => setTab(t)} />}
          {tab === "sandbox" && <Sandbox onRecord={r => { save({ sandbox: r }); toast("Sandbox result recorded"); }} />}
          {tab === "lens" && <Lens s={s} />}
          {tab === "quiz" && <Quiz s={s} p={p} save={save} toast={toast} />}
          {tab === "submit" && <Submit s={s} subs={subs} grade={grade} reload={data.reload} toast={toast} />}
          {tab === "resources" && <Resources s={s} mats={mats} recs={recs} toast={toast} />}
        </div>
      </div>
    </div>
  );
}

function Lens({ s }: { s: Session }) {
  return (
    <div className="reading stack">
      <p className="muted">The day's exam terms. The picture to remember comes first, then the definition the exam uses, how questions are framed, and the wrong answer to watch for.</p>
      {s.lens!.map((t, i) => <div className="term" key={i}><b>{t.term}</b><div>
        <div>{t.def ? <><span className="lens-k">Think of it as</span> </> : null}{t.plain}</div>
        {t.def && <div className="lens-row"><span className="lens-k">Exam definition</span> {t.def}</div>}
        {t.looks && <div className="lens-row"><span className="lens-k">On the exam</span> {t.looks}</div>}
        {t.trap && <div className="lens-row lens-trap"><span className="lens-k">Watch out</span> {t.trap}</div>}
        <div className="exam">{t.exam}</div></div></div>)}
    </div>
  );
}

function Quiz({ s, p, save, toast }: { s: Session; p?: Progress; save: (x: Partial<Progress>) => Promise<void>; toast: (m: string) => void }) {
  const [picks, setPicks] = useState<(number | null)[]>(Array(s.quiz!.length).fill(null));
  const [result, setResult] = useState<number | null>(null);
  const check = async () => {
    if (picks.some(x => x === null)) return toast("Answer every question first");
    const sc = picks.filter((x, i) => x === s.quiz![i].c).length;
    setResult(sc);
    // Keep each pick so the instructor can see which questions (and which wrong options) trip the class up.
    await save({ quiz_last: sc, quiz_best: Math.max(sc, p?.quiz_best ?? 0), quiz_attempts: (p?.quiz_attempts ?? 0) + 1, quiz_picks: picks, quiz_first: p?.quiz_first ?? picks });
  };
  return (
    <div className="reading stack">
      <div className="row between"><p className="muted">Five concept questions. Your best score is kept.</p>{p?.quiz_best != null && <span className="pill acc">Best so far: {p.quiz_best}/5</span>}</div>
      {s.quiz!.map((q, i) => (
        <div className="q" key={i}><div className="prompt">{i + 1}. {q.q}</div>
          {q.a.map((a, j) => { const cls = result === null ? "" : j === q.c ? "right" : picks[i] === j ? "wrong" : ""; return (
            <label key={j} className={cls}><input type="radio" name={`q${i}`} disabled={result !== null} checked={picks[i] === j} onChange={() => setPicks(ps => ps.map((v, k) => k === i ? j : v))} /> <span>{a}</span></label>); })}
          {result !== null && <div className="why">{q.why}</div>}
        </div>))}
      <div className="row">{result === null ? <button className="btn" onClick={check}>Check answers</button> : <><span className="bignum">{result}/5</span><span className={`pill ${result >= 4 ? "good" : "warn"}`}>{result >= 4 ? "Solid" : "Review the Exam Lens and retake"}</span><button className="btn ghost" onClick={() => { setPicks(Array(s.quiz!.length).fill(null)); setResult(null); }}>Retake</button></>}</div>
    </div>
  );
}

function Submit({ s, subs, grade, reload, toast }: { s: Session; subs: Submission[]; grade?: Grade; reload: () => Promise<void>; toast: (m: string) => void }) {
  const kinds = s.submission?.kinds || ["image", "link", "text"];
  const [kind, setKind] = useState<Submission["kind"]>(kinds[0]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [shareId, setShareId] = useState<number | null>(null);
  const [shared, setShared] = useState<Set<number>>(new Set());
  useEffect(() => { store.showcase().then(items => setShared(new Set(items.map(i => i.submission_id).filter((x): x is number => x != null)))).catch(() => {}); }, [subs.length]);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return; setBusy(true);
    try { for (const f of Array.from(files)) { if (!f.type.startsWith("image/")) continue; const blob = await compressImage(f); await store.addSubmission({ session_id: s.id, kind: "image", file: blob }); } await reload(); toast("Screenshot uploaded"); }
    catch (e) { toast("Upload failed: " + (e as Error).message); } finally { setBusy(false); }
  };
  const send = async () => {
    if (!body.trim()) return; setBusy(true);
    try { await store.addSubmission({ session_id: s.id, kind, body: body.trim() }); setBody(""); await reload(); toast("Submitted"); } finally { setBusy(false); }
  };
  return (
    <div className="reading submit-box">
      <p className="muted">{s.submission?.prompt || "Submit your work for this lab."}</p>
      {subs.length > 0 && <div className="callout small">{grade && grade.score != null
        ? (isResubmitted(subs, grade) ? "You've sent new work since your last grade. Your instructor will grade it again." : "This lab is graded. You can still improve it: submit again and your instructor will regrade it. You can resubmit as long as this session is open.")
        : "You can add or remove work any time while this session is open."}</div>}
      <div className="chips">{kinds.map(k => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "image" ? "Screenshot" : k === "link" ? "Link" : "Text"}</button>)}</div>
      {kind === "image" ? (
        <div className={`drop ${over ? "over" : ""}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          <div>Drop screenshots here, or <button className="btn ghost sm" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? "Uploading…" : "choose files"}</button></div>
          <div className="small" style={{ marginTop: 6 }}>Images are compressed before upload, so a full-screen capture is fine.</div>
          <input ref={fileRef} id="file" type="file" accept="image/*" multiple hidden onChange={e => upload(e.target.files)} />
        </div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {kind === "link" ? <input id="link" type="url" placeholder="https://…" value={body} onChange={e => setBody(e.target.value)} /> : <textarea id="text" placeholder="Paste or type your answer" value={body} onChange={e => setBody(e.target.value)} />}
          <div><button className="btn" onClick={send} disabled={busy || !body.trim()}>Submit</button></div>
        </div>
      )}
      {subs.length > 0 && <div className="stack" style={{ gap: 8, marginTop: 8 }}><span className="eyebrow">Your submissions</span>
        {subs.map(x => (
          <div className="sub" key={x.id}>
            <div style={{ minWidth: 0 }}>
              {x.kind === "image" ? (x.url ? <img src={x.url} alt="Submitted screenshot" style={{ maxHeight: 140, maxWidth: "100%", borderRadius: 6 }} /> : <span className="muted">Screenshot</span>) : x.kind === "link" ? <a href={x.body!} target="_blank" rel="noreferrer" style={{ wordBreak: "break-all" }}>{x.body}</a> : <span style={{ whiteSpace: "pre-wrap" }}>{x.body}</span>}
              <div className="small muted">{new Date(x.created_at).toLocaleString()}</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {shared.has(x.id) ? <Link to="/showcase" className="pill acc" style={{ textDecoration: "none" }}>In showcase</Link> : <button className="btn ghost xs" onClick={() => setShareId(shareId === x.id ? null : x.id)}>Share with class</button>}
              <button className="btn ghost xs" onClick={async () => { await store.deleteSubmission(x.id); await reload(); }}>Remove</button>
            </div>
          </div>))}
        {shareId != null && <SharePicker subs={subs.filter(x => x.id === shareId)} preselect={shareId} onDone={async () => { setShared(new Set([...shared, shareId])); setShareId(null); toast("Shared with the class"); }} />}
        </div>}
    </div>
  );
}

// Class recording: opens the Zoom share link in a new tab and shows the passcode with a copy button.
function RecordingBar({ recs, toast }: { recs: Recording[]; toast: (m: string) => void }) {
  return (
    <div className="stack" style={{ gap: 6 }}>{recs.map(r => (
      <div key={r.id} className="rec">
        <a className="btn sm" href={r.url} target="_blank" rel="noreferrer">🎥 Watch {recs.length > 1 ? r.title.replace(/^Class recording, /, "recording, ") : "the class recording"}</a>
        {r.passcode && <span className="passcode">Passcode <code>{r.passcode}</code><button className="btn ghost xs" onClick={async () => { try { await navigator.clipboard.writeText(r.passcode!); toast("Passcode copied"); } catch { toast(`Passcode: ${r.passcode}`); } }}>Copy</button></span>}
        <span className="small muted">Opens in Zoom{r.passcode ? ". Paste the passcode when it asks." : "."}</span>
      </div>))}
    </div>
  );
}

function Resources({ s, mats, recs, toast }: { s: Session; mats: Material[]; recs: Recording[]; toast: (m: string) => void }) {
  return (
    <div className="reading stack" style={{ gap: 18 }}>
      {recs.length > 0 && <div><span className="eyebrow">Class recording</span><div style={{ marginTop: 8 }}><RecordingBar recs={recs} toast={toast} /></div></div>}
      <div><span className="eyebrow">Materials</span>
        <div className="stack" style={{ gap: 8, marginTop: 8 }}>{mats.filter(m => !isAttachment(m.kind)).map(m => <a key={m.id} className="sub" href={m.url || "#"} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}><div><b>{m.title}</b><div className="small muted">{m.kind === "student_guide" ? "Download and keep. Everything from today in one document." : m.kind === "slides" ? "Today's slides" : m.kind === "lab_deck" ? "The lab deck" : "Resource"}</div></div><span className="pill acc">{m.file_path ? "Download" : "Open"}</span></a>)}{!mats.some(m => !isAttachment(m.kind)) && <div className="small muted">Materials for this session will appear here before class.</div>}</div></div>
      {mats.some(m => isAttachment(m.kind)) && <div><span className="eyebrow">Lab files and handouts</span>
        <div className="stack" style={{ gap: 8, marginTop: 8 }}>{mats.filter(m => isAttachment(m.kind)).map(m => { const name = m.file_path ? attachmentName(m.file_path) : ""; const ext = name.includes(".") ? name.split(".").pop()!.toUpperCase() : "FILE"; return <a key={m.id} className="sub" href={m.url || "#"} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}><div><b>📎 {m.title}</b><div className="small muted">{m.kind === "lab_file" ? "Lab file" : m.kind === "handout" ? "Handout" : "File"} · {ext}{name && name !== m.title ? ` · ${name}` : ""}</div></div><span className="pill acc">Download</span></a>; })}</div></div>}
      <div><span className="eyebrow">Tools used today</span>
        <p className="small muted" style={{ margin: "4px 0 8px" }}>Open each one before the lab starts. All are free with no credit card.</p>
        <div className="stack" style={{ gap: 8 }}>{(s.tools || []).map(t => <div key={t.name} className="term" style={{ gridTemplateColumns: "minmax(120px,160px) minmax(0,1fr)" }}><a href={t.url} target="_blank" rel="noreferrer" style={{ fontFamily: "var(--mono)", fontSize: ".85rem" }}>{t.name} ↗</a><div>{t.use}<div className="exam">Free tier: {t.free}</div></div></div>)}</div></div>
    </div>
  );
}
