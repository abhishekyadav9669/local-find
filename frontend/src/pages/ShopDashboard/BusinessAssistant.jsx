import {useEffect, useRef, useState} from 'react';
import {shopApi} from './shopApi';
import './business-assistant.css';

const prompts = [
  ['Pending orders', 'Aaj kitne orders pending hain?'], ['Today’s sales', 'Aaj ki sales kitni hai?'],
  ['Low stock', 'Show low stock'], ['Local demand', 'Show unmet local demand'],
  ['Update stock', 'Update stock'], ['Pause delivery', 'Pause delivery this evening']
];
export default function BusinessAssistant({shop, onPause}) {
  const [message,setMessage] = useState('');
  const [history,setHistory] = useState([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [choice,setChoice] = useState('');
  const [quantity,setQuantity] = useState('');
  const latest = history.at(-1)?.reply;
  const listing = latest?.choices?.[choice];
  const log = useRef(null);
  useEffect(() => {if (log.current) log.current.scrollTop = log.current.scrollHeight;}, [history]);
  async function send(prompt) {
    if (busy || !prompt.trim()) return;
    setBusy(true); setError('');
    try {
      const reply = await shopApi('/business/message', {method:'POST', body:{message:prompt.trim()}});
      setHistory(prev => [...prev.slice(-15), {prompt, reply}]);
      setChoice(reply.choices?.length === 1 ? '0' : '');
      setQuantity(reply.suggested ?? ''); setMessage('');
    } catch (e) {setError(e.message);} finally {setBusy(false);}
  }
  async function apply() {
    setBusy(true); setError('');
    try {
      let text;
      if (latest.day) {
        const result = await shopApi('/business/pause-evening', {method:'POST', body:{day:latest.day}});
        text = result.text; onPause(latest.day);
      } else {
        await shopApi('/business/stock', {method:'POST',body:{productId:listing.id, variantId:listing.variant,
          stockQuantity:Number(quantity),stockRevision:listing.revision}});
        text = listing.label + ' updated to ' + quantity + ' units.';
      }
      setHistory(prev => [...prev,{prompt:'Confirm change',reply:{text}}]);
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  }
  return <section className="ba-shell">
    <header className="sd-page-heading"><div><h1>Business assistant</h1><p>{shop.shopName} · Private shop workspace</p></div></header>
    <div className="sd-panel ba-panel">
      <div className="ba-prompts">{prompts.map(([label,prompt]) => <button key={label} className="sd-secondary" disabled={busy} onClick={() => send(prompt)}>{label}</button>)}</div>
      <div ref={log} role="log" aria-label="Business conversation" className="ba-log">
        {!history.length && <p>What would you like to check in your shop today?</p>}
        {history.map(({prompt,reply},i) => <article key={i}><p className="ba-question">{prompt}</p><div className="ba-answer"><p>{reply.text}</p>
          {reply.rows?.length > 0 && <dl>{reply.rows.map((row,j) => <div key={j}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>}</div></article>)}
      </div>
      {(latest?.day || latest?.choices?.length > 0) && <form className="ba-review" onSubmit={e => {e.preventDefault();apply();}}>
        {latest.choices && <><label>Product & pack<select required value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Select listing</option>
          {latest.choices.map((p,i)=><option value={i} key={p.id+p.variant}>{p.label} ({p.quantity ?? 'unknown'} in stock)</option>)}</select></label>
          <label>New stock quantity<input required type="number" min="0" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label></>}
        <button disabled={busy || (!latest.day && (!listing || quantity === ''))} className="sd-primary">{latest.day?'Confirm evening pause':'Confirm stock update'}</button>
        <button type="button" disabled={busy} className="sd-secondary" onClick={()=>setHistory(prev=>[...prev,{prompt:'Cancel change',reply:{text:'Change cancelled.'}}])}>Cancel</button>
      </form>}
      {error && <p role="alert" className="sd-notice error">{error}</p>}
      {busy && <p role="status">Checking your shop…</p>}
      <form className="ba-compose" onSubmit={e=>{e.preventDefault();send(message);}}>
        <input maxLength={400} aria-label="Message your business assistant" placeholder="Ask about your shop in Hindi, Hinglish or English" value={message} onChange={e=>setMessage(e.target.value)}/>
        <button className="sd-primary" disabled={busy || !message.trim()}>Send</button>
      </form>
    </div>
  </section>;
}
