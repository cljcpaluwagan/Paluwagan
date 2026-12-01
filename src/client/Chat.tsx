import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { useApp } from '../data/store';
import { Logo, TopBar } from '../ui/kit';
import { ChatThread } from '../ui/ChatThread';

export function Chat({ orderId }: { orderId?: string | null }) {
  const { snap, profile, repo, run, markRead, setViewing, toast } = useApp();
  const [text, setText] = useState('');
  const msgs = snap.messages.filter(m => m.customerId === profile?.id);
  useEffect(() => { if (profile) markRead(profile.id); }, [msgs.length, msgs[msgs.length - 1]?.readAt]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setViewing(profile?.id ?? null); return () => setViewing(null); }, [profile?.id, setViewing]);
  async function send() { const b = text.trim(); if (!b || !profile) return; setText(''); await run(() => repo.sendMessage(profile.id, orderId ?? null, b)); }
  return (
    <>
      <TopBar title="Chat with Store" left={<Logo size={36} />} />
      <div className="scroll flex flex-col !pb-40">
        {repo.mode === 'demo' && <p className="mb-2 rounded-xl bg-amber-50 p-3 text-[12.5px] font-semibold text-amber-900">Demo mode: the store’s Admin app keeps its own separate data, so it can’t receive this chat. Messages reach the store once Supabase is connected.</p>}
        <ChatThread msgs={msgs} meRole="client" myId={profile?.id ?? ''} otherAvatar={sz => <Logo size={sz} />}
          onReact={(id, e) => void run(() => repo.reactMessage(id, e))} onDelete={id => void run(() => repo.deleteMessage(id))} onCopied={() => toast('Copied', 'ok')}
          empty={<p className="py-16 text-center text-[14px] text-[color:var(--muted)]">Say hello 👋 — ask about your order or schedule.</p>} />
      </div>
      <div className="absolute inset-x-0 flex gap-2 border-t bg-white px-3 pt-2.5" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)', paddingBottom: 10 }}>
        <input className="input !rounded-full" value={text} maxLength={1000} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Message the store…" />
        <button className="grid h-12 w-12 flex-none place-items-center rounded-full bg-gold text-white" onClick={send} aria-label="Send"><Send size={19} /></button>
      </div>
    </>
  );
}
