"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";

type Doc = { _id: string; name: string; status: "queued" | "processing" | "ready" | "failed"; createdAt: string; error?: string };
type MentorRequest = { _id: string; courseTopic: string; studentContext: string; preferredTime: string; status: string; createdAt: string };
type Citation = { sourceId: string; quote: string };
type Message = { role: "assistant" | "user"; text: string; citations?: Citation[]; sources?: { id: string; documentName: string }[]; suggestedFollowUp?: string; requestId?: string; mode?: string };

const samples = [
  {
    name: "Civil Litigation Workshop Guide.md",
    text: `Civil Litigation Workshop Guide\n\nBefore the live session\nBring the course handout, your assigned case-study brief, and a first draft of the exercise. Remove all real client names, confidential facts, and personal contact details from anything you share in a learning session.\n\nHow the workshop works\nEach workshop begins with a short concept review, followed by a guided case-study exercise and mentor feedback. Students should submit one question about the material before the session so the mentor can prepare.\n\nRequesting a mentor review\nUse the course workspace to request a follow-up. Include the course or module, the part of the exercise you want to discuss, and two suitable time windows. A request is not a confirmed booking; the programme team will reply with an available slot.\n\nScope of the course\nCourse materials support learning and discussion. They are not a substitute for advice from a qualified lawyer about a real dispute or client matter.`
  },
  {
    name: "Programme Learner FAQ.md",
    text: `Programme Learner FAQ\n\nSession materials\nThe programme team shares reading lists and session materials in the course workspace before each live class. Check the module page for the latest version and any preparation notes from your mentor.\n\nAttendance and recordings\nLive sessions are listed in the cohort calendar. If you cannot attend, check the course page for recording availability and any make-up assignment. Recording access and deadlines are set by the programme team for each cohort.\n\nMentor follow-ups\nYou can ask for a mentor follow-up from the course workspace. Include a course topic, a brief description of what you have already tried, and your preferred time windows. The programme team will confirm a slot separately.\n\nUsing learning materials\nDo not upload client files, confidential work product, or identifiable personal data to course tools. Ask the programme team if a learning exercise needs a redacted example.`
  }
];

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? "Request failed");
  return payload as T;
}

function Icon({ name, size = 18 }: { name: "grid" | "book" | "ticket" | "settings" | "plus" | "search" | "arrow" | "spark" | "upload" | "close" | "check"; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const shapes: Record<string, ReactNode> = {
    grid: <><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h7M8 10h7"/></>,
    ticket: <><path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z"/><path d="M13 6v2m0 3v2m0 3v2"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8L6.3 12l1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8H14l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9z"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>, search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>, spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>, close: <><path d="m6 6 12 12M18 6 6 18"/></>, check: <><path d="m5 12 4 4L19 6"/></>
  };
  return <svg {...common}>{shapes[name]}</svg>;
}

export default function Home() {
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [requests, setRequests] = useState<MentorRequest[]>([]);
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: "Hi! I can help you find answers in course materials, show the source, or request a mentor follow-up. I only answer from the learning content provided here." }
  ]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [serviceStatus, setServiceStatus] = useState<"checking" | "online" | "degraded">("checking");
  const [notice, setNotice] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [docName, setDocName] = useState("");
  const [docText, setDocText] = useState("");
  const [activeTab, setActiveTab] = useState<"overview" | "knowledge" | "requests">("overview");

  const refresh = useCallback(async () => {
    try {
      const [docs, requestData, health] = await Promise.all([
        api<{ documents: Doc[] }>("documents"),
        api<{ requests: MentorRequest[] }>("mentor-requests"),
        api<{ status: string }>("health")
      ]);
      setDocuments(docs.documents); setRequests(requestData.requests);
      setServiceStatus(health.status === "ok" ? "online" : "degraded");
    } catch (error) {
      setServiceStatus("degraded");
      setNotice(error instanceof Error ? error.message : "API is unavailable. Start the local services first.");
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!documents.some((doc) => doc.status === "queued" || doc.status === "processing")) return;
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [documents, refresh]);

  async function ask(text = question) {
    const clean = text.trim(); if (clean.length < 3 || busy) return;
    setQuestion(""); setNotice(""); setMessages((current) => [...current, { role: "user", text: clean }]); setBusy(true);
    try {
      const response = await api<{ result: { answer: string; citations: Citation[]; suggestedFollowUp: string }; sources: { id: string; documentName: string; text: string; score: number }[]; requestId?: string; mode: string }>("chat", { method: "POST", body: JSON.stringify({ question: clean }) });
      setMessages((current) => [...current, { role: "assistant", text: response.result.answer, citations: response.result.citations, sources: response.sources, suggestedFollowUp: response.result.suggestedFollowUp, requestId: response.requestId, mode: response.mode }]);
      await refresh();
    } catch (error) {
      setMessages((current) => [...current, { role: "assistant", text: error instanceof Error ? error.message : "I couldn't answer that just now." }]);
    } finally { setBusy(false); }
  }

  async function loadSamples() {
    setLoadingSample(true); setNotice("");
    try {
      for (const sample of samples) await api("documents", { method: "POST", body: JSON.stringify(sample) });
      setNotice("Sample knowledge base added. Indexing has started in the background."); await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add sample content."); }
    finally { setLoadingSample(false); }
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice("");
    try {
      await api("documents", { method: "POST", body: JSON.stringify({ name: docName, text: docText }) });
      setDocName(""); setDocText(""); setShowUpload(false); setNotice("Document queued for indexing."); await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add this document."); }
  }

  const readyCount = documents.filter((doc) => doc.status === "ready").length;
  const pendingCount = documents.filter((doc) => doc.status === "queued" || doc.status === "processing").length;

  return <div className="shell">
    <aside className="sidebar">
      <a className="brand" href="#home"><span className="brand-mark"><Icon name="spark" size={20}/></span><span>mentordesk<span className="brand-dot">.</span><small>COURSE WORKSPACE</small></span></a>
      <div className="workspace-switch"><span className="workspace-avatar">L</span><span><b>LexLearn Cohort</b><small>Legal education demo</small></span><span className="chevrons">⌃<br/>⌄</span></div>
      <span className="nav-label">WORKSPACE</span>
      <nav className="nav-list">
        <button className={activeTab === "overview" ? "nav-item active" : "nav-item"} onClick={() => setActiveTab("overview")}><Icon name="grid"/>Overview</button>
        <button className={activeTab === "knowledge" ? "nav-item active" : "nav-item"} onClick={() => setActiveTab("knowledge")}><Icon name="book"/>Course materials<span className="nav-count">{documents.length}</span></button>
        <button className={activeTab === "requests" ? "nav-item active" : "nav-item"} onClick={() => setActiveTab("requests")}><Icon name="ticket"/>Mentor requests<span className="nav-count">{requests.length}</span></button>
      </nav>
      <div className="sidebar-bottom">
        <div className="usage-card"><div className="usage-heading"><span>Knowledge indexed</span><span>{readyCount} / {documents.length}</span></div><div className="usage-track"><span style={{ width: `${documents.length ? Math.max(4, (readyCount / documents.length) * 100) : 0}%` }}/></div><small>{pendingCount ? `${pendingCount} file${pendingCount > 1 ? "s" : ""} processing` : "Your cohort is ready to search"}</small></div>
        <button className="nav-item settings-button"><Icon name="settings"/>Workspace settings</button>
        <div className="profile"><span className="profile-avatar">UG</span><span><b>Uddheshya Gupta</b><small>Workspace admin</small></span><span className="more">···</span></div>
      </div>
    </aside>

    <main className="main" id="home">
      <header className="topbar"><div className="breadcrumbs">LexLearn Cohort <span>/</span> <b>{activeTab === "overview" ? "Overview" : activeTab === "knowledge" ? "Course materials" : "Mentor requests"}</b></div><div className="top-actions"><span className={`live-status ${serviceStatus}`}><i/> {serviceStatus === "online" ? "Services healthy" : serviceStatus === "degraded" ? "Service unavailable" : "Checking services"}</span><button className="help-button" aria-label="Help">?</button><span className="top-avatar">UG</span></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot"/> COURSE SUPPORT, WITH SOURCES</div><h1>{activeTab === "overview" ? "Good morning, Uddheshya" : activeTab === "knowledge" ? "Course materials" : "Mentor requests"}<span className="wave">{activeTab === "overview" ? " ✨" : ""}</span></h1><p>{activeTab === "overview" ? "A course concierge grounded in your cohort's learning materials." : activeTab === "knowledge" ? "Add course guides and track their background indexing status." : "Follow-ups submitted by students for the programme team."}</p></div><div className="heading-actions"><button className="button button-outline" onClick={() => setShowUpload(true)}><Icon name="upload" size={16}/> Add material</button><button className="button button-primary" onClick={() => document.getElementById("ask-box")?.focus()}><Icon name="spark" size={16}/> Ask a question</button></div></div>

        <section className="stats-grid">
          <article className="stat-card"><div className="stat-icon icon-lilac"><Icon name="book"/></div><span className="stat-label">Documents</span><strong>{documents.length}</strong><small><span className="stat-muted">{readyCount} indexed and searchable</span></small></article>
          <article className="stat-card"><div className="stat-icon icon-mint"><Icon name="spark"/></div><span className="stat-label">Ready to answer</span><strong>{readyCount ? "Yes" : "Not yet"}</strong><small><span className="status-pip"/> {pendingCount ? `${pendingCount} indexing now` : "Knowledge is up to date"}</small></article>
          <article className="stat-card"><div className="stat-icon icon-peach"><Icon name="ticket"/></div><span className="stat-label">Mentor requests</span><strong>{requests.length}</strong><small><span className="stat-muted">Awaiting programme team review</span></small></article>
          <article className="stat-card"><div className="stat-icon icon-blue"><Icon name="check"/></div><span className="stat-label">Answer coverage</span><strong>{readyCount ? "Grounded" : "Waiting"}</strong><small><span className="stat-muted">Every answer links to a source</span></small></article>
        </section>

        {notice && <div className="notice" role="status">{notice}<button aria-label="Dismiss" onClick={() => setNotice("")}><Icon name="close" size={15}/></button></div>}

        <div className="dashboard-grid">
          <section className="card assistant-card">
            <div className="card-header"><div className="assistant-title"><span className="assistant-mark"><Icon name="spark" size={17}/></span><div><h2>Ask your course concierge</h2><p>Grounded answers with citations from course content</p></div></div><span className="powered-pill"><span/> STUDY SUPPORT</span></div>
            <div className="chat-area" aria-live="polite">
              {messages.map((message, index) => <div className={`message-row ${message.role}`} key={`${index}-${message.role}`}>
                {message.role === "assistant" && <span className="message-avatar"><Icon name="spark" size={14}/></span>}
                <div className="message-content"><div className={message.role === "user" ? "message-bubble user-bubble" : "message-bubble assistant-bubble"}>{message.text}</div>
                  {message.citations?.length ? <div className="citation-list"><span className="citation-heading">SOURCES IN COURSE MATERIALS</span>{message.citations.map((citation, sourceIndex) => {
                    const source = message.sources?.find((item) => item.id === citation.sourceId);
                    return <div className="citation-card" key={`${citation.sourceId}-${sourceIndex}`}><span className="citation-number">{sourceIndex + 1}</span><div><b>{source?.documentName ?? "Course source"}</b><p>“{citation.quote}”</p></div><span className="match-badge">SOURCE</span></div>;
                  })}</div> : null}
                  {message.suggestedFollowUp && <span className="follow-up">{message.suggestedFollowUp}</span>}
                  {message.requestId && <span className="created-ticket"><Icon name="check" size={14}/> Mentor follow-up requested · {message.requestId.slice(0, 8)}</span>}
                  {message.mode === "demo" && <span className="demo-mode"><i/> Demo mode</span>}
                </div>
                {message.role === "user" && <span className="user-avatar">UG</span>}
              </div>)}
              {busy && <div className="typing"><span/><span/><span/> Searching your sources…</div>}
            </div>
            <form className="composer" onSubmit={(event) => { event.preventDefault(); void ask(); }}><Icon name="search" size={18}/><input id="ask-box" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a course, session, or programme..." maxLength={1200}/><button className="send-button" disabled={busy || question.trim().length < 3} aria-label="Send question"><Icon name="arrow" size={18}/></button></form>
            <div className="suggestion-row"><span>TRY ASKING</span>{["What should I bring to the workshop?", "How do I request mentor feedback?"] .map((suggestion) => <button key={suggestion} onClick={() => void ask(suggestion)}>{suggestion}</button>)}</div>
          </section>

          <section className="card docs-card">
            <div className="card-header docs-header"><div><h2>{activeTab === "requests" ? "Mentor follow-ups" : "Course materials"}</h2><p>{activeTab === "requests" ? "Created with student consent" : "Sources the assistant can use"}</p></div><button className="icon-button" aria-label="Add a document" onClick={() => activeTab === "requests" ? setActiveTab("overview") : setShowUpload(true)}><Icon name={activeTab === "requests" ? "arrow" : "plus"} size={17}/></button></div>
            {activeTab === "requests" ? <div className="docs-list ticket-list">{requests.length ? requests.slice(0, 5).map((request) => <div className="doc-row" key={request._id}><span className="file-icon ticket-file"><Icon name="ticket" size={16}/></span><span className="doc-info"><b>{request.courseTopic}</b><small>{request.preferredTime} · {new Date(request.createdAt).toLocaleDateString()}</small></span><span className="status-tag ready">Open</span></div>) : <Empty onLoad={loadSamples} busy={false} requests/>}</div> : <div className="docs-list">{documents.slice(0, 6).map((doc) => <div className="doc-row" key={doc._id}><span className={`file-icon ${doc.name.toLowerCase().endsWith(".pdf") ? "pdf-file" : "text-file"}`}>{doc.name.toLowerCase().endsWith(".pdf") ? "PDF" : "TXT"}</span><span className="doc-info"><b title={doc.name}>{doc.name}</b><small>{new Date(doc.createdAt).toLocaleDateString()}</small></span><span className={`status-tag ${doc.status}`}>{doc.status === "processing" ? <><span className="spinner"/> Indexing</> : doc.status}</span></div>)}
              {!documents.length && <Empty onLoad={loadSamples} busy={loadingSample}/>}
              {documents.length > 0 && <button className="view-all" onClick={() => setActiveTab("knowledge")}>View all documents <Icon name="arrow" size={15}/></button>}
            </div>}
          </section>
        </div>

        <section className="bottom-callout"><div className="callout-icon"><Icon name="spark" size={18}/></div><div><b>Learning support, with clear boundaries.</b><span>Answers use course materials; this is not legal advice.</span></div><span className="callout-separator"/><button onClick={() => setShowUpload(true)}>Add course content <Icon name="arrow" size={15}/></button></section>
        <footer className="footer"><span>MENTORDESK <b>·</b> INDEPENDENT LEGAL EDUCATION PORTFOLIO PROJECT</span><span className={`service-indicator ${serviceStatus}`}><i/> {serviceStatus === "online" ? "API connected" : serviceStatus === "degraded" ? "API unavailable" : "Checking API"}</span></footer>
      </div>
    </main>

    {showUpload && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowUpload(false); }}><section className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title"><div className="modal-heading"><div><span className="eyebrow">COURSE MATERIALS</span><h2 id="upload-title">Add a learning document</h2><p>Paste a course guide or cohort FAQ. We'll index it in the background.</p></div><button className="icon-button" onClick={() => setShowUpload(false)} aria-label="Close"><Icon name="close"/></button></div><form onSubmit={(event) => void uploadDocument(event)}><label>Document name<input required maxLength={120} value={docName} onChange={(event) => setDocName(event.target.value)} placeholder="e.g. Workshop preparation guide.md"/></label><label>Content<textarea required minLength={30} maxLength={1000000} rows={9} value={docText} onChange={(event) => setDocText(event.target.value)} placeholder="Paste course notes, a programme FAQ, or session guide..."/></label><div className="modal-note">Text only · up to 1 MB · redact client and personal information</div><div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setShowUpload(false)}>Cancel</button><button type="submit" className="button button-primary"><Icon name="upload" size={16}/> Queue for indexing</button></div></form></section></div>}
  </div>;
}

function Empty({ onLoad, busy, requests = false }: { onLoad: () => void; busy: boolean; requests?: boolean }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name={requests ? "ticket" : "book"} size={19}/></span><b>{requests ? "No mentor requests yet" : "No course content yet"}</b><p>{requests ? "A student can ask the assistant to request a mentor follow-up." : "Load the sample course guides to try citations and search."}</p>{!requests && <button disabled={busy} onClick={onLoad} className="sample-button">{busy ? "Adding sample guides…" : "Load sample course guides"}<Icon name="arrow" size={14}/></button>}</div>;
}
