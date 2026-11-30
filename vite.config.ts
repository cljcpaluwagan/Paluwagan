import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Production-only Content-Security-Policy: the app may only talk to its own Supabase project and the GitHub release check, and may only load its own code and images.
// 'unsafe-inline' for scripts is kept because some Android WebViews inject the Capacitor bridge inline.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  let supa = ''; try { supa = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : ''; } catch { /* demo build */ }
  const connect = ["'self'", supa, supa.replace('https://', 'wss://'), 'https://*.supabase.co', 'wss://*.supabase.co', 'https://api.github.com'].filter(Boolean).join(' ');
  const csp = `default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co${supa ? ' ' + supa : ''}; font-src 'self' data:; connect-src ${connect}; object-src 'none'; base-uri 'self'; form-action 'none'`;
  return { plugins: [react(), { name: 'csp', apply: 'build', transformIndexHtml: { order: 'post', handler: (html: string) => html.replace('</head>', `<meta http-equiv="Content-Security-Policy" content="${csp}"></head>`) } }] };
});
