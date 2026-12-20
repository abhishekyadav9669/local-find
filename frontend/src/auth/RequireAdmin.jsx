import {useFeedbackState} from '../feedback/useFeedbackState';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { websiteApi } from '../website/api';

export default function RequireAdmin({ children }) {
  const [status, setStatus] = useState('checking');
  const [error, setError] = useFeedbackState('error','');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!localStorage.getItem('token')) { setStatus('login'); return; }
    const controller = new AbortController();
    setStatus('checking');
    websiteApi('/admin/themes', { signal: controller.signal }).then(() => setStatus('allowed')).catch(err => {
      if (err.name === 'AbortError') return;
      if (err.status === 401 || err.status === 403) setStatus('login');
      else { setError(err.message); setStatus('error'); }
    });
    return () => controller.abort();
  }, [retry]);
  if (status === 'login') return <Navigate to="/admin/login" replace state={{ returnTo: '/admin' }} />;
  if (status === 'allowed') return children;
  return <main style={{ padding: '15vh 24px', textAlign: 'center', fontFamily: 'system-ui' }}><h1>Local Find Admin</h1>{status === 'error' ? <><p role="alert">{error}</p><button onClick={() => setRetry(n => n + 1)}>Try again</button></> : <p role="status">Checking admin access…</p>}</main>;
}
