import React from 'react';
import { Copy, Share2 } from 'lucide-react';
import { Card } from './Phone';
import { Btn } from './ui';
import { useApp } from '../state/AppContext';
import { copyText, shareText } from '../lib/share';

export interface Temp { name: string; username?: string; password: string; message: string }
/** Shown ONCE after the Admin creates a login or gives a temporary password: the password, and a ready message to send to the member. */
export function TempPasswordCard({ temp, onDone }: { temp: Temp; onDone: () => void }) {
  const { notify } = useApp(); const first = temp.name.split(' ')[0];
  const send = async () => { const r = await shareText('Paluwagan login', temp.message); if (r === 'copied') notify('Message copied. Paste it in WhatsApp, Messenger or SMS.'); };
  const copy = async () => notify((await copyText(temp.message)) ? 'Message copied.' : 'Could not copy.');
  return (
    <Card className="form"><b>Temporary login for {temp.name}</b>
      <div className="acct">{temp.username && <small className="muted">Username (mobile number)</small>}{temp.username && <strong>{temp.username}</strong>}<small className="muted">Temporary password · shown only now</small><strong>{temp.password}</strong></div>
      <small className="pre muted">{temp.message}</small>
      <Btn onClick={send}><Share2 size={16} /> Send to {first}</Btn>
      <Btn tone="ghost" onClick={copy}><Copy size={16} /> Copy message</Btn>
      <Btn tone="ghost" onClick={onDone}>Done</Btn>
      <small className="muted">{first} must choose a new password right after the first login.</small></Card>
  );
}
