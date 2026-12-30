import { useEffect, useRef, useState } from 'react';
import { FiPlus, FiX } from 'react-icons/fi';
import { ChatComposer, ChatThread } from '../components/JournalChat';
import JournalDialog from '../components/JournalDialog';
import { PanelSkeleton } from '../components/RouteSkeleton';
import ApiService from '../utils/api';
import { getConversationTitle, readWorkoutPhoto } from '../utils/aiTools';

import { useAuth } from '../contexts/AuthContext';
import { askGuide } from '../wellness/guide';
const firstMessages = [{ id: 'intro', sender: 'ai', content: 'What are you working on today? Ask about a workout, meal planning, or exercise form, or attach a workout photo.' }];
const prompts = [
  ['Workout plan', 'Create me a beginner workout plan'],
  ['Nutrition tips', 'What should I eat for muscle building?'],
  ['Exercise form', 'How do I do a proper push-up?'],
  ['Weight loss', 'How do I lose weight safely?'],
];

function readHistory(historyKey) {
  try {
    const stored = JSON.parse(localStorage.getItem(historyKey));
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export default function AICompanion() {
  const {user}=useAuth();
  const historyKey=`fitlife_conversations:${user?.id || user?._id || 'guest'}`;
  const [conversations, setConversations] = useState(()=>readHistory(historyKey));
  const [activeId, setActiveId] = useState(() => conversations[0]?.id);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(() => ApiService.isAuthenticated());
  const [historyNotice, setHistoryNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const composer = useRef(null);
  const active = conversations.find(item => item.id === activeId);
  const messages = active?.messages || firstMessages;
  const locked = busy || loadingHistory;

  useEffect(() => {
    if (!ApiService.isAuthenticated()) return;
    let ignore = false;
    ApiService.getChatHistory().then(response => {
      if (ignore) return;
      if (!response.success || !Array.isArray(response.data)) throw new Error();
      const saved = response.data.map(chat => ({
        id: chat._id,
        backendId: chat._id,
        title: chat.metadata?.title || (chat.type || 'Fitness chat').replaceAll('-', ' '),
        timestamp: chat.createdAt,
        messages: [
          { id: `${chat._id}-user`, sender: 'user', content: chat.content?.question || chat.metadata?.question || chat.metadata?.fitnessGoals || '' },
          { id: `${chat._id}-ai`, sender: 'ai', sources:chat.content?.sources, content: chat.content?.answer || (typeof chat.content === 'string' ? chat.content : JSON.stringify(chat.content ?? '')) },
        ],
      }));
      setConversations(previous => [...saved, ...previous.filter(item => !saved.some(remote => remote.id === item.backendId))]);
      setActiveId(previous => previous ?? saved[0]?.id);
    }).catch(() => {
      if (!ignore) setHistoryNotice('Couldn’t load account history. Saved conversations on this device are still available.');
    }).finally(() => {
      if (!ignore) setLoadingHistory(false);
    });
    return () => { ignore = true; };
  }, []);

  function saveHistory(updated) {
    setConversations(updated);
    try {
      localStorage.setItem(historyKey, JSON.stringify(updated.filter(item => !item.backendId)));
    } catch {
      setHistoryNotice('This device couldn’t save the conversation. It may be lost when you leave.');
    }
  }

  function select(id) {
    setActiveId(id);
    setDraft('');
    setFile(null);
    setError('');
  }

  async function clearHistory() {
    setBusy(true);
    setHistoryNotice('');
    try {
      if (ApiService.isAuthenticated()) await ApiService.deleteChatHistory();
      saveHistory([]);
      select(undefined);
    } catch {
      setHistoryNotice('Couldn’t clear account history. Please try again.');
    } finally {
      setBusy(false);
      setConfirmClear(false);
      requestAnimationFrame(() => composer.current?.focus());
    }
  }

  async function send(event) {
    event.preventDefault();
    const question = draft.trim();
    if (locked || (!question && !file)) return;
    setBusy(true);
    setError('');
    try {
      const photoReply = file ? await readWorkoutPhoto(file) : '';
      const advice=question ? await askGuide(question,{save:ApiService.isAuthenticated(),previous:messages.at(-1)?.topic}) : null;
      const answer=advice?.answer;
      const updated = {
        id: active?.backendId ? crypto.randomUUID() : activeId || crypto.randomUUID(),
        title: active?.title || (question ? getConversationTitle(question) : 'Workout photo'),
        timestamp: new Date().toISOString(),
        messages: [...messages,
          { id: crypto.randomUUID(), sender: 'user', content: [question, file?.name].filter(Boolean).join('\n') },
          { id: crypto.randomUUID(), sender: 'ai', topic:advice?.topic,sources:advice?.sources,content: [answer, photoReply].filter(Boolean).join('\n\n') },
        ],
      };
      saveHistory([updated, ...conversations.filter(item => item.id !== updated.id)]);
      setActiveId(updated.id);
      setDraft('');
      setFile(null);
    } catch {
      setError('The companion couldn’t reply. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="journal-wrap journal-page journal-companion">
      <header className="journal-page-title">
        <h1>AI Companion</h1>
        <p>Search FitLife guidance. Text chats are saved on this device and, if signed in, in your account. Use the floating Guide for unsaved questions.</p>
      </header>
      <div className="companion-grid">
        <section className="journal-panel companion-history" aria-label="Conversation history">
          <h2>History</h2>
          <div className="journal-tools">
            <button type="button" className="journal-secondary" onClick={() => { select(undefined); composer.current?.focus(); }} disabled={locked}><FiPlus aria-hidden="true" /> New conversation</button>
            <button type="button" className="journal-secondary" onClick={() => setConfirmClear(true)} disabled={locked || !conversations.length}>Clear history</button>
          </div>
          {historyNotice && <p className="auth-error" role="alert">{historyNotice}</p>}
          {loadingHistory && <PanelSkeleton label="Loading conversation history…" rows={2} />}
          {!loadingHistory && !conversations.length && <p className="journal-empty">No saved conversations yet.</p>}
          {!!conversations.length && <ul className="companion-list">
            {conversations.map(item => <li key={item.id}>
              <button className="journal-secondary companion-entry" aria-pressed={item.id === activeId} disabled={locked} onClick={() => select(item.id)}>{item.title}</button>
              {!item.backendId && <button className="journal-icon" aria-label={`Remove ${item.title}`} disabled={locked} onClick={() => {
                saveHistory(conversations.filter(other => other.id !== item.id));
                if (item.id === activeId) select(undefined);
                composer.current?.focus();
              }}><FiX aria-hidden="true" /></button>}
            </li>)}
          </ul>}
        </section>
        <section className="journal-panel companion-conversation" aria-labelledby="companion-thread">
          <div className="journal-section-heading"><h2 id="companion-thread">{active?.title || 'New conversation'}</h2><span className="journal-kicker">Training notes</span></div>
          <ChatThread messages={messages} busy={busy && !confirmClear} />
          {messages === firstMessages && <div className="journal-tools companion-prompts" aria-label="Starter prompts">
            {prompts.map(([label, question]) => <button className="journal-secondary" key={label} type="button" disabled={locked} onClick={() => { setDraft(question); composer.current?.focus(); }}>{label}</button>)}
          </div>}
          <ChatComposer value={draft} onChange={setDraft} inputRef={composer} file={file} onFile={setFile} busy={locked} error={error} onSubmit={send} />
        </section>
      </div>
      {confirmClear && <JournalDialog title="Clear conversation history?" onClose={() => { if (!busy) setConfirmClear(false); }}>
        <p className="journal-muted">This removes saved conversations{ApiService.isAuthenticated() ? ' from this device and your account' : ' from this device'}.</p>
        <div className="journal-tools companion-prompts">
          <button className="journal-secondary" onClick={() => setConfirmClear(false)} disabled={busy}>Keep history</button>
          <button className="journal-action" onClick={clearHistory} disabled={busy}>{busy ? 'Clearing…' : 'Clear history'}</button>
        </div>
      </JournalDialog>}
    </main>
  );
}