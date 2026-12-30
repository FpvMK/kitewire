package io.github.fpvmk.kitewire;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.*;

/** Shows the shared web screens and gives them drone links, cached map tiles, files and speech. */
public class MainActivity extends Activity {
  static final String HOST = "kitewire.invalid", UA = "Kitewire/1.0 (+https://github.com/FpvMK/kitewire)";
  static final Pattern TILE = Pattern.compile("^/tiles/(osm|sat)/(\\d{1,2})/(\\d{1,8})/(\\d{1,8})$");
  static final int OPEN = 1, SAVE = 2;
  WebView web; volatile Link link; TextToSpeech tts; ValueCallback<Uri[]> chooser; String saving;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this); web.setBackgroundColor(0xff1e1e1e); setContentView(web);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return HOST.equals(r.getUrl().getHost()) ? serve(r.getUrl().getPath()) : null; }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (HOST.equals(r.getUrl().getHost())) return false;
        if ("https".equals(r.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException ignored) { }
        return true;
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (chooser != null) chooser.onReceiveValue(null); chooser = cb;
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN); } catch (ActivityNotFoundException e) { chooser = null; return false; }
        return true;
      }
    });
    web.addJavascriptInterface(new Bridge(), "KWAndroid");
    web.loadUrl("https://" + HOST + "/index.html");
  }
  @Override protected void onActivityResult(int code, int result, Intent d) {
    Uri u = result == RESULT_OK && d != null ? d.getData() : null;
    if (code == OPEN && chooser != null) { chooser.onReceiveValue(u == null ? null : new Uri[]{u}); chooser = null; }
    if (code == SAVE) {
      String r = null;
      if (u != null) try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(saving.getBytes(StandardCharsets.UTF_8)); r = "the file"; } catch (Exception ignored) { }
      saving = null; js("kwAndroidSaved(" + (r == null ? "null" : JSONObject.quote(r)) + ")");
    }
  }
  @Override public void onBackPressed() { web.evaluateJavascript("window.kwBack?kwBack():false", v -> { if (!"true".equals(v)) moveTaskToBack(true); }); }
  @Override protected void onDestroy() { Link l = link; if (l != null) l.close(); if (tts != null) tts.shutdown(); web.destroy(); super.onDestroy(); }
  void js(String code) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript(code, null); }); }

  // ---------- app files and map tiles ----------
  WebResourceResponse serve(String path) {
    if (path == null || path.equals("/")) path = "/index.html";
    Matcher m = TILE.matcher(path);
    if (m.matches()) { byte[] t = tile(m.group(1), m.group(2), m.group(3), m.group(4)); if (t != null) return new WebResourceResponse(t[0] == (byte) 0xff ? "image/jpeg" : "image/png", null, new ByteArrayInputStream(t)); }
    else if (!path.contains("..")) try {
      String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".svg") ? "image/svg+xml" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : "application/json";
      return new WebResourceResponse(mime, mime.startsWith("text") ? "utf-8" : null, getAssets().open("web" + path));
    } catch (IOException ignored) { }
    return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
  }
  byte[] tile(String k, String z, String x, String y) {
    File f = new File(getFilesDir(), "tiles/" + k + "/" + z + "/" + x + "/" + y);
    if (!f.exists() || System.currentTimeMillis() - f.lastModified() > 30L * 86400000) try {
      HttpURLConnection c = (HttpURLConnection) new URL(k.equals("osm") ? "https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png" : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/" + z + "/" + y + "/" + x).openConnection();
      c.setRequestProperty("User-Agent", UA); c.setConnectTimeout(8000); c.setReadTimeout(15000);
      if (c.getResponseCode() == 200 && String.valueOf(c.getContentType()).startsWith("image/")) {
        byte[] d; try (InputStream i = c.getInputStream()) { d = all(i); }
        f.getParentFile().mkdirs(); File t = File.createTempFile("tile", null, f.getParentFile()); try (FileOutputStream o = new FileOutputStream(t)) { o.write(d); } if (!t.renameTo(f)) t.delete(); return d;
      }
    } catch (IOException | RuntimeException ignored) { /* no map image is never a reason to stop flying */ }
    try (InputStream i = new FileInputStream(f)) { byte[] d = all(i); return d.length > 0 ? d : null; } catch (IOException e) { return null; }
  }
  static byte[] all(InputStream i) throws IOException { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n; while ((n = i.read(b)) > 0) o.write(b, 0, n); return o.toByteArray(); }

  // ---------- called from app/native.js ----------
  class Bridge {
    @JavascriptInterface public String ports() { return Link.ports(MainActivity.this).toString(); }
    @JavascriptInterface public void open(int id, String cfg) {
      Link old = link; if (old != null) old.close();
      try { JSONObject c = new JSONObject(cfg); link = new Link(MainActivity.this, id, c.getString("mode"), c.optString("a"), c.optInt("b"), new Link.Events() {
        public void event(String type, String data) { js("kwAndroidEvent(" + id + ",'" + type + "'," + (data == null ? "null" : JSONObject.quote(data)) + ")"); }
        public void data(byte[] b, int n) { js("kwAndroidEvent(" + id + ",'data','" + Base64.encodeToString(b, 0, n, Base64.NO_WRAP) + "')"); } }); link.start(); }
      catch (Exception e) { js("kwAndroidEvent(" + id + ",'close'," + JSONObject.quote(String.valueOf(e.getMessage())) + ")"); }
    }
    @JavascriptInterface public void write(int id, String b64) { Link l = link; if (l != null && l.id == id) l.write(Base64.decode(b64, Base64.NO_WRAP)); }
    @JavascriptInterface public void close(int id) { Link l = link; if (l != null && l.id == id) l.close(); }
    @JavascriptInterface public void save(String name, String text) { runOnUiThread(() -> { saving = text; try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name), SAVE); } catch (ActivityNotFoundException e) { js("kwAndroidSaved(null)"); } }); }
    @JavascriptInterface public void speak(String t) { runOnUiThread(() -> { if (tts == null) tts = new TextToSpeech(MainActivity.this, s -> { if (s == TextToSpeech.SUCCESS) { tts.setLanguage(Locale.US); tts.speak(t, TextToSpeech.QUEUE_ADD, null, "kw"); } }); else tts.speak(t, TextToSpeech.QUEUE_ADD, null, "kw"); }); }
  }
}
