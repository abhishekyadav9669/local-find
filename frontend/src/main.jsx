import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { initializePwaInstall } from './pwaInstall.js'

// Aapki actual Google Client ID
const GOOGLE_CLIENT_ID = "297822896326-p8cch2nl8ft2jk5pejq78fkbljtv1s4s.apps.googleusercontent.com";
initializePwaInstall();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/order-notifications.js').catch(() => {});
  }, { once: true });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
    </GoogleOAuthProvider>
  </React.StrictMode>,
)
