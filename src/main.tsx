import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { AppProvider } from './data/store';
import { Toasts } from './ui/kit';
import { UpdateGate } from './ui/UpdateGate';

// __APP_ROLE__ is fixed at build time, so each APK only contains its own app.
async function boot() {
  const App = __APP_ROLE__ === 'admin' ? (await import('./admin/AdminApp')).default : (await import('./client/ClientApp')).default;
  createRoot(document.getElementById('root')!).render(<React.StrictMode><UpdateGate><AppProvider><App /><Toasts /></AppProvider></UpdateGate></React.StrictMode>);
}
void boot();
