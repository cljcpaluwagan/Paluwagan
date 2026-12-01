// Messenger-style conversation: avatars, grouped bubbles, time dividers, "Seen", emoji reactions, copy + unsend (press & hold a message).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import type { Message, Role } from '../types';
import { clock } from '../lib/format';
import { Sheet } from './kit';

const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const GROUP_MS = 5 * 60_000;      // same sender within 5 min = one group (avatar only on the last bubble)
const DIVIDER_MS = 15 * 60_000;   // 15+ min gap = show a time divider

interface Props {
  msgs: Message[];
  meRole: Role;
  myId: string;
  /** avatar of the person on the other side, drawn at the given pixel size */
  otherAvatar: (size: number) => ReactNode;
  onReact: (id: string, emoji: string | null) => void;
  onDelete: (id: string) => void;
  onCopied?: () => void;
  empty?: ReactNode;
}

export function ChatThread({ msgs, meRole, myId, otherAvatar, onReact, onDelete, onCopied, empty }: Props) {
  const [menu, setMenu] = useState<Message | null>(null);
  const [timeFor, setTimeFor] = useState<string | null>(null);
  const timer = useRef<number | null>(null); const held = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs.length, msgs[msgs.length - 1]?.readAt]);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const press = (m: Message) => ({
    onPointerDown: () => { held.current = false; if (m.deleted) return; timer.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(15); setMenu(m); }, 380); },
    onPointerUp: () => { if (timer.current) window.clearTimeout(timer.current); },
    onPointerLeave: () => { if (timer.current) window.clearTimeout(timer.current); },
    onPointerMove: () => { if (timer.current) window.clearTimeout(timer.current); },
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (!m.deleted) setMenu(m); },
    onClick: () => { if (held.current) { held.current = false; return; } setTimeFor(t => t === m.id ? null : m.id); },
  });

  const lastMine = [...msgs].reverse().find(m => m.senderRole === meRole && !m.deleted);
  const live = menu ? msgs.find(m => m.id === menu.id) ?? null : null;   // menu reflects latest reactions
  const myReaction = live?.reactions[myId];

  return (
    <>
      {!msgs.length && empty}
      {msgs.map((m, i) => {
        const mine = m.senderRole === meRole; const prev = msgs[i - 1]; const next = msgs[i + 1];
        const t = new Date(m.createdAt).getTime();
        const divider = !prev || t - new Date(prev.createdAt).getTime() > DIVIDER_MS;
        const joinPrev = !!prev && !divider && prev.senderRole === m.senderRole && t - new Date(prev.createdAt).getTime() < GROUP_MS;
        const joinNext = !!next && next.senderRole === m.senderRole && new Date(next.createdAt).getTime() - t < GROUP_MS && new Date(next.createdAt).getTime() - t <= DIVIDER_MS;
        const counts = Object.values(m.reactions ?? {}).reduce<Record<string, number>>((a, e) => { a[e] = (a[e] ?? 0) + 1; return a; }, {});
        const hasReact = Object.keys(counts).length > 0;
        const tail = mine ? (joinNext ? '' : 'rounded-br-md') : (joinNext ? '' : 'rounded-bl-md');
        const color = m.deleted ? 'border border-dashed border-black/20 bg-transparent italic text-black/45' : mine ? 'bg-ink text-white' : 'border bg-white';
        return (
          <div key={m.id}>
            {divider && <p className="my-2 text-center text-[11px] font-semibold text-black/40">{clock(m.createdAt)}</p>}
            <div className={'flex items-end gap-1.5 ' + (mine ? 'justify-end' : 'justify-start') + (joinPrev ? ' mt-0.5' : ' mt-2') + (hasReact ? ' mb-3' : '')}>
              {!mine && <div className="w-7 flex-none">{!joinNext && otherAvatar(28)}</div>}
              <div className={'relative max-w-[78%] ' + (mine ? 'items-end' : 'items-start')}>
                <div {...press(m)} style={{ WebkitTouchCallout: 'none', touchAction: 'manipulation' }}
                  className={'select-none whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-[14px] ' + tail + ' ' + color}>
                  {m.deleted ? (mine ? 'You unsent a message' : 'This message was unsent') : m.body}
                </div>
                {hasReact && (
                  <div className={'absolute -bottom-3.5 flex gap-1 ' + (mine ? 'right-2' : 'left-2')}>
                    {Object.entries(counts).map(([e, n]) => (
                      <button key={e} onClick={() => onReact(m.id, e)} className={'flex items-center gap-0.5 rounded-full border bg-white px-1.5 py-px text-[12px] shadow-sm ' + (m.reactions[myId] === e ? 'border-gold' : 'border-black/10')}>{e}{n > 1 && <small className="text-[10px] font-bold text-black/55">{n}</small>}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {timeFor === m.id && <p className={'mt-0.5 text-[10.5px] text-black/40 ' + (mine ? 'pr-1 text-right' : 'pl-9')}>{clock(m.createdAt)}</p>}
            {mine && lastMine?.id === m.id && (
              <div className="mt-1 flex items-center justify-end gap-1 pr-1 text-[10.5px] font-semibold text-black/45">
                {m.readAt ? <><span>Seen · {clock(m.readAt)}</span><span className="opacity-90">{otherAvatar(14)}</span></> : <span>Sent</span>}
              </div>
            )}
          </div>
        );
      })}
      <div ref={end} />

      {live && (
        <Sheet title="Message" onClose={() => setMenu(null)}>
          <div className="mb-3 flex justify-between rounded-full bg-black/5 px-2 py-1.5">
            {EMOJIS.map(e => <button key={e} className={'grid h-11 w-11 place-items-center rounded-full text-[24px] transition active:scale-125 ' + (myReaction === e ? 'bg-white shadow ring-2 ring-gold' : '')} onClick={() => { onReact(live.id, e); setMenu(null); }} aria-label={'React ' + e}>{e}</button>)}
          </div>
          <div className="flex flex-col gap-2">
            <button className="btn-line flex items-center justify-center gap-2" onClick={() => { void navigator.clipboard?.writeText(live.body).then(() => onCopied?.()).catch(() => undefined); setMenu(null); }}><Copy size={17} /> Copy</button>
            {live.senderRole === meRole && <button className="btn-line flex items-center justify-center gap-2 !border-red-300 !text-red-700" onClick={() => { onDelete(live.id); setMenu(null); }}><Trash2 size={17} /> Unsend</button>}
          </div>
        </Sheet>
      )}
    </>
  );
}
