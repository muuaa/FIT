package io.github.muuaa.bettertogether;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;

import com.google.firebase.messaging.FirebaseMessaging;

import java.io.File;

/**
 * The whole app in its own window (no hand-over to Chrome, so opening is one smooth step):
 * Android's animated launch logo stays until the app has drawn, then the app appears.
 */
public class LauncherActivity extends Activity {
    private static final String HOST = "muuaa.github.io";
    private static final String HOME = "https://" + HOST + "/FIT/";
    private static final int PICK_FILE = 41;
    private static final int ASK_NOTIFICATIONS = 42;
    private static final long SPLASH_MIN_MS = 1550; // the launch animation finishes
    private static final long SPLASH_MAX_MS = 7000; // never keep the logo longer than this

    private final Handler main = new Handler(Looper.getMainLooper());
    private final long startedAt = SystemClock.uptimeMillis();
    private WebView web;
    /** The open app (null when it isn't), so widget taps can be handed to it. */
    static LauncherActivity live;
    private boolean showApp;
    private ValueCallback<Uri[]> fileCallback;
    private Uri cameraUri;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Push.ensureChannel(this);
        if (Push.token(this) == null) {
            try {
                FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> Push.saveToken(this, t));
            } catch (RuntimeException ignored) {
                // no Firebase on this phone
            }
        }

        QuickRunner.stop(); // the hidden one (widget taps) stops: this one does everything now
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#07080D"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " BetterTogetherApp/" + BuildConfig.VERSION_CODE);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Bridge(), "BTNative");
        web.setWebViewClient(new Client());
        if (Build.VERSION.SDK_INT >= 24) {
            android.webkit.ServiceWorkerController.getInstance().setServiceWorkerClient(new android.webkit.ServiceWorkerClient() {
                @Override
                public android.webkit.WebResourceResponse shouldInterceptRequest(WebResourceRequest req) {
                    return sharedResponse(req.getUrl());
                }
            });
        }
        web.setWebChromeClient(new Chrome());
        // The web view ignores its own padding, so it sits inside a frame that keeps it clear of the bars.
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(Color.parseColor("#07080D"));
        frame.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(frame);
        fitBelowSystemBars(frame);

        // The launch animation is drawn by the app itself (phones like Honor's replace the system
        // launch screen's ending with their own), on top of the app while it gets ready underneath.
        if (savedInstanceState == null) showIntro();
        else showApp = true;
        main.postDelayed(this::revealApp, SPLASH_MAX_MS);

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(startUrl(getIntent()));
    }

    private long stoppedAt;

    @Override
    protected void onStart() {
        super.onStart();
        QuickRunner.stop();
        live = this;
        // Widget taps were done unseen while we were away: this page still has the older numbers in
        // memory, so load it again (it reads what was saved) before anything is tapped here.
        if (stoppedAt > 0 && QuickWidget.prefs(this).getLong("bg_ran", 0) > stoppedAt) web.reload();
    }

    @Override
    protected void onStop() {
        // Only an app on screen takes widget taps itself; in the background they're done unseen.
        if (live == this) live = null;
        stoppedAt = System.currentTimeMillis();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (live == this) live = null;
        super.onDestroy();
    }

    /** New widget taps are waiting: the page takes and does them (even while the app is in the background). */
    void quickPoke() {
        main.post(() -> web.evaluateJavascript("window.dispatchEvent(new Event('btquick'))", null));
    }

    /** Show the app: after the logo has finished drawing and the app says it's ready. */
    private void revealApp() {
        if (showApp) return;
        long wait = SPLASH_MIN_MS - (SystemClock.uptimeMillis() - introStartedAt);
        if (wait > 0) {
            main.postDelayed(this::revealApp, wait);
            return;
        }
        showApp = true;
        fadeOutSplash();
    }

    /** Lift the logo only once the web view has really put the app's current frame on screen. */
    private void revealWhenDrawn() {
        if (showApp || web == null) return;
        if (Build.VERSION.SDK_INT < 23) { revealApp(); return; }
        main.postDelayed(this::revealApp, 1200); // in case the web view never reports back
        web.postVisualStateCallback(1, new WebView.VisualStateCallback() {
            @Override
            public void onComplete(long requestId) {
                // That frame is drawn on the next pass: give it one more frame, then fade.
                web.postOnAnimation(() -> web.postOnAnimation(LauncherActivity.this::revealApp));
            }
        });
    }

    private android.widget.FrameLayout intro;
    private android.widget.ImageView introLogo;
    private long introStartedAt = SystemClock.uptimeMillis();

    private void showIntro() {
        android.view.ViewGroup decor = (android.view.ViewGroup) getWindow().getDecorView();
        intro = new android.widget.FrameLayout(this);
        intro.setBackgroundColor(Color.parseColor("#07080D"));
        intro.setClickable(true); // nothing underneath can be tapped while it plays
        float dp = getResources().getDisplayMetrics().density;
        // A soft glow behind the logo that breathes while the app finishes loading.
        introHalo = new View(this);
        android.graphics.drawable.GradientDrawable halo = new android.graphics.drawable.GradientDrawable();
        halo.setGradientType(android.graphics.drawable.GradientDrawable.RADIAL_GRADIENT);
        halo.setGradientRadius(HALO_R * dp);
        halo.setColors(new int[] {Color.argb(110, 168, 155, 255), Color.argb(0, 168, 155, 255)});
        introHalo.setBackground(halo);
        introHalo.setAlpha(0f);
        int haloSize = Math.round(HALO_R * 2 * dp);
        intro.addView(introHalo, new android.widget.FrameLayout.LayoutParams(haloSize, haloSize, android.view.Gravity.CENTER));
        introHalo.setTranslationY(9 * dp);
        introLogo = new android.widget.ImageView(this);
        int size = Math.round(288 * dp);
        intro.addView(introLogo, new android.widget.FrameLayout.LayoutParams(size, size, android.view.Gravity.CENTER));
        decor.addView(intro, new android.view.ViewGroup.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        final android.graphics.drawable.Drawable d = getDrawable(R.drawable.splash_anim);
        introLogo.setImageDrawable(d);
        // Start on the first frame the screen actually shows, so none of it is missed.
        introLogo.post(() -> {
            introStartedAt = SystemClock.uptimeMillis();
            if (d instanceof android.graphics.drawable.Animatable) ((android.graphics.drawable.Animatable) d).start();
            main.postDelayed(this::breathe, SPLASH_MIN_MS);
        });
    }

    private static final float HALO_R = 120; // dp
    private View introHalo;
    private android.animation.AnimatorSet breathing;

    /** Still loading after the animation: the logo gently breathes and glows, so it never looks stuck. */
    private void breathe() {
        if (intro == null || introLogo == null) return;
        android.animation.ObjectAnimator sx = android.animation.ObjectAnimator.ofFloat(introLogo, "scaleX", 1f, 1.06f);
        android.animation.ObjectAnimator sy = android.animation.ObjectAnimator.ofFloat(introLogo, "scaleY", 1f, 1.06f);
        android.animation.ObjectAnimator glow = android.animation.ObjectAnimator.ofFloat(introHalo, "alpha", 0f, 1f);
        for (android.animation.ObjectAnimator a : new android.animation.ObjectAnimator[] {sx, sy, glow}) {
            a.setRepeatMode(android.animation.ValueAnimator.REVERSE);
            a.setRepeatCount(android.animation.ValueAnimator.INFINITE);
            a.setDuration(800);
        }
        breathing = new android.animation.AnimatorSet();
        breathing.playTogether(sx, sy, glow);
        breathing.setInterpolator(new android.view.animation.AccelerateDecelerateInterpolator());
        breathing.start();
    }

    private void fadeOutSplash() {
        if (intro == null) return;
        final View v = intro;
        final android.view.ViewGroup decor = (android.view.ViewGroup) getWindow().getDecorView();
        intro = null;
        View icon = introLogo;
        if (Build.VERSION.SDK_INT < 26 || icon == null || icon.getWidth() == 0) {
            v.animate().alpha(0f).setDuration(260).withEndAction(() -> decor.removeView(v)).start();
            return;
        }
        // The star grows to fill the screen and becomes a window onto the app. It picks up exactly
        // where the logo is, mid-breath included.
        if (breathing != null) breathing.cancel();
        int[] at = new int[2];
        int[] decorAt = new int[2];
        v.getLocationInWindow(at);
        decor.getLocationInWindow(decorAt);
        float scale = icon.getScaleX();
        float u = icon.getWidth() / 288f * scale;
        float centreX = at[0] - decorAt[0] + icon.getLeft() + icon.getWidth() / 2f;
        float centreY = at[1] - decorAt[1] + icon.getTop() + icon.getHeight() / 2f;
        float dp = getResources().getDisplayMetrics().density;
        final StarReveal reveal = new StarReveal(this, centreX - 144 * u, centreY - 144 * u, u,
                introHalo == null ? 0f : introHalo.getAlpha(), HALO_R * dp);
        decor.addView(reveal, new android.view.ViewGroup.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        decor.removeView(v);
        android.animation.ValueAnimator anim = android.animation.ValueAnimator.ofFloat(0f, 1f);
        anim.setDuration(1000);
        anim.setInterpolator(new android.view.animation.PathInterpolator(0.55f, 0f, 0.35f, 1f));
        anim.addUpdateListener(x -> reveal.setProgress((float) x.getAnimatedValue()));
        anim.addListener(new android.animation.AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(android.animation.Animator animation) {
                decor.removeView(reveal);
            }
        });
        anim.start();
    }

    /** The launch logo's last moment, drawn by the app: the star opens up into the app behind it. */
    private static final class StarReveal extends View {
        private final float ox, oy, u, haloAlpha, haloR;
        private final android.graphics.Paint haloPaint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private float p;
        private final android.graphics.Path star = new android.graphics.Path();
        private final android.graphics.Path unit = new android.graphics.Path();
        private final android.graphics.Paint bg = new android.graphics.Paint();
        private final android.graphics.Paint glowPaint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Paint track = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Paint ring = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Paint fill = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Paint edge = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Matrix m = new android.graphics.Matrix();

        StarReveal(android.content.Context c, float ox, float oy, float u, float haloAlpha, float haloR) {
            super(c);
            this.haloAlpha = haloAlpha;
            this.haloR = haloR;
            this.ox = ox;
            this.oy = oy;
            this.u = u;
            // The spark, centred on 0,0 in the logo's own units.
            unit.moveTo(0, -20);
            unit.rCubicTo(2, 12.5f, 7.5f, 18, 20, 20);
            unit.rCubicTo(-12.5f, 2, -18, 7.5f, -20, 20);
            unit.rCubicTo(-2, -12.5f, -7.5f, -18, -20, -20);
            unit.rCubicTo(12.5f, -2, 18, -7.5f, 20, -20);
            unit.close();
            bg.setColor(Color.parseColor("#07080D"));
            fill.setColor(Color.WHITE);
            track.setStyle(android.graphics.Paint.Style.STROKE);
            track.setColor(Color.argb(20, 255, 255, 255));
            ring.setStyle(android.graphics.Paint.Style.STROKE);
            edge.setStyle(android.graphics.Paint.Style.STROKE);
            edge.setStrokeJoin(android.graphics.Paint.Join.ROUND);
        }

        void setProgress(float p) {
            this.p = p;
            invalidate();
        }

        @Override
        protected void onDraw(android.graphics.Canvas canvas) {
            float cx = ox + 144 * u, cy = oy + 153 * u;
            float w = getWidth(), h = getHeight();
            // Big enough that even the star's narrow waist clears the furthest corner.
            float far = (float) Math.max(Math.hypot(cx, cy), Math.max(Math.hypot(w - cx, cy), Math.max(Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy))));
            float end = far / (8.4f * u) * 1.08f;
            float k = 1 + (end - 1) * p;
            m.reset();
            m.postRotate(55 * p);
            m.postScale(k * u, k * u);
            m.postTranslate(cx, cy + 0.5f * u);
            unit.transform(m, star);

            canvas.save();
            canvas.clipOutPath(star);
            canvas.drawRect(0, 0, w, h, bg);
            // Glow and ring rush outward and dissolve.
            float logo = Math.max(0f, 1f - p * 2.4f);
            if (logo > 0) {
                float z = 1 + p * 1.6f;
                if (haloAlpha > 0.01f) {
                    float hr = haloR * z;
                    haloPaint.setShader(new android.graphics.RadialGradient(cx, cy, hr,
                            Color.argb(110, 168, 155, 255), Color.argb(0, 168, 155, 255), android.graphics.Shader.TileMode.CLAMP));
                    haloPaint.setAlpha((int) (255 * haloAlpha * logo));
                    canvas.drawCircle(cx, cy, hr, haloPaint);
                }
                glowPaint.setShader(new android.graphics.RadialGradient(cx, cy - 6.4f * u * z, 70.4f * u * z,
                        Color.argb(73, 168, 155, 255), Color.argb(0, 168, 155, 255), android.graphics.Shader.TileMode.CLAMP));
                glowPaint.setAlpha((int) (255 * logo));
                canvas.drawCircle(cx, cy - 6.4f * u * z, 70.4f * u * z, glowPaint);
                float rr = 37.5f * u * z;
                track.setStrokeWidth(11 * u * z);
                track.setAlpha((int) (20 * logo));
                canvas.drawCircle(cx, cy, rr, track);
                ring.setStrokeWidth(11 * u * z);
                ring.setShader(new android.graphics.LinearGradient(cx, cy - rr, cx, cy + rr,
                        new int[] {Color.parseColor("#D9CEFF"), Color.parseColor("#A89BFF"), Color.parseColor("#FF9EB5")},
                        new float[] {0f, 0.55f, 1f}, android.graphics.Shader.TileMode.CLAMP));
                ring.setAlpha((int) (255 * logo));
                canvas.drawCircle(cx, cy, rr, ring);
            }
            canvas.restore();

            // The star itself: white at first, then clear, with a glowing edge as it opens.
            float white = Math.max(0f, 1f - p * 6f);
            if (white > 0) {
                fill.setAlpha((int) (255 * white));
                canvas.drawPath(star, fill);
            }
            float glow = Math.max(0f, 1f - p * 1.25f);
            if (glow > 0) {
                edge.setStrokeWidth((3 + 5 * p) * u);
                edge.setShader(new android.graphics.LinearGradient(cx - 20 * k * u, cy - 20 * k * u, cx + 20 * k * u, cy + 20 * k * u,
                        Color.parseColor("#D9CEFF"), Color.parseColor("#FF9EB5"), android.graphics.Shader.TileMode.CLAMP));
                edge.setAlpha((int) (255 * glow));
                canvas.drawPath(star, edge);
            }
        }
    }

    // The page draws behind the phone's bars once it has asked to (Bridge.fullScreen): an older copy of the
    // website, still saved on the phone, doesn't know about them and stays clear of them as before.
    private boolean fullScreen;
    private volatile String covered = "0,0"; // what the bars cover, "top,bottom" in the page's pixels

    /** The app has the whole window; what the phone's bars and keyboard cover is handled here. */
    private void fitBelowSystemBars(View v) {
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#07080D"));
        if (Build.VERSION.SDK_INT < 30) return;
        android.view.Window w = getWindow();
        w.setDecorFitsSystemWindows(false);
        // Without this flag Android ignores the colours below and paints both bars solid black over the page.
        w.clearFlags(android.view.WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS | android.view.WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        w.addFlags(android.view.WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        w.setStatusBarContrastEnforced(false);
        w.setNavigationBarContrastEnforced(false); // no grey veil behind the three buttons
        v.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            int keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
            // The keyboard always pushes the page up; it covers the navigation bar, so nothing is left to avoid.
            view.setPadding(bars.left, fullScreen ? 0 : bars.top, bars.right, fullScreen ? keyboard : Math.max(keyboard, bars.bottom));
            float density = getResources().getDisplayMetrics().density;
            String now = bars.top / density + "," + (keyboard > 0 ? 0 : bars.bottom / density);
            if (!now.equals(covered)) {
                covered = now;
                web.evaluateJavascript("window.__btInsets && window.__btInsets(" + now + ")", null);
            }
            return WindowInsets.CONSUMED;
        });
    }

    /** Where to open: a notification's page, a link into the app, or Home. */
    private String startUrl(Intent intent) {
        String url = HOME;
        String shared = shareUrl(intent);
        if (shared != null) url = shared;
        Uri data = intent != null && shared == null ? intent.getData() : null;
        if (data != null) {
            if ("https".equals(data.getScheme()) && HOST.equals(data.getHost())) {
                url = data.toString();
            } else if ("bettertogether".equals(data.getScheme()) && "open".equals(data.getHost())) {
                // bettertogether://open/FIT/plan?google=connected (back from Google sign-in)
                String path = data.getEncodedPath() != null ? data.getEncodedPath() : "/FIT/";
                url = "https://" + HOST + path + (data.getEncodedQuery() != null ? "?" + data.getEncodedQuery() : "");
            }
        }
        Uri.Builder b = Uri.parse(url).buildUpon().appendQueryParameter("app", String.valueOf(BuildConfig.VERSION_CODE));
        String token = Push.token(this);
        if (token != null) b.appendQueryParameter("fcm", token);
        return b.build().toString();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && (intent.getData() != null || Intent.ACTION_SEND.equals(intent.getAction()))) web.loadUrl(startUrl(intent));
    }

    /** A file shared into the app from another app, served to the page at /FIT/__shared__/file. */
    private Uri sharedFile;
    private String sharedMime;

    /** Share → Better: open the Shared page with the link, or with the photo/video. */
    private String shareUrl(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        String type = intent.getType() != null ? intent.getType() : "";
        String base = "https://" + HOST + "/FIT/us/pics";
        if (type.startsWith("image/") || type.startsWith("video/")) {
            Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream == null) return null;
            sharedFile = stream;
            sharedMime = getContentResolver().getType(stream);
            if (sharedMime == null) sharedMime = type;
            String name = type.startsWith("video/") ? "video.mp4" : "photo.jpg";
            return base + "?shared=1&name=" + Uri.encode(name);
        }
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (text == null) return null;
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        String all = (subject != null && !text.toString().contains(subject) ? subject + " " : "") + text;
        return base + "?share=" + Uri.encode(all.length() > 1500 ? all.substring(0, 1500) : all);
    }

    /** Hand the shared file to the page (same address as the app, so the page can read it). */
    private android.webkit.WebResourceResponse sharedResponse(Uri u) {
        if (u == null || !HOST.equals(u.getHost()) || !"/FIT/__shared__/file".equals(u.getPath()) || sharedFile == null) return null;
        try {
            java.io.InputStream in = getContentResolver().openInputStream(sharedFile);
            if (in == null) return null;
            return new android.webkit.WebResourceResponse(sharedMime != null ? sharedMime : "application/octet-stream", null, in);
        } catch (Exception e) {
            return null;
        }
    }

    /** A shared post: open it in its own app (Instagram, TikTok, YouTube…) when there is one, else a browser tab. */
    private void openInApp(Uri uri) {
        try {
            Intent view = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
            if (Build.VERSION.SDK_INT >= 30) {
                view.addFlags(Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER);
                startActivity(view);
                return;
            }
        } catch (ActivityNotFoundException ignored) {
            // no app for it: a browser tab instead
        }
        openOutside(uri);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // Back from the phone's settings or another app: let the page re-check things.
        web.evaluateJavascript("window.dispatchEvent(new Event('btresume'))", null);
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    /** Links outside the app open in a browser tab (Google sign-in, Google Calendar, …). */
    private void openOutside(Uri uri) {
        try {
            if ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) {
                CustomTabsIntent tab = new CustomTabsIntent.Builder()
                        .setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder().setToolbarColor(Color.parseColor("#07080D")).build())
                        .setShowTitle(true)
                        .build();
                tab.launchUrl(this, uri);
            } else {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            }
        } catch (ActivityNotFoundException ignored) {
            // nothing can open it
        }
    }

    private class Client extends WebViewClient {
        // Shown once the page has loaded, even if it never says it's ready (older website version).
        @Override
        public void onPageFinished(WebView view, String url) {
            main.postDelayed(LauncherActivity.this::revealWhenDrawn, 3000);
        }

        @Override
        public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            android.webkit.WebResourceResponse r = sharedResponse(req.getUrl());
            return r != null ? r : super.shouldInterceptRequest(view, req);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/FIT")) return false;
            openOutside(u);
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            Intent pick = params.createIntent();
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            Intent chooser = Intent.createChooser(pick, null);
            // Offer the camera too when a photo is wanted.
            boolean images = false;
            for (String a : params.getAcceptTypes()) if (a != null && a.startsWith("image")) images = true;
            cameraUri = null;
            if (images) {
                try {
                    File dir = new File(getCacheDir(), "camera");
                    if (!dir.exists()) dir.mkdirs();
                    File f = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
                    cameraUri = FileProvider.getUriForFile(LauncherActivity.this, getPackageName() + ".fileprovider", f);
                    Intent cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                            .putExtra(MediaStore.EXTRA_OUTPUT, cameraUri)
                            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] {cam});
                } catch (RuntimeException e) {
                    cameraUri = null;
                }
            }
            try {
                startActivityForResult(chooser, PICK_FILE);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_FILE || fileCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                result = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < result.length; i++) result[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data != null && data.getData() != null) {
                result = new Uri[] {data.getData()};
            } else if (cameraUri != null) {
                result = new Uri[] {cameraUri};
            }
        }
        fileCallback.onReceiveValue(result);
        fileCallback = null;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == ASK_NOTIFICATIONS) tellNotificationState();
        if (requestCode == Health.REQUEST) web.evaluateJavascript("window.__btHealthPerm && window.__btHealthPerm('" + Health.status(this) + "')", null);
    }

    private void tellNotificationState() {
        web.evaluateJavascript("window.__btNotif && window.__btNotif('" + notificationState() + "')", null);
    }

    /** 'granted', 'denied' (switched off), or 'default' (not asked yet). */
    private String notificationState() {
        if (NotificationManagerCompat.from(this).areNotificationsEnabled()) return "granted";
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && !getSharedPreferences(Push.PREFS, MODE_PRIVATE).getBoolean("asked_notifications", false)) return "default";
        return "denied";
    }

    /** What the app's page can ask the phone (window.BTNative). */
    private class Bridge {
        @JavascriptInterface
        public void ready() {
            main.post(LauncherActivity.this::revealWhenDrawn);
        }

        /** The page fills the whole screen from now on. Says what the phone's bars cover: "top,bottom". */
        @JavascriptInterface
        public String fullScreen() {
            if (Build.VERSION.SDK_INT < 30) return "0,0";
            main.post(() -> {
                fullScreen = true;
                ((View) web.getParent()).requestApplyInsets();
            });
            return covered;
        }

        @JavascriptInterface
        public String fcmToken() {
            String t = Push.token(LauncherActivity.this);
            return t == null ? "" : t;
        }

        @JavascriptInterface
        public int appVersion() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public String notificationStatus() {
            return notificationState();
        }

        @JavascriptInterface
        public void clearNotifications(String tags) {
            Push.clear(LauncherActivity.this, tags);
        }

        @JavascriptInterface
        public void requestNotifications() {
            main.post(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    getSharedPreferences(Push.PREFS, MODE_PRIVATE).edit().putBoolean("asked_notifications", true).apply();
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFICATIONS);
                } else {
                    tellNotificationState();
                }
            });
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            main.post(() -> {
                Intent i = Build.VERSION.SDK_INT >= 26
                        ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                        : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
                try {
                    startActivity(i);
                } catch (ActivityNotFoundException ignored) {
                    // nothing to open
                }
            });
        }

        /** What the home-screen widget shows (JSON from the app). */
        @JavascriptInterface
        public void widgetUpdate(String json) {
            QuickWidget.save(LauncherActivity.this, json);
        }

        /** Widget taps waiting to be done (JSON list), cleared once taken. */
        @JavascriptInterface
        public String quickTake() {
            return QuickWidget.take(LauncherActivity.this);
        }

        @JavascriptInterface
        public int quickCount() {
            return QuickWidget.count(LauncherActivity.this);
        }

        @JavascriptInterface
        public void quickDone() {
            // only the hidden runner closes itself
        }

        @JavascriptInterface
        public void openExternal(String url) {
            main.post(() -> openOutside(Uri.parse(url)));
        }

        /** Health Connect: 'unsupported', 'none', 'partial' or 'granted'. */
        @JavascriptInterface
        public String healthStatus() {
            return Health.status(LauncherActivity.this);
        }

        /** Ask for Health Connect access; the answer comes back through window.__btHealthPerm(status). */
        @JavascriptInterface
        public void healthConnect() {
            main.post(() -> Health.requestPermissions(LauncherActivity.this));
        }

        /** Read the last `days` days; the data comes back through window.__btHealthData(json). */
        @JavascriptInterface
        public void healthRead(int days) {
            Health.read(LauncherActivity.this, Math.max(1, Math.min(days, 60)), (json) -> main.post(() ->
                    web.evaluateJavascript("window.__btHealthData && window.__btHealthData(" + org.json.JSONObject.quote(json) + ")", null)));
        }

        /** Health Connect's own screen, to change which data the app may read. */
        @JavascriptInterface
        public void healthSettings() {
            main.post(() -> {
                try {
                    startActivity(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"));
                } catch (ActivityNotFoundException e) {
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                    } catch (ActivityNotFoundException ignored) {
                        // nothing to open
                    }
                }
            });
        }

        @JavascriptInterface
        public void openLink(String url) {
            main.post(() -> openInApp(Uri.parse(url)));
        }
    }
}
