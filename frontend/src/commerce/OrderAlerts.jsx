import {useCallback, useEffect, useRef, useState} from 'react';
import {useFeedbackState} from '../feedback/useFeedbackState';
import {shopApi} from '../pages/ShopDashboard/shopApi';
import './commerce.css';
import './order-alerts.css';

import {API_BASE as API} from '../apiBase';
const SIREN_URL = '/sounds/order-siren.mp3';

function bytes(base64) {
  const value = atob(base64.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(value, character => character.charCodeAt(0));
}

export default function OrderAlerts({shopId, onView}) {
  const [pending, setPending] = useState([]);
  const [sound, setSound] = useState(false);
  const [push, setPush] = useState(false);
  const [message, setMessage] = useFeedbackState('info', '');
  const [busy, setBusy] = useState(false);
  const audio = useRef(null);
  const enabled = useRef(false);
  const previewTimer = useRef(null);
  const publicKey = useRef('');

  const stopSiren = useCallback(() => {
    clearTimeout(previewTimer.current);
    if (audio.current) {
      audio.current.pause();
      audio.current.currentTime = 0;
    }
  }, []);

  const playSiren = useCallback(() => {
    if (!enabled.current || !audio.current) return;
    if (!audio.current.paused && !previewTimer.current) return;
    if (previewTimer.current) stopSiren();
    clearTimeout(previewTimer.current);
    audio.current.currentTime = 0;
    audio.current.play().catch(() => {
      enabled.current = false;
      setSound(false);
      setMessage('Browser ne sound roka hai. Siren button dabakar dobara enable karein.');
    });
  }, [setMessage, stopSiren]);

  useEffect(() => {
    let active = true;
    let reader;
    let reconnect;
    const controller = new AbortController();
    const seen = new Set();
    const load = async () => {
      try {
        const data = await shopApi(`/commerce/shops/${shopId}/alerts`, {signal: controller.signal});
        if (!active) return;
        publicKey.current = data.publicKey;
        const fresh = data.pending.some(order => !seen.has(order._id));
        data.pending.forEach(order => seen.add(order._id));
        setPending(data.pending);
        if (fresh && data.pending.length) playSiren();
        window.dispatchEvent(new Event('localfind:orders-refresh'));
      } catch (error) {
        if (active && error.name !== 'AbortError') setMessage('Live alerts reconnecting. Orders remain available in your dashboard.');
      }
    };
    const stream = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API}/api/commerce/shops/${shopId}/events`, {
          headers: {Authorization: `Bearer ${token}`}, signal: controller.signal,
        });
        if (!response.ok) throw Error('Stream unavailable');
        reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (active) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, {stream: true});
          const frames = buffer.split('\n\n');
          buffer = frames.pop();
          for (const frame of frames) {
            if (frame.includes('event: order') || frame.includes('event: ready')) await load();
          }
        }
      } catch {
        // Polling recovers missed events when the connection is unavailable.
      } finally {
        if (active) reconnect = setTimeout(stream, 5000);
      }
    };
    load();
    stream();
    const polling = setInterval(load, 15000);
    const reminder = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30000);
    const focus = () => load();
    window.addEventListener('focus', focus);
    window.addEventListener('localfind:alerts-refresh', focus);
    return () => {
      active = false;
      controller.abort();
      reader?.cancel().catch(() => {});
      clearTimeout(reconnect);
      clearInterval(polling);
      clearInterval(reminder);
      window.removeEventListener('focus', focus);
      window.removeEventListener('localfind:alerts-refresh', focus);
    };
  }, [shopId, playSiren, setMessage]);

  useEffect(() => {
    if (!sound || !pending.length) return;
    const timer = setInterval(playSiren, 20000);
    return () => clearInterval(timer);
  }, [sound, pending.length, playSiren]);
  useEffect(() => { if (!pending.length) stopSiren(); }, [pending.length, stopSiren]);
  useEffect(() => () => {
    enabled.current = false;
    clearTimeout(previewTimer.current);
    audio.current?.pause();
    audio.current = null;
  }, []);

  const toggleSound = async () => {
    if (sound) {
      enabled.current = false;
      stopSiren();
      setSound(false);
      setMessage('Order siren muted on this dashboard.');
      return;
    }
    try {
      audio.current ||= new Audio(SIREN_URL);
      audio.current.volume = 0.45;
      audio.current.currentTime = 0;
      await audio.current.play();
      enabled.current = true;
      setSound(true);
      if (!pending.length) previewTimer.current = setTimeout(stopSiren, 1200);
      setMessage('Siren enabled. New order aane par yahi sound bajega.');
    } catch {
      enabled.current = false;
      setSound(false);
      setMessage('Sound start nahi hua. Browser ki sound permission check karke dobara try karein.');
    }
  };

  const enablePush = async () => {
    setBusy(true);
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw Error('Background notifications are unavailable in this browser.');
      if (await Notification.requestPermission() !== 'granted') throw Error('Notifications were not allowed. You can change this in your browser settings.');
      const registration = await navigator.serviceWorker.register('/order-notifications.js');
      await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: bytes(publicKey.current)});
      await shopApi(`/commerce/shops/${shopId}/push`, {method: 'POST', body: {subscription: subscription.toJSON()}});
      setPush(true);
      setMessage('Background order notifications enabled. Sound depends on your device settings.');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  };
  const disablePush = async () => {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/order-notifications.js');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await shopApi(`/commerce/shops/${shopId}/push`, {method: 'DELETE', body: {endpoint: subscription.endpoint}});
        await subscription.unsubscribe();
      }
      setPush(false);
      setMessage('Background notifications disabled on this device.');
    } catch (error) { setMessage(error.message); } finally { setBusy(false); }
  };

  return (
    <section className={`co-alerts ${pending.length ? 'is-new' : ''}`} aria-label="Shop order alerts">
      <div className="co-alerts-top">
        <div className="co-alerts-heading">
          <span className="co-alerts-icon" aria-hidden="true">{pending.length ? '!' : '♪'}</span>
          <div>
            <span className="co-alerts-eyebrow">ORDER DESK</span>
            <strong>{pending.length ? `${pending.length} new order request${pending.length > 1 ? 's' : ''}` : 'Ready for new orders'}</strong>
          </div>
        </div>
        <span className="co-alerts-status">{pending.length ? 'Action needed' : 'Listening'}</span>
      </div>
      <p className="co-alerts-description">{pending.length ? 'Review the request and confirm it for your customer.' : 'New orders will appear here as soon as they arrive.'}</p>
      <div className="co-alerts-actions">
        {pending.length > 0 && <button type="button" className="co-alerts-button co-alerts-primary" onClick={onView}>View orders <span aria-hidden="true">→</span></button>}
        <button type="button" className={`co-alerts-button co-alerts-control ${sound ? 'is-active' : ''}`} onClick={toggleSound} aria-pressed={sound}>
          <span aria-hidden="true">♫</span>{sound ? 'Mute siren' : 'Turn on siren'}
        </button>
        <button type="button" className={`co-alerts-button co-alerts-control ${push ? 'is-active' : ''}`} disabled={busy} onClick={push ? disablePush : enablePush} aria-pressed={push}>
          <span aria-hidden="true">▣</span>{busy ? 'Please wait…' : push ? 'Disable phone alerts' : 'Enable phone alerts'}
        </button>
      </div>
      <small className="co-alerts-note" role="status">{message || 'Turn on the siren once after opening this dashboard. Phone alerts use your device notification sound.'}</small>
    </section>
  );
}
