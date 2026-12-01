import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { apiRequest, API_URL } from "../services/api.js";
import "./Messages.css";

const getId = (value) => String(value?._id || value?.id || value || "");
const getInitials = (name = "Student") => name.split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
const formatTime = (date) => new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function Messages({ currentUser, initialStudentId = "", initialStudent = null }) {
  const [students, setStudents] = useState([]);
  const [selectedId, setSelectedId] = useState(initialStudentId || "");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [onlineUsers, setOnlineUsers] = useState({});
  const [unreadCounts, setUnreadCounts] = useState({});
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [lastSeenByUser, setLastSeenByUser] = useState({});
  const unreadCountsRef = useRef(unreadCounts);
  unreadCountsRef.current = unreadCounts;
  const bottomRef = useRef(null);
  const socketRef = useRef(null);
  const currentUserId = getId(currentUser);
  const selectedIdRef = useRef(selectedId);
  const currentUserIdRef = useRef(currentUserId);
  selectedIdRef.current = selectedId;
  currentUserIdRef.current = currentUserId;

  const selectedStudent = useMemo(
    () => students.find((student) => getId(student) === selectedId) || null,
    [students, selectedId]
  );

  const loadUnreadCounts = useCallback(async () => {
    try {
      const result = await apiRequest("/messages/unread-counts");
      setUnreadCounts(result.counts || {});
      setUnreadTotal(Number(result.total || 0));
    } catch { /* Keep messaging usable if the unread summary is temporarily unavailable. */ }
  }, []);

  const markConversationRead = useCallback(async (studentId) => {
    if (!studentId) return;
    try {
      await apiRequest(`/messages/${encodeURIComponent(studentId)}/read`, { method: "PATCH" });
      setUnreadCounts((old) => { const next = { ...old }; delete next[String(studentId)]; return next; });
      setUnreadTotal((old) => Math.max(0, old - Number(unreadCountsRef.current[String(studentId)] || 0)));
    } catch { /* The server remains the source of truth; counts refresh on next load. */ }
  }, []);

  const loadStudents = useCallback(async (query = "") => {
    try {
      const result = await apiRequest(`/profile/students${query ? `?search=${encodeURIComponent(query)}` : ""}`);
      const list = result.students || result.data || [];
      setStudents(Array.isArray(list) ? list : []);
      const lastSeen = {};
      (Array.isArray(list) ? list : []).forEach((student) => { if (student.lastSeen) lastSeen[getId(student)] = student.lastSeen; });
      setLastSeenByUser((old) => ({ ...old, ...lastSeen }));
      setError("");
    } catch (err) {
      setStudents([]);
      setError(err.message || "Could not find students.");
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => loadStudents(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search, loadStudents]);

  useEffect(() => {
    const token = localStorage.getItem("skillbridge_token");
    if (!token) return undefined;
    const socketOrigin = API_URL.replace(/\/api\/?$/, "");
    const socket = io(socketOrigin, { auth: { token }, transports: ["websocket", "polling"] });
    loadUnreadCounts();
    socketRef.current = socket;
    socket.on("online_users", (ids = []) => {
      setOnlineUsers(Object.fromEntries(ids.map((id) => [String(id), true])));
    });
    socket.on("user_online", ({ userId }) => setOnlineUsers((old) => ({ ...old, [String(userId)]: true })));
    socket.on("user_offline", ({ userId, lastSeen }) => { setOnlineUsers((old) => ({ ...old, [String(userId)]: false })); if (lastSeen) setLastSeenByUser((old) => ({ ...old, [String(userId)]: lastSeen })); });
    socket.on("conversation_read", ({ readerId }) => { if (String(readerId) === selectedIdRef.current) setMessages((old) => old.map((message) => getId(message.sender) === currentUserIdRef.current ? { ...message, read: true } : message)); });
    socket.on("new_message", (message) => {
      const senderId = getId(message.sender);
      const receiverId = getId(message.receiver);
      const selected = selectedIdRef.current;
      const me = currentUserIdRef.current;
      if ((senderId === selected && receiverId === me) || (senderId === me && receiverId === selected)) {
        setMessages((old) => old.some((item) => getId(item) === getId(message)) ? old : [...old, message]);
        if (receiverId === me) markConversationRead(senderId);
      }
      if (receiverId === me) loadUnreadCounts();
    });
    socket.on("connect_error", (err) => setError(err.message || "Live connection unavailable. Refresh to reconnect."));
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [loadUnreadCounts, markConversationRead]);

  useEffect(() => {
    if (initialStudentId) setSelectedId(String(initialStudentId));
    if (initialStudent) {
      setStudents((old) => old.some((student) => getId(student) === getId(initialStudent)) ? old : [initialStudent, ...old]);
    }
  }, [initialStudentId, initialStudent]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    let active = true;
    setLoadingMessages(true);
    apiRequest(`/messages?userId=${encodeURIComponent(selectedId)}`)
      .then(async (result) => {
        if (active) {
          setMessages(Array.isArray(result) ? result : result.messages || []);
          await markConversationRead(selectedId);
          await loadUnreadCounts();
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Could not load this conversation.");
      })
      .finally(() => { if (active) setLoadingMessages(false); });
    return () => { active = false; };
  }, [selectedId, markConversationRead, loadUnreadCounts]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, selectedId]);

  async function deleteConversation() {
    if (!selectedId || !window.confirm("Delete this chat from your account? The other person will still keep their copy.")) return;
    try {
      await apiRequest(`/messages/${encodeURIComponent(selectedId)}`, { method: "DELETE" });
      setMessages([]);
      setUnreadCounts((old) => { const next = { ...old }; delete next[selectedId]; return next; });
      await loadUnreadCounts();
    } catch (err) { setError(err.message || "Could not delete this chat."); }
  }

  function formatLastSeen(value) {
    if (!value) return "Offline";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Offline";
    return `Last seen ${date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`;
  }

  async function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !selectedId || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await apiRequest("/messages", {
        method: "POST",
        body: JSON.stringify({ receiverId: selectedId, text })
      });
      const saved = result.message || result;
      setMessages((old) => old.some((item) => getId(item) === getId(saved)) ? old : [...old, saved]);
      setDraft("");
    } catch (err) {
      setError(err.message || "Message could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="sb-messenger">
      <aside className="sb-chat-sidebar">
        <div className="sb-chat-sidebar-header">
          <div><span className="sb-kicker">YOUR COMMUNITY</span><h1>Messages<span className="sb-title-dot">.</span></h1></div>
          <div className="sb-message-count" title={`${unreadTotal} unread messages`}>{unreadTotal}</div>
        </div>
        <div className="sb-chat-search">
          <span>⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find students by name or skill..." aria-label="Search students" />
          {search && <button type="button" onClick={() => setSearch("")}>×</button>}
        </div>
        <div className="sb-contact-heading"><span>STUDENTS</span><span>{students.length} found</span></div>
        <div className="sb-contact-list">
          {students.map((student) => {
            const id = getId(student);
            const name = student.name || "Student";
            const skills = Array.isArray(student.skills) ? student.skills : (typeof student.skills === "string" ? student.skills.split(",").map((item) => item.trim()).filter(Boolean) : []);
            const isOnline = Boolean(onlineUsers[id]);
            return (
              <button type="button" key={id} className={`sb-contact ${selectedId === id ? "active" : ""}`} onClick={() => setSelectedId(id)}>
                <div className="sb-avatar blue">{getInitials(name)}{isOnline && <span className="sb-online-dot" />}</div>
                <div className="sb-contact-details">
                  <div className="sb-contact-top"><strong>{name}</strong>{Number(unreadCounts[id] || 0) > 0 && <span className="sb-unread" aria-label={`${unreadCounts[id]} unread messages`}>{unreadCounts[id]}</span>}</div>
                  <div className="sb-contact-bottom"><span>{skills.slice(0, 2).join(" · ") || student.course || "SkillBridge student"}</span></div>
                  <span className={`sb-presence ${isOnline ? "online" : ""}`}>{isOnline ? "● Online" : formatLastSeen(lastSeenByUser[id] || student.lastSeen)}</span>
                </div>
              </button>
            );
          })}
          {!students.length && <div className="sb-no-contacts"><span>⌕</span><p>{loadingStudents ? "Finding students..." : "No students found"}</p><small>{loadingStudents ? "Loading the SkillBridge community" : "Try another name or skill, or invite a friend to join."}</small></div>}
        </div>
        <div className="sb-sidebar-note"><span>✦</span><div><strong>Build together</strong><p>Connect with real students and start a conversation.</p></div></div>
      </aside>

      <section className="sb-conversation">
        {selectedStudent ? <>
          <header className="sb-conversation-header">
            <div className="sb-avatar sb-header-avatar blue">{getInitials(selectedStudent.name)}</div>
            <div className="sb-header-info"><h2>{selectedStudent.name}</h2><span className={`sb-presence ${onlineUsers[selectedId] ? "online" : ""}`}>{onlineUsers[selectedId] ? "● Online now" : formatLastSeen(lastSeenByUser[selectedId] || selectedStudent.lastSeen)}</span><small>{(Array.isArray(selectedStudent.skills) ? selectedStudent.skills : []).join(" · ") || selectedStudent.course || "Open to collaboration"}</small></div>
            <button type="button" className="sb-delete-chat" onClick={deleteConversation} title="Delete chat for you">Delete chat</button>
          </header>
          <div className="sb-chat-notice"><span>🔒</span><span>Your messages are delivered to this student’s SkillBridge account.</span></div>
          <div className="sb-chat-history">
            {loadingMessages && <div className="sb-no-contacts"><p>Loading conversation…</p></div>}
            {!loadingMessages && messages.length === 0 && <div className="sb-no-contacts"><span>✦</span><p>Start the conversation</p><small>Say hello or talk about a project you could build together.</small></div>}
            {messages.map((message) => {
              const senderId = getId(message.sender);
              const mine = senderId === currentUserId;
              return <div key={getId(message) || `${senderId}-${message.createdAt}`} className={`sb-message-line ${mine ? "mine" : "theirs"}`}>
                {!mine && <div className="sb-avatar sb-small-avatar blue">{getInitials(selectedStudent.name)}</div>}
                <div className="sb-message-content"><div className="sb-bubble"><p>{message.text}</p></div><div className="sb-message-meta"><span>{formatTime(message.createdAt || Date.now())}</span>{mine && <span className="sb-checks" title={message.read ? "Seen" : "Sent"}>{message.read ? "✓✓" : "✓"}</span>}</div></div>
              </div>;
            })}
            <div ref={bottomRef} />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <form className="sb-compose" onSubmit={sendMessage}>
            <span className="sb-compose-spark">✧</span>
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={`Message ${selectedStudent.name.split(" ")[0]}...`} aria-label="Write a message" maxLength={2000} />
            <span className="sb-compose-hint">Enter ↵</span>
            <button type="submit" disabled={!draft.trim() || sending} aria-label="Send message"><span>{sending ? "…" : "➤"}</span></button>
          </form>
          <div className="sb-demo-note"><span>✦</span> Real student messaging · Live updates</div>
        </> : <div className="sb-empty-conversation"><span>✦</span><h2>Your next connection starts here</h2><p>Choose a student from the list or search by name and skills to start chatting.</p></div>}
      </section>
    </div>
  );
}
