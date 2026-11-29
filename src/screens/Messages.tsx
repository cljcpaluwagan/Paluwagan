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
  const [compose, setCompose] = useState<null | { toId: string | null; toName?: string; pick?: boolean }>(null);
  const [text, setText] = useState('');
  if (!user || !snap) return null;
  const member = user.role === 'MEMBER', { inbox, sent } = boxes(user, snap, nameOf), read = readIds(user.id), unread = unreadCount(user.id, inbox);
  const dir = snap.directory ?? [];
  // who may be chosen: member = the Admin (and the Cashier when the Admin switched it on); Admin / Cashier = each other and every member with an account
  const targets: { id: string | null; name: string }[] = member
    ? [{ id: null, name: 'Admin' }, ...(snap.msgCashier ? dir.filter(d => d.role === 'CASHIER').map(d => ({ id: d.id, name: 'Cashier ' + d.name })) : [])]
    : [...(user.role === 'CASHIER' ? [{ id: null as string | null, name: 'Admin' }] : []), ...dir.filter(d => d.id !== user.id).map(d => ({ id: d.id as string | null, name: `${d.name}${d.role === 'MEMBER' ? '' : ' (' + d.role[0] + d.role.slice(1).toLowerCase() + ')'}` }))];
  const canPick = targets.length > 1;
  const list = tab === 'in' ? inbox : sent;
  const send = async () => { if (!text.trim() || !compose) return; const ok = await run(r => r.sendMessage({ toId: compose.toId, toName: compose.toName, text }), 'Message sent'); if (ok) { setText(''); setCompose(null); setOpenItem(null); setTab('sent'); } };

  if (compose) return (
    <Phone title={compose.pick ? 'New message' : compose.toId || !member ? 'Reply' : 'New message'} active={0} back right="settings">
      <Card className="form">
        {compose.pick && <Field label="To"><select value={compose.toId ?? ''} onChange={e => { const t = targets.find(x => (x.id ?? '') === e.target.value); setCompose({ ...compose, toId: t?.id ?? null, toName: t?.name }); }}>{targets.map(t => <option key={t.id ?? 'admin'} value={t.id ?? ''}>{t.name}</option>)}</select></Field>}
        <Field label={compose.pick ? 'Message' : `To: ${compose.toName ?? 'Admin'}`}><textarea value={text} maxLength={400} placeholder="Type your message…" onChange={e => setText(e.target.value)} autoFocus /></Field>
        <small className="muted">{text.length}/400</small>
        <Btn onClick={send} disabled={!text.trim()}><Send size={16} /> Send</Btn>
        <Btn tone="ghost" onClick={() => { setCompose(null); setText(''); }}>Cancel</Btn></Card>
    </Phone>);

  if (openItem) return (   // tap a message -> read the whole thing
    <Phone title="Message" active={0} back right="settings">
      <Card><b>{openItem.name}</b><small className="muted" style={{ display: 'block', margin: '4px 0 10px' }}>{when(openItem.at)}{openItem.tag ? ` · ${openItem.tag}` : ''}</small>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{openItem.text}</p></Card>
      {openItem.canReply && <Btn onClick={() => { const toCashier = member && snap.msgCashier && dir.some(d => d.id === openItem.replyToId && d.role === 'CASHIER'); setCompose(member && !toCashier ? { toId: null, toName: 'Admin' } : { toId: openItem.replyToId ?? null, toName: openItem.replyToName }); }}><Send size={16} /> Reply</Btn>}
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
        {member ? <><b>{snap.msgCashier ? 'Message the Admin or Cashier' : 'Message Admin Only'}</b><small className="muted">{snap.msgCashier ? <>You can send messages to the<br />Admin or the Cashier.</> : <>You can only send messages<br />to the administrator.</>}</small><Btn onClick={() => setCompose({ toId: null, toName: 'Admin', pick: canPick })}><Send size={16} /> New message</Btn></>
          : <><b>{user.role === 'ADMIN' ? 'Write to the Cashier or a member' : 'Write to the Admin or a member'}</b><small className="muted">Or open a message to reply.</small><Btn onClick={() => setCompose({ toId: targets[0]?.id ?? null, toName: targets[0]?.name, pick: true })} disabled={targets.length === 0}><Send size={16} /> New message</Btn></>}</div>
    </Phone>
  );
}
