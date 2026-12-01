import { useEffect, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { useApp } from '../data/store';
import { clock, initials } from '../lib/format';
import { Empty, StoredImage, TopBar } from '../ui/kit';
import { ChatThread } from '../ui/ChatThread';
import type { Nav } from './AdminApp';

export function Messages({ nav }: { nav: Nav }) {
  const { snap, repo, profile, run, unread, markRead, setViewing, toast } = useApp(); const [text, setText] = useState('');
  const name = (id: string) => snap.customers.find(c => c.id === id)?.fullName ?? snap.orders.find(o => o.customerId === id)?.customerName ?? 'Customer';
  const avatar = (id: string, size: number) => { const c = snap.customers.find(x => x.id === id); const st = { width: size, height: size, fontSize: Math.max(8, size * 0.38) }; return c?.avatarPath ? <StoredImage bucket="user-uploads" path={c.avatarPath} className="rounded-full" style={st} /> : <span className="grid flex-none place-items-center rounded-full bg-ink font-extrabold text-gold" style={st}>{initials(name(id))}</span>; };
  const ids = [...new Set(snap.messages.map(m => m.customerId))];
  const last = (id: string) => snap.messages.filter(m => m.customerId === id).slice(-1)[0];
  const thread = nav.thread; const msgs = thread ? snap.messages.filter(m => m.customerId === thread) : [];
  useEffect(() => { if (thread) markRead(thread); }, [msgs.length, msgs[msgs.length - 1]?.readAt, thread]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setViewing(thread); return () => setViewing(null); }, [thread, setViewing]);

  if (thread) return (
    <>
      <TopBar title={name(thread)} onBack={() => nav.go({ thread: null })} />
      <div className="scroll flex flex-col !pb-40">
        <ChatThread msgs={msgs} meRole="admin" myId={profile?.id ?? ''} otherAvatar={sz => avatar(thread, sz)}
          onReact={(id, e) => void run(() => repo.reactMessage(id, e))} onDelete={id => void run(() => repo.deleteMessage(id))} onCopied={() => toast('Copied', 'ok')}
          empty={<p className="py-16 text-center text-[14px] text-[color:var(--muted)]">No messages yet. Say hello 👋</p>} />
      </div>
      <div className="absolute inset-x-0 flex gap-2 border-t bg-white px-3 pt-2.5" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)', paddingBottom: 10 }}>
        <input className="input !rounded-full" maxLength={1000} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Reply…" />
        <button className="grid h-12 w-12 flex-none place-items-center rounded-full bg-gold text-white" onClick={send} aria-label="Send"><Send size={19} /></button>
      </div>
    </>
  );
  async function send() { const b = text.trim(); if (!b || !thread || !profile) return; setText(''); await run(() => repo.sendMessage(thread, null, b)); }

  return (
    <>
      <TopBar title="Customer Messages" onBack={() => nav.go({ more: null })} />
      <div className="scroll">
        {!ids.length && <Empty icon={<MessageSquare size={36} />} text="No conversations yet." />}
        {ids.sort((a, b) => last(b).createdAt.localeCompare(last(a).createdAt)).map(id => { const l = last(id); const un = unread(id); const waiting = un > 0; return (
          <button key={id} onClick={() => nav.go({ thread: id })} className="card mb-2 flex w-full items-center gap-3 text-left !p-3">
            {avatar(id, 44)}
            <div className="min-w-0 flex-1"><b className="block">{name(id)}</b><small className={'block truncate text-[12.5px] ' + (waiting ? 'font-bold text-ink' : 'text-[color:var(--muted)]')}>{l.senderRole === 'admin' ? 'You: ' : ''}{l.deleted ? 'Message unsent' : l.body}</small></div>
            <div className="text-right"><small className="text-[11px] text-[color:var(--muted)]">{clock(l.createdAt)}</small>{waiting && <i className="mx-auto mt-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold not-italic text-white">{un}</i>}</div></button>); })}
      </div>
    </>
  );
}
