import { useEffect, useState } from 'react';
import { CloudUpload, Database, Trash2, ShieldCheck, Eye, EyeOff, Pencil } from 'lucide-react';
import { useApp } from '../data/store';
import { cacheStats, clearMediaCache, commitMedia, flushUploads, mb } from '../lib/media';
import { APP_VERSION } from '../env';
import { AppFooter } from '../ui/AppFooter';
import { isVersion } from '../lib/version';
import type { Release } from '../types';
import { Field, ImagePicker, StoredImage, TopBar } from '../ui/kit';
import type { Nav } from './AdminApp';

function PublishUpdate() {
  const { repo, run, toast } = useApp();
  const [f, setF] = useState<Release>({ app: 'client', latestVersion: '', minVersion: '1.0.0', apkUrl: '', notes: '', forceUpdate: false, latestBuild: null, apkSha256: null });
  const [cur, setCur] = useState<Record<string, string>>({});
  useEffect(() => { void Promise.all((['client', 'admin'] as const).map(a => repo.latestRelease(a).then(r => [a, r?.latestVersion ?? '—'] as const))).then(x => setCur(Object.fromEntries(x))); }, [repo]);
  async function publish() {
    if (!isVersion(f.latestVersion) || !isVersion(f.minVersion)) return toast('Versions must look like 1.2.0', 'err');
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/\S+\.apk$/.test(f.apkUrl.trim())) return toast('For safety the APK link must be a GitHub release download ending in .apk', 'err');
    if (f.apkSha256 && !/^[0-9a-f]{64}$/i.test(f.apkSha256.trim())) return toast('SHA-256 must be 64 hex characters (or leave it empty).', 'err');
    await run(() => repo.publishRelease({ ...f, apkUrl: f.apkUrl.trim(), apkSha256: f.apkSha256?.trim().toLowerCase() || null }), `Update v${f.latestVersion} published for ${f.app}`);
  }
  return (
    <div className="card mt-4">
      <b className="font-display text-[17px]">Publish app update</b>
      <p className="mt-1 text-[12px] text-[color:var(--muted)]">Live now — Client: <b>{cur.client ?? '…'}</b> · Admin: <b>{cur.admin ?? '…'}</b>. This phone: v{APP_VERSION}. Phones show the update popup when the version — or, for the same version, the build number — is higher than the one installed. GitHub can publish this automatically (see docs/AUTO_UPDATE.md).</p>
      <Field label="App"><select className="input" value={f.app} onChange={e => setF({ ...f, app: e.target.value as Release['app'] })}><option value="client">Client app</option><option value="admin">Admin app</option></select></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="New version"><input className="input" placeholder="1.2.0" value={f.latestVersion} onChange={e => setF({ ...f, latestVersion: e.target.value })} /></Field><Field label="Minimum allowed"><input className="input" placeholder="1.0.0" value={f.minVersion} onChange={e => setF({ ...f, minVersion: e.target.value })} /></Field></div>
      <Field label="Build number (optional — lets you release without changing the version)"><input className="input" type="number" inputMode="numeric" min="1" placeholder="107" value={f.latestBuild ?? ''} onChange={e => setF({ ...f, latestBuild: e.target.value === '' ? null : Math.round(Number(e.target.value)) })} /></Field>
      <Field label="APK download link (https)"><input className="input" inputMode="url" placeholder="https://github.com/…/EatMate-Client-v1.2.0.apk" value={f.apkUrl} onChange={e => setF({ ...f, apkUrl: e.target.value })} /></Field>
      <Field label="SHA-256 of the APK (optional, extra safety)"><input className="input font-mono text-[12px]" value={f.apkSha256 ?? ''} onChange={e => setF({ ...f, apkSha256: e.target.value })} placeholder="auto-filled when GitHub publishes it" /></Field>
      <Field label="What's new"><input className="input" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} placeholder="Faster ordering, bug fixes" /></Field>
      <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-yellow-500" checked={f.forceUpdate} onChange={e => setF({ ...f, forceUpdate: e.target.checked })} /> Force update (users cannot skip)</label>
      <button className="btn mt-4" onClick={publish}>Publish update</button>
    </div>
  );
}

export function SettingsPage({ nav }: { nav: Nav }) {
  const { snap, repo, run, signOut, toast, online, refresh } = useApp(); const [bn, setBn] = useState({ path: snap.settings.bannerPath, title: snap.settings.bannerTitle, subtitle: snap.settings.bannerSubtitle }); const [gx, setGx] = useState({ deliveredBannerPath: snap.settings.deliveredBannerPath, chefPath: snap.settings.chefPath }); const [gxEdit, setGxEdit] = useState<'delivered' | 'chef' | null>(null); const [gxBusy, setGxBusy] = useState(false);
  const [bnBusy, setBnBusy] = useState(false); const [code, setCode] = useState(''); const [showCode, setShowCode] = useState(false);
  useEffect(() => { void repo.adminCode().then(setCode).catch(() => setCode('')); }, [repo]); const [s, setS] = useState(snap.settings); const [cache, setCache] = useState({ files: 0, bytes: 0, pending: 0 });
  useEffect(() => { void cacheStats().then(setCache); }, []);
  const n = (k: keyof typeof s) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value) });
  return (
    <>
      <TopBar title="System Settings" onBack={() => nav.go({ more: null })} />
      <div className="scroll">
        <div className="card">
          <b className="font-display text-[17px]">Business</b>
          <Field label="Business name"><input className="input" value={s.businessName} onChange={e => setS({ ...s, businessName: e.target.value })} /></Field>
          <p className="mt-2 rounded-xl bg-black/[.04] p-3 text-[12.5px] text-[color:var(--muted)]">GCash number, QR and cash options are now in <b>More → Payment options</b>.</p>
          <div className="grid grid-cols-2 gap-3"><Field label="Delivery fee (₱)"><input className="input" type="number" min="0" inputMode="decimal" value={s.deliveryFee} onChange={n('deliveryFee')} /></Field><Field label="Default orders / day"><input className="input" type="number" min="0" inputMode="numeric" value={s.defaultCapacity} onChange={n('defaultCapacity')} /></Field></div>
          <Field label={`Target profit margin: ${s.targetMarginPct}%`}><input type="range" min="10" max="90" step="5" className="w-full accent-yellow-500" value={s.targetMarginPct} onChange={n('targetMarginPct')} /></Field>
        </div>
        <div className="card mt-3">
          <b className="font-display text-[17px]">Photo upload limit</b>
          <Field label={`Maximum photo size: ${s.maxUploadMb} MB`}><input type="range" min="1" max="10" step="1" className="w-full accent-yellow-500" value={s.maxUploadMb} onChange={n('maxUploadMb')} /></Field>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--muted)]">Photos are resized on the phone to fit this limit, then uploaded. In live mode this also updates the real Supabase Storage bucket limit, so oversized files are rejected by the server too. Applies to every customer and admin device.</p>
        </div>
        <button className="btn mt-4" onClick={() => run(() => repo.saveSettings(s), 'Settings saved ✓')}>Save settings</button>

        <PublishUpdate />
        <div className="card mt-4">
          <div className="row"><Database size={20} className="text-gold-dark" /><div className="flex-1"><b>Sync & storage</b><p className="text-[12.5px] text-[color:var(--muted)]">{repo.mode === 'supabase' ? 'Connected to Supabase' : 'Demo mode — Supabase not configured'} · {online ? 'online' : 'offline'}<br />{cache.files} photos cached on this phone ({mb(cache.bytes)}) · {cache.pending} waiting to upload</p></div></div>
          <div className="mt-3 flex gap-2"><button className="btn-line btn-sm" onClick={async () => { const n2 = await flushUploads(repo); setCache(await cacheStats()); toast(n2 ? `${n2} photo(s) uploaded` : 'Nothing waiting to upload', 'ok'); }}><CloudUpload size={15} /> Sync now</button>
            <button className="btn-line btn-sm" onClick={async () => { await clearMediaCache(); setCache(await cacheStats()); toast('Phone photo cache cleared', 'ok'); }}><Trash2 size={15} /> Clear cache</button></div>
        </div>
        <div className="card mt-4">
          <b className="font-display text-[17px]">Home banner</b>
          <p className="mt-1 text-[12.5px] text-[color:var(--muted)]">The big picture at the top of the customer app. Use a wide, bright photo of your food.</p>
          <div className="mx-auto mt-3 w-full max-w-[300px] overflow-hidden rounded-xl bg-black/5"><StoredImage bucket="menu-images" path={bn.path} className="block h-auto w-full !object-contain" alt="Banner preview" /></div>
          <div className="mt-3"><ImagePicker bucket="menu-images" value={bn.path} onChange={p => setBn({ ...bn, path: p })} label="Choose banner photo" natural /></div>
          <Field label="Headline"><input className="input" maxLength={60} value={bn.title} onChange={e => setBn({ ...bn, title: e.target.value })} /></Field>
          <Field label="Second line"><input className="input" maxLength={60} value={bn.subtitle} onChange={e => setBn({ ...bn, subtitle: e.target.value })} /></Field>
          <button className="btn btn-sm mt-4" disabled={bnBusy} onClick={async () => {
            setBnBusy(true);
            try { if (bn.path && bn.path !== snap.settings.bannerPath) await commitMedia(repo, 'menu-images', bn.path); await repo.saveBanner(bn); await refresh(); toast('Banner saved ✓', 'ok'); }
            catch (e) { toast(e instanceof Error ? e.message : 'Could not save banner', 'err'); } finally { setBnBusy(false); }
          }}>Save banner</button>
        </div>
        <div className="card mt-4">
          <b className="font-display text-[17px]">App graphics</b>
          <p className="mt-1 text-[12.5px] text-[color:var(--muted)]">Tap the pencil to replace the built-in artwork with your own picture. Remove it to go back to the default.</p>
          {([['delivered', 'Delivered banner', 'Shown when an order is delivered. Wide picture (about 2:1). Put the caption in the picture; no stars needed.', 'deliveredBannerPath'], ['chef', 'Chef character', 'Transparent PNG/WebP works best. Used on the welcome card, dashboard and Delivered banner.', 'chefPath']] as const).map(([k, title, hint, key]) => (
            <div key={k} className="mt-4 border-t pt-3" style={{ borderColor: 'var(--line)' }}>
              <div className="flex items-center justify-between"><b className="text-[14px]">{title}</b><button type="button" aria-label={`Edit ${title}`} className="iconbtn !h-9 !w-9" onClick={() => setGxEdit(gxEdit === k ? null : k)}><Pencil size={16} /></button></div>
              <div className="mt-2 grid min-h-[90px] place-items-center overflow-hidden rounded-xl bg-[repeating-conic-gradient(#f3e6d4_0%_25%,#fff_0%_50%)] [background-size:16px_16px]">
                {gx[key] ? <StoredImage bucket="menu-images" path={gx[key]} className="block max-h-[190px] w-full !object-contain" alt={title} /> : <span className="py-6 text-[12.5px] font-semibold text-[color:var(--muted)]">Using the built-in design</span>}
              </div>
              <p className="mt-1.5 text-[11.5px] leading-snug text-[color:var(--muted)]">{hint}</p>
              {gxEdit === k && <div className="mt-2"><ImagePicker bucket="menu-images" value={gx[key]} onChange={p => setGx({ ...gx, [key]: p })} label={gx[key] ? 'Change picture' : 'Choose picture'} natural /></div>}
            </div>))}
          <button className="btn btn-sm mt-4" disabled={gxBusy} onClick={async () => {
            setGxBusy(true);
            try {
              for (const [k, old] of [['deliveredBannerPath', snap.settings.deliveredBannerPath], ['chefPath', snap.settings.chefPath]] as const) if (gx[k] && gx[k] !== old) await commitMedia(repo, 'menu-images', gx[k]!);
              await repo.saveGraphics(gx); await refresh(); setGxEdit(null); toast('Graphics saved ✓', 'ok');
            } catch (e) { toast(e instanceof Error ? e.message : 'Could not save graphics', 'err'); } finally { setGxBusy(false); }
          }}>Save graphics</button>
        </div>
        <div className="card mt-4">
          <div className="row"><ShieldCheck size={20} className="text-gold-dark" /><div className="flex-1"><b>Admin access</b><p className="text-[12.5px] text-[color:var(--muted)]">Give this code to someone you trust. They register in the Admin app and enter it. It changes automatically after each use.</p></div></div>
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-ink px-4 py-3"><span className="flex-1 select-all font-mono text-[18px] font-bold tracking-[.25em] text-gold-2">{showCode ? (code || '—') : '••••••••••••'}</span>
            <button className="iconbtn" aria-label="Show code" onClick={() => setShowCode(!showCode)}>{showCode ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>
          <div className="mt-3 flex gap-2"><button className="btn-line btn-sm" onClick={() => { void navigator.clipboard?.writeText(code); toast('Admin code copied', 'ok'); }}>Copy</button>
            <button className="btn-line btn-sm" onClick={async () => { if (confirm('Create a new code? The old one stops working.')) { try { setCode(await repo.regenerateAdminCode()); setShowCode(true); toast('New admin code created', 'ok'); } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); } } }}>New code</button></div>
        </div>
        <button className="btn-danger mt-4" onClick={signOut}>Logout</button>
        <AppFooter className="mt-4 text-[color:var(--muted)]" check />
      </div>
    </>
  );
}
