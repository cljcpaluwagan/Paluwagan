// Native Android tweaks applied after `cap add/sync` (runs from the Capacitor hooks in package.json). Safe to run many times.
// 1) Turn OFF Android/Google autofill for the whole app, so saved emails/passwords are never suggested or re-filled.
// 2) Add the ApkInstaller plugin: downloads the new APK inside the app and opens the Android installer (one-tap updates).
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const root = process.env.CAPACITOR_ROOT_DIR || process.cwd();
const javaRoot = process.env.JAVA_SRC_DIR || join(root, 'android', 'app', 'src', 'main', 'java');
if (!existsSync(javaRoot)) { console.log('[native] no android java dir yet - skipping'); process.exit(0); }

function find(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { const r = find(p); if (r) return r; }
    else if (n === 'MainActivity.java') return p;
  }
  return null;
}
const file = find(javaRoot);
if (!file) { console.log('[native] MainActivity.java not found - skipping'); process.exit(0); }
const src = readFileSync(file, 'utf8');
const pkg = /^\s*package\s+([\w.]+);/m.exec(src)?.[1];
if (!pkg || !src.includes('BridgeActivity')) { console.log('[native] unexpected MainActivity - leaving it alone'); process.exit(0); }

// ---- the plugin ------------------------------------------------------------------------------------------------
writeFileSync(join(dirname(file), 'ApkInstallerPlugin.java'), `package ${pkg};

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Downloads an APK into the app cache and opens Android's package installer. */
@CapacitorPlugin(name = "ApkInstaller")
public class ApkInstallerPlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        try {
            Context c = getContext();
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            JSObject r = new JSObject();
            r.put("versionName", pi.versionName);
            long code = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            r.put("versionCode", code);
            call.resolve(r);
        } catch (Exception e) {
            call.reject("info failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void install(final PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) { call.reject("A valid https link is required"); return; }
        final String sha = call.getString("sha256");
        final Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            // first time: send the user to the "Install unknown apps" switch for THIS app
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(s);
            call.reject("NEEDS_PERMISSION");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    File dir = new File(ctx.getCacheDir(), "update");
                    dir.mkdirs();
                    File out = new File(dir, "update.apk");
                    download(url, out);
                    if (sha != null && sha.length() > 0 && !sha.equalsIgnoreCase(sha256Of(out))) {
                        out.delete();
                        throw new Exception("the file does not match its checksum - not installed");
                    }
                    Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", out);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(i);
                    call.resolve();
                } catch (Exception e) {
                    call.reject("Download failed: " + e.getMessage());
                }
            }
        }).start();
    }

    private static String sha256Of(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new java.io.FileInputStream(f);
        try {
            byte[] b = new byte[32768];
            int r;
            while ((r = in.read(b)) != -1) md.update(b, 0, r);
        } finally {
            in.close();
        }
        StringBuilder sb = new StringBuilder();
        for (byte x : md.digest()) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private void download(String link, File out) throws Exception {
        String current = link;
        HttpURLConnection c = null;
        for (int n = 0; n < 6; n++) {                       // GitHub release links redirect to another host
            c = (HttpURLConnection) new URL(current).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("bad redirect");
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            if (code != 200) throw new Exception("HTTP " + code);
            break;
        }
        long total = c.getContentLengthLong();
        InputStream in = c.getInputStream();
        FileOutputStream o = new FileOutputStream(out);
        try {
            byte[] buf = new byte[32768];
            long done = 0;
            int last = -1;
            int r;
            while ((r = in.read(buf)) != -1) {
                o.write(buf, 0, r);
                done += r;
                if (total > 0) {
                    int p = (int) (done * 100 / total);
                    if (p != last) {
                        last = p;
                        JSObject e = new JSObject();
                        e.put("percent", p);
                        notifyListeners("progress", e);
                    }
                }
            }
        } finally {
            o.close();
            in.close();
            c.disconnect();
        }
    }
}
`);

// ---- MainActivity: autofill off + register the plugin ----------------------------------------------------------
writeFileSync(file, `package ${pkg};

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkInstallerPlugin.class);   // one-tap updates (must be registered before super.onCreate)
        super.onCreate(savedInstanceState);
        // no password-manager / autofill popups inside the app (API 26+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getWindow().getDecorView().setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        }
        // Phone BACK button: ask the web app to close its top-most popup / screen (window.__eatmateBack in src/lib/backStack.ts).
        // Only when nothing is open does BACK leave the app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                final WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) { finish(); return; }
                wv.evaluateJavascript("(function(){try{return window.__eatmateBack?window.__eatmateBack():false}catch(e){return false}})()", value -> {
                    if (!"true".equals(value)) finish();
                });
            }
        });
    }
}
`);
console.log('[native] MainActivity + ApkInstallerPlugin written in', dirname(file));

// ---- AndroidManifest: permission to install APKs + FileProvider (Capacitor's template already has the provider) ---
const manifest = process.env.ANDROID_MANIFEST || join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (existsSync(manifest)) {
  let m = readFileSync(manifest, 'utf8');
  // NOTE: REQUEST_INSTALL_PACKAGES is deliberately NOT added (and is removed if present). Apps that can install other APKs are flagged
  // "Harmful app blocked" by Google Play Protect when sideloaded. Updates now open the APK download link in the browser instead.
  if (m.includes('REQUEST_INSTALL_PACKAGES')) { m = m.replace(/\s*<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"\s*\/>/g, ''); console.log('[native] removed REQUEST_INSTALL_PACKAGES'); }
  if (!m.includes('.fileprovider')) {
    m = m.replace('</application>', `        <provider android:name="androidx.core.content.FileProvider" android:authorities="\${applicationId}.fileprovider" android:exported="false" android:grantUriPermissions="true">
            <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/file_paths" />
        </provider>
    </application>`);
    console.log('[native] added FileProvider');
  }
  writeFileSync(manifest, m);
  // the provider must be allowed to share the app cache folder
  const paths = join(dirname(manifest), 'res', 'xml', 'file_paths.xml');
  mkdirSync(dirname(paths), { recursive: true });
  if (!existsSync(paths)) writeFileSync(paths, '<?xml version="1.0" encoding="utf-8"?>\n<paths xmlns:android="http://schemas.android.com/apk/res/android">\n    <cache-path name="my_cache_images" path="." />\n</paths>\n');
  else { const x = readFileSync(paths, 'utf8'); if (!x.includes('cache-path')) writeFileSync(paths, x.replace('</paths>', '    <cache-path name="my_cache_images" path="." />\n</paths>')); }
} else console.log('[native] AndroidManifest.xml not found - skipped permission/FileProvider');
