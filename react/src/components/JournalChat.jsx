import { useEffect, useRef } from 'react';
import { FiCamera } from 'react-icons/fi';

export function ChatThread({ messages, busy }) {
  const thread = useRef(null);
  useEffect(() => {
    thread.current.scrollTop = thread.current.scrollHeight;
  }, [messages]);

  return (
    <>
      <div ref={thread} role="log" aria-label="Conversation" tabIndex={0} className="chat-thread">
        {messages.map(({ id, sender, content, sources, mode }) => (
          <div key={id} className={`chat-message${sender === 'user' ? ' chat-message-user' : ''}`}>
            <b className="journal-kicker">{sender === 'user' ? 'You' : 'FitLife AI'}</b>
            <p>{sender === 'user' ? content : content.split(/(\*\*[^*]+\*\*)/).map((part, index) =>
              index % 2 ? <strong key={index}>{part.slice(2, -2)}</strong> : part)}</p>
            {sources?.map(({title,path})=>path && (/^\/[a-z0-9-]*(?:\?[a-zA-Z0-9&=_-]+)?$/.test(path) || path==='https://medlineplus.gov/ency/article/001927.htm') && <a className="guide-source" key={title+path} href={path} target="_blank" rel="noopener noreferrer">Source: {title} ↗</a>)}
            {mode && <small className="journal-muted">{mode==='gemini-navigation'?'Gemini navigation':mode==='local-fallback'?'Gemini unavailable · local navigation':'FitLife · local'}</small>}
          </div>
        ))}
      </div>
      <p className="chat-status journal-muted" role="status">{busy ? 'Waiting for a reply…' : ''}</p>
    </>
  );
}

export function ChatComposer({ value, onChange, inputRef, file, onFile, busy, error, onSubmit }) {
  const fileInput = useRef(null);
  useEffect(() => {
    if (!file && fileInput.current) fileInput.current.value = '';
  }, [file]);

  return (
    <form className="chat-composer" onSubmit={onSubmit}>
      {error && <p role="alert" className="auth-error">{error}</p>}
      <label>Your message
        <input className="journal-field" ref={inputRef} value={value} onChange={event => onChange(event.target.value)} maxLength={600} readOnly={busy} autoComplete="off" placeholder="Ask about training or meals" />
      </label>
      <div className="journal-tools chat-controls">
        {onFile && <label className="journal-secondary photo-picker">
          <FiCamera aria-hidden="true" /> Workout photo
          <input ref={fileInput} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} aria-label="Workout photo" onChange={event => onFile(event.target.files[0] || null)} />
        </label>}
        <button className="journal-action" type="submit" disabled={busy || (!value.trim() && !file)}>Send</button>
      </div>
      {file && <div className="journal-tools chat-attachment"><span>{file.name}</span><small>Send shares this image with the external analysis service. Do not attach medical records.</small><button type="button" className="journal-secondary" disabled={busy} onClick={() => onFile(null)}>Remove photo</button></div>}
    </form>
  );
}