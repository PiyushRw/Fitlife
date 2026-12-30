import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FiMessageSquare } from 'react-icons/fi';
import JournalDialog from '../components/JournalDialog';
import { ChatComposer, ChatThread } from '../components/JournalChat';
import { useAuth } from '../contexts/AuthContext';
import { askGuide } from '../wellness/guide';
import { resolve } from '../wellness/tools';

export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: 'intro', sender: 'ai', content: 'Ask about FitLife or tell me where to take you. Try “Show exercises for my grandmother”.' },
  ]);
  const [draft, setDraft] = useState('');
  const [consent,setConsent] = useState(false);
  const [last,setLast] = useState(null);
  const {user}=useAuth();
  const location=useLocation();
  const navigate=useNavigate();
  const request=useRef(null);
  const previous=useRef(null);

  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{
    if (!last || location.pathname+location.search!==last.to) return;
    let node, timeout;
    const highlight=()=>{
      node=last.id ? document.getElementById(last.id) : document.querySelector('main h1,main h2,main');
      if(!node) return;
      observer.disconnect();
      node.scrollIntoView({block:'center',behavior:'instant'});
      node.classList.add('guide-focus');
      timeout=setTimeout(()=>node.classList.remove('guide-focus'),4500);
    };
    const observer=new MutationObserver(highlight);
    observer.observe(document.body,{childList:true,subtree:true});
    highlight();
    const expiry=setTimeout(()=>observer.disconnect(),8000);
    return ()=>{clearTimeout(timeout);clearTimeout(expiry);observer.disconnect();node?.classList.remove('guide-focus');};
  },[last,location]);
  function close(){request.current?.abort();setOpen(false);}
  function undo(){navigate(last.from,{replace:true});setLast(null);}

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(event) {
    event.preventDefault();
    const question = draft.trim();
    if (busy || !question) return;
    setBusy(true);
    setError('');
    const controller=new AbortController();
    const origin=window.location.href;
    request.current=controller;
    try {
      const result=await askGuide(question,{consent,previous:previous.current},controller.signal);
      if(controller.signal.aborted) return;
      previous.current=result.topic || null;
      const action=resolve(result.actions,user?.isAdmin?'admin':user?'member':'guest');
      const id=Date.now();
      setMessages(items=>[...items.slice(-28),{id:`${id}-user`,sender:'user',content:question},
        {id:`${id}-ai`,sender:'ai',content:result.answer,sources:result.sources,mode:result.mode}]);
      setDraft('');
      if(action && window.location.href===origin){
        setLast({...action,from:location.pathname+location.search+location.hash,answer:result.answer,mode:result.mode});
        setOpen(false);
        navigate(action.to);
      }
    } catch {
      if (controller.signal.aborted) return;
      setError('The assistant couldn’t reply. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const visible=last && location.pathname+location.search===last.to;
  return (
    <>
      {visible && !open && <aside className="guide-feedback" role="status">
        <strong>Opened {last.title}</strong>{last.mode==='local-fallback' && <small> · Gemini unavailable, used local navigation</small>}
        <p>{last.answer}</p>
        <div><button onClick={()=>setOpen(true)}>Answer & sources</button><button onClick={undo}>Undo navigation</button><button onClick={()=>setLast(null)}>Dismiss</button></div>
      </aside>}
      <button type="button" className="journal-icon journal-assistant" aria-label="AI assistant" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <FiMessageSquare aria-hidden="true" />
      </button>
      {open && <JournalDialog title="FitLife AI assistant" onClose={close} className="journal-quick-chat">
        <p className="journal-kicker">FitLife Guide · <Link to="/ai-companion" onClick={() => setOpen(false)}>Open AI Companion</Link></p>
        <ChatThread messages={messages} busy={busy} />
        <label className="guide-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} />Allow Gemini to help with navigation using page labels only. Questions and records stay in FitLife.</label>
        {busy && <button className="journal-secondary" onClick={()=>request.current?.abort()}>Cancel request</button>}
        <ChatComposer value={draft} onChange={setDraft} busy={busy} error={error} onSubmit={send} />
      </JournalDialog>}
    </>
  );
}