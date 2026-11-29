import React, { useState } from 'react';
import { Mail, User as UserIcon, ArrowLeft, Send } from 'lucide-react';
import { Phone, Card } from '../components/Phone';
import { Btn, Field } from '../components/ui';
import { useApp } from '../state/AppContext';
import { fmtDate, todayISO } from '../lib/dates';
import { boxes, markRead, readIds, unreadCount, type Item } from '../lib/inbox';

const when = (iso: string) => { const d = new Date(iso); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return day === todayISO() ? d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }) : fmtDate(day).replace(/, \d{4}$/, ''); };

/** Inbox / Sent. A member can only write to the Admin. Tap a message to read it; Admin / Cashier can reply from there. */
export default function Messages() {
  const { user, snap, nameOf, run } = useApp();
  const [tab, setTab] = useState<'in' | 'sent'>('in');
  const [openItem, setOpenItem] = useState<Item | null>(null);
  const [compose, setCompose] = useState<null | { toId: string | null; toName?: string }>(null);
  const [text, setText] = useState('');
  if (!user || !snap) return null;
  const member = user.role === 'MEMBER', { inbox, sent } = boxes(user, snap, nameOf), read = readIds(user.id), unread = unreadCount(user.id, inbox);
  const list = tab === 'in' ? inbox : sent;
  const send = async () => { if (!text.trim() || !compose) return; const ok = await run(r => r.sendMessage({ toId: compose.toId, toName: compose.toName, text }), 'Message sent'); if (ok) { setText(''); setCompose(null); setOpenItem(null); setTab('sent'); } };

  if (compose) return (
    <Phone title={compose.toId || !member ? 'Reply' : 'New message'} active={0} back right="settings">
      <Card className="form"><Field label={`To: ${compose.toName ?? 'Admin'}`}><textarea value={text} maxLength={400} placeholder="Type your message…" onChange={e => setText(e.target.value)} autoFocus /></Field>
        <small className="muted">{text.length}/400</small>
        <Btn onClick={send} disabled={!text.trim()}><Send size={16} /> Send</Btn>
        <Btn tone="ghost" onClick={() => { setCompose(null); setText(''); }}>Cancel</Btn></Card>
    </Phone>);

  if (openItem) return (   // tap a message -> read the whole thing
    <Phone title="Message" active={0} back right="settings">
      <Card><b>{openItem.name}</b><small className="muted" style={{ display: 'block', margin: '4px 0 10px' }}>{when(openItem.at)}{openItem.tag ? ` · ${openItem.tag}` : ''}</small>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{openItem.text}</p></Card>
      {openItem.canReply && <Btn onClick={() => setCompose({ toId: member ? null : openItem.replyToId ?? null, toName: member ? 'Admin' : openItem.replyToName })}><Send size={16} /> Reply</Btn>}
      <Btn tone="ghost" onClick={() => setOpenItem(null)}><ArrowLeft size={16} /> All messages</Btn>
    </Phone>);

  return (
    <Phone title="Messages" active={0} back right="settings">
      <div className="tabs"><span onClick={() => setTab('in')}>{tab === 'in' ? <b>Inbox{unread ? ` (${unread})` : ''}</b> : `Inbox${unread ? ` (${unread})` : ''}`}</span><span onClick={() => setTab('sent')}>{tab === 'sent' ? <b>Sent</b> : 'Sent'}</span></div>
      {list.length > 0 && <Card className="msg-list">{list.map(i => { const isNew = tab === 'in' && !read.has(i.id);
        return <div className="msg-row" key={i.id} role="button" onClick={() => { if (tab === 'in') markRead(user.id, i.id); setOpenItem(i); }}>
          <span className="msg-ava"><UserIcon /></span>
          <div className="msg-body"><b>{i.name}</b><small className="muted">{i.text}</small></div>
          <div className="msg-meta"><small className="muted">{when(i.at)}</small>{isNew && <i className="msg-badge">1</i>}</div></div>; })}</Card>}
      {list.length === 0 && <Card><p className="muted" style={{ textAlign: 'center' }}>{tab === 'in' ? 'No messages yet. You are all caught up.' : 'You have not sent anything yet.'}</p></Card>}
      <div className="msg-empty"><span className="msg-env"><Mail />{unread > 0 && <i className="msg-badge">{unread}</i>}</span>
        {member ? <><b>Message Admin Only</b><small className="muted">You can only send messages<br />to the administrator.</small><Btn onClick={() => setCompose({ toId: null, toName: 'Admin' })}><Send size={16} /> New message</Btn></>
          : <><b>{user.role === 'ADMIN' ? 'Members write to you here' : 'Reminders you send show under Sent'}</b><small className="muted">Open a message to reply.</small></>}</div>
    </Phone>
  );
}
