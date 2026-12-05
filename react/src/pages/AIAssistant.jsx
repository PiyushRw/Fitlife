import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiMessageSquare } from 'react-icons/fi';
import JournalDialog from '../components/JournalDialog';
import { ChatComposer, ChatThread } from '../components/JournalChat';
import { readWorkoutPhoto } from '../utils/aiTools';
import ApiService from '../utils/api';

export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: 'intro', sender: 'ai', content: 'Ask a quick question about a workout, meal, or exercise. For conversation history, use AI Companion.' },
  ]);
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(event) {
    event.preventDefault();
    const question = draft.trim();
    if (busy || (!question && !file)) return;
    setBusy(true);
    setError('');
    try {
      const photoReply = file ? await readWorkoutPhoto(file) : '';
      const reply = question ? await ApiService.getPublicFitnessAdvice(question, {
        history: messages.filter(message => message.id !== 'intro').slice(-6).map(({ sender, content }) => ({ sender, content })),
      }) : null;
      if (reply && (!reply.success || !reply.data?.advice?.answer)) throw new Error();
      const id = Date.now();
      setMessages(previous => [...previous,
        { id: `${id}-user`, sender: 'user', content: [question, file?.name].filter(Boolean).join('\n') },
        { id: `${id}-ai`, sender: 'ai', content: [reply?.data?.advice?.answer, photoReply].filter(Boolean).join('\n\n') },
      ]);
      setDraft('');
      setFile(null);
    } catch {
      setError('The assistant couldn’t reply. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="journal-icon journal-assistant" aria-label="AI assistant" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <FiMessageSquare aria-hidden="true" />
      </button>
      {open && <JournalDialog title="FitLife AI assistant" onClose={() => setOpen(false)} className="journal-quick-chat">
        <p className="journal-kicker">Quick chat · <Link to="/ai-companion" onClick={() => setOpen(false)}>Open AI Companion</Link></p>
        <ChatThread messages={messages} busy={busy} />
        <ChatComposer value={draft} onChange={setDraft} file={file} onFile={setFile} busy={busy} error={error} onSubmit={send} />
      </JournalDialog>}
    </>
  );
}
