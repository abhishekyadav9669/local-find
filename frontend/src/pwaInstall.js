let deferredPrompt = null;
let initialized = false;
const listeners = new Set();

function publish() {
  for (const listener of listeners) listener(Boolean(deferredPrompt));
}

export function initializePwaInstall() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    publish();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    publish();
  });
}

export function subscribePwaInstall(listener) {
  listeners.add(listener);
  listener(Boolean(deferredPrompt));
  return () => listeners.delete(listener);
}

export async function promptPwaInstall() {
  const prompt = deferredPrompt;
  if (!prompt) return null;
  deferredPrompt = null;
  publish();
  await prompt.prompt();
  return (await prompt.userChoice).outcome;
}
