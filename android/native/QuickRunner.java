package io.github.muuaa.bettertogether;

import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.app.NotificationManagerCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * Hands widget taps to the app without showing it.
 * - The app is on screen: it's told there are new taps.
 * - It isn't: the site runs in a hidden web view (/FIT/?bg=1), with the same saved sign-in and data as
 *   the app. It takes the taps, saves and syncs them, gives the widgets fresh numbers and says it's
 *   done (quickDone), and the web view is closed. It's also how the widgets refresh every hour.
 */
final class QuickRunner {
    private static final String URL = "https://muuaa.github.io/FIT/?bg=1";
    private static final long MAX_MS = 40_000;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final List<BroadcastReceiver.PendingResult> waiting = new ArrayList<>();
    private static WebView web;
    private static long lastRefresh;
    private static final Runnable giveUp = QuickRunner::stop;

    private QuickRunner() {}

    /** New taps are queued: get them done now. */
    static void run(Context ctx, BroadcastReceiver.PendingResult result) {
        if (result != null) waiting.add(result);
        LauncherActivity live = LauncherActivity.live;
        if (live != null) {
            live.quickPoke();
            main.postDelayed(QuickRunner::release, 3000); // the open app does them; nothing to wait for here
            return;
        }
        if (web != null) {
            web.evaluateJavascript("window.dispatchEvent(new Event('btquick'))", null);
            main.removeCallbacks(giveUp);
            main.postDelayed(giveUp, MAX_MS);
            return;
        }
        start(ctx.getApplicationContext());
    }

    /** The widgets' numbers are old (hourly, or a widget was just placed): refresh them unseen. */
    static void refresh(Context ctx, BroadcastReceiver.PendingResult result) {
        // Every kind of widget asks on the hour: one refresh is enough for all of them.
        if (System.currentTimeMillis() - lastRefresh < 10 * 60_000L || LauncherActivity.live != null) {
            result.finish();
            return;
        }
        lastRefresh = System.currentTimeMillis();
        run(ctx, result);
    }

    /** The app is opening: it does everything itself, so the hidden one stops. */
    static void stop() {
        main.removeCallbacks(giveUp);
        if (web != null) {
            WebView w = web;
            web = null;
            w.stopLoading();
            w.destroy();
        }
        release();
    }

    private static void release() {
        for (BroadcastReceiver.PendingResult r : waiting) {
            try {
                r.finish();
            } catch (RuntimeException ignored) {
                // already finished
            }
        }
        waiting.clear();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private static void start(Context ctx) {
        try {
            web = new WebView(ctx);
        } catch (RuntimeException e) {
            release(); // no web view on this phone right now: the taps wait for the app to open
            return;
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUserAgentString(s.getUserAgentString() + " BetterTogetherApp/" + BuildConfig.VERSION_CODE);
        web.addJavascriptInterface(new Bridge(ctx), "BTNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                // Stay on the site; never open anything else unseen.
                return !("muuaa.github.io".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/FIT"));
            }
        });
        QuickWidget.prefs(ctx).edit().putLong("bg_ran", System.currentTimeMillis()).apply();
        main.postDelayed(giveUp, MAX_MS);
        web.loadUrl(URL);
    }

    /** window.BTNative for the hidden site: what it needs, and nothing that would show anything. */
    private static final class Bridge {
        private final Context ctx;

        Bridge(Context ctx) {
            this.ctx = ctx;
        }

        @JavascriptInterface public void ready() {}
        @JavascriptInterface public String fcmToken() {
            String t = Push.token(ctx);
            return t == null ? "" : t;
        }
        @JavascriptInterface public int appVersion() { return BuildConfig.VERSION_CODE; }
        @JavascriptInterface public String notificationStatus() {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled() ? "granted" : "denied";
        }
        @JavascriptInterface public void requestNotifications() {}
        @JavascriptInterface public void clearNotifications(String tags) { Push.clear(ctx, tags); }
        @JavascriptInterface public void openNotificationSettings() {}
        @JavascriptInterface public void openExternal(String url) {}
        @JavascriptInterface public void openLink(String url) {}
        @JavascriptInterface public String healthStatus() { return Health.status(ctx); }
        @JavascriptInterface public void healthConnect() {}
        @JavascriptInterface public void healthSettings() {}
        @JavascriptInterface public void healthRead(int days) {}
        @JavascriptInterface public void widgetUpdate(String json) { QuickWidget.save(ctx, json); }
        @JavascriptInterface public String quickTake() { return QuickWidget.take(ctx); }
        @JavascriptInterface public int quickCount() { return QuickWidget.count(ctx); }
        @JavascriptInterface public void quickDone() { main.post(QuickRunner::stop); }
    }
}
