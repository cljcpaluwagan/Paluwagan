import { useEffect, useState } from 'react';
import { Database, LogOut, Trash2 } from 'lucide-react';
import { useApp } from '../data/store';
import { cacheStats, clearMediaCache, commitMedia, mb } from '../lib/media';
import { initials } from '../lib/format';
import { AppFooter } from '../ui/AppFooter';
import { Field, ImagePicker, StoredImage, TopBar } from '../ui/kit';
import { validMobile } from './Auth';
import { ShareCard } from '../ui/ShareApps';

export function ProfileScreen() {
  const { profile, repo, setProfile, signOut, toast, snap } = useApp();
  const [f, setF] = useState({ fullName: profile?.fullName ?? '', mobile: profile?.mobile ?? '', location: profile?.location ?? '', address: profile?.address ?? '' });
  const [avatar, setAvatar] = useState<string | null>(profile?.avatarPath ?? null); const [busy, setBusy] = useState(false);
  const [cache, setCache] = useState({ files: 0, bytes: 0, pending: 0 });
  useEffect(() => { void cacheStats().then(setCache); }, []);
  if (!profile) return null;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (f.fullName.trim().length < 3 || f.address.trim().length < 8 || !validMobile(f.mobile)) return toast('Please complete name, a valid mobile number and your full address.', 'err');
    setBusy(true);
    try {
      if (avatar && avatar !== profile!.avatarPath) await commitMedia(repo, 'user-uploads', avatar);   // upload first → DB stores filename only
      setProfile(await repo.updateProfile({ ...f, avatarPath: avatar })); toast('Profile saved ✓', 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'err'); } finally { setBusy(false); }
  }

  return (
    <>
      <TopBar title="My Profile" />
      <div className="scroll">
        <div className="card-dark flex items-center gap-4">
          {avatar ? <StoredImage bucket="user-uploads" path={avatar} className="h-16 w-16 rounded-full" /> : <div className="grid h-16 w-16 place-items-center rounded-full bg-gold text-[22px] font-extrabold text-ink">{initials(f.fullName)}</div>}
          <div><b className="text-[17px] text-gold">{profile.fullName}</b><p className="text-[13px] text-white/60">{profile.email}</p></div>
        </div>
        <div className="card mt-3">
          <Field label="Profile photo"><ImagePicker bucket="user-uploads" ownerFolder={profile.id} value={avatar} onChange={setAvatar} round label="Add photo" /></Field>
          <Field label="Full name"><input className="input" value={f.fullName} onChange={set('fullName')} /></Field>
          <Field label="Mobile number"><input className="input" inputMode="tel" value={f.mobile} onChange={set('mobile')} /></Field>
          <Field label="Location"><input className="input" value={f.location} onChange={set('location')} /></Field>
          <Field label="Complete address"><input className="input" value={f.address} onChange={set('address')} /></Field>
          <button className="btn mt-5" disabled={busy} onClick={save}>Save Profile</button>
        </div>
        <div className="card mt-3">
          <div className="row"><Database size={20} className="text-gold-dark" /><div className="flex-1"><b>Photo storage on this phone</b><p className="text-[12.5px] text-[color:var(--muted)]">{cache.files} photos · {mb(cache.bytes)}{cache.pending ? ` · ${cache.pending} waiting to upload` : ''}. Photos load instantly from here and are safely stored in the cloud.</p></div></div>
          <button className="btn-line btn-sm mt-3" onClick={async () => { await clearMediaCache(); setCache(await cacheStats()); toast('Phone photo cache cleared', 'ok'); }}><Trash2 size={15} /> Clear cache</button>
        </div>
        <ShareCard app="client" title="Share EatMate with friends" />
        <button className="btn-danger mt-4" onClick={signOut}><LogOut size={18} /> Logout</button>
        <AppFooter className="mt-4 text-[color:var(--muted)]" check extra={`${repo.mode === 'demo' ? 'Demo mode' : 'Live'} · uploads up to ${snap.settings.maxUploadMb} MB`} />
      </div>
    </>
  );
}
