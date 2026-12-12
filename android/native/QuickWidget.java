package io.github.muuaa.bettertogether;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * The home-screen widgets. One class draws them all from the summary the app hands over
 * (window.BTNative.widgetUpdate(json)); each kind is a subclass so it shows up on its own in the picker.
 *
 * Taps that do something (water, prayer, next habit, mood, tasbih) don't open the app: the tap is
 * queued, shown on the widget at once, and QuickRunner hands it to the app (the open one, or the site
 * running unseen), which saves and syncs it like a tap inside. Azkar and Partner open the app.
 */
public class QuickWidget extends AppWidgetProvider {
    static final String PREFS = "bt_widget";
    static final String ACTION_TAP = "io.github.muuaa.bettertogether.WIDGET_TAP";

    static final Class<?>[] KINDS = {
            QuickWidget.class, WaterWidget.class, PrayerWidget.class, AzkarWidget.class, PartnerWidget.class,
            HabitWidget.class, MoodWidget.class, TasbihWidget.class,
    };

    private static final String[] MOODS = {"😞", "😕", "😐", "🙂", "😄"};
    private static final int[] MOOD_IDS = {R.id.bt_m_1, R.id.bt_m_2, R.id.bt_m_3, R.id.bt_m_4, R.id.bt_m_5};

    // ------------------------------------------------------------------ what the widgets show

    /** Save what the widgets show (from the app) and redraw every one. */
    static void save(Context ctx, String json) {
        prefs(ctx).edit()
                .putString("json", json)
                .putString("day", today())
                .putLong("saved", System.currentTimeMillis())
                .apply();
        refresh(ctx);
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String today() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new java.util.Date());
    }

    static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (Class<?> k : KINDS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, k));
            for (int id : ids) m.updateAppWidget(id, draw(ctx, k));
        }
    }

    private static JSONObject summary(Context ctx) {
        JSONObject s = new JSONObject();
        try {
            SharedPreferences p = prefs(ctx);
            // Yesterday's numbers would be wrong: blanks until the app (seen or unseen) says what today is.
            if (today().equals(p.getString("day", ""))) s = new JSONObject(p.getString("json", "{}"));
        } catch (Exception ignored) {
            // nothing saved yet
        }
        return s;
    }

    // ------------------------------------------------------------------ taps

    /** Queue a tap for the app (kept until the app takes it, so nothing is lost if it can't run now). */
    static synchronized void enqueue(Context ctx, String what, String arg) {
        try {
            JSONArray q = new JSONArray(prefs(ctx).getString("queue", "[]"));
            q.put(new JSONObject().put("what", what).put("arg", arg == null ? "" : arg).put("day", today()));
            prefs(ctx).edit().putString("queue", q.toString()).commit();
        } catch (Exception ignored) {
            // not saved: the widget simply shows the old number again on the next refresh
        }
    }

    /** The app takes every queued tap (and they're cleared, so none is done twice). */
    static synchronized String take(Context ctx) {
        String q = prefs(ctx).getString("queue", "[]");
        prefs(ctx).edit().remove("queue").commit();
        return q;
    }

    static synchronized int count(Context ctx) {
        try {
            return new JSONArray(prefs(ctx).getString("queue", "[]")).length();
        } catch (Exception e) {
            return 0;
        }
    }

    /** Show a tap on the widgets straight away (the app's own numbers replace these in a moment). */
    private static void showTap(Context ctx, String what, String arg) {
        JSONObject s = summary(ctx);
        try {
            switch (what) {
                case "water": {
                    int ml = s.optInt("ml", 0) + (arg.isEmpty() ? s.optInt("waterStep", 250) : Integer.parseInt(arg));
                    s.put("ml", ml);
                    s.put("water", litres(ml, s.optInt("target", 3000)));
                    break;
                }
                case "prayer":
                    if (!s.optBoolean("excused", false) && !s.optBoolean("prayerDone", false)) {
                        s.put("prayerDone", true);
                        s.put("prayersDone", s.optInt("prayersDone", 0) + 1);
                    }
                    break;
                case "habit": {
                    JSONObject h = s.optJSONObject("nextHabit");
                    if (h != null && !h.optBoolean("ticked", false)) {
                        h.put("ticked", true);
                        int done = s.optInt("habitsDone", 0) + 1;
                        s.put("habitsDone", done);
                        s.put("habits", done + "/" + s.optInt("habitsDue", 0));
                    }
                    break;
                }
                case "mood":
                    s.put("mood", Integer.parseInt(arg));
                    break;
                case "tasbih":
                    s.put("tasbih", s.optInt("tasbih", 0) + 1);
                    break;
                default:
                    return;
            }
            prefs(ctx).edit().putString("json", s.toString()).putString("day", today()).apply();
            refresh(ctx);
        } catch (Exception ignored) {
            // shown when the app answers
        }
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ACTION_TAP.equals(intent.getAction())) {
            String what = intent.getStringExtra("what");
            String arg = intent.getStringExtra("arg");
            if (what == null) return;
            if (arg == null) arg = "";
            enqueue(ctx, what, arg);
            showTap(ctx, what, arg);
            QuickRunner.run(ctx, goAsync());
            return;
        }
        super.onReceive(ctx, intent);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, draw(ctx, getClass()));
        // Hourly (and when a widget is placed): get fresh numbers from the app, unseen, if they're old.
        long age = System.currentTimeMillis() - prefs(ctx).getLong("saved", 0);
        if (age > 45 * 60_000L || !today().equals(prefs(ctx).getString("day", ""))) QuickRunner.refresh(ctx, goAsync());
    }

    // ------------------------------------------------------------------ drawing

    private static String litres(int ml, int target) {
        return String.format(Locale.US, "%.1f / %.1f L", ml / 1000.0, target / 1000.0);
    }

    private static RemoteViews draw(Context ctx, Class<?> kind) {
        JSONObject s = summary(ctx);
        boolean empty = s.length() == 0;
        if (kind == WaterWidget.class)
            return one(ctx, "💧", s.optString("water", "—"), "+" + s.optInt("waterStep", 250) + " ml", tap(ctx, "water", "", 11));
        if (kind == PrayerWidget.class) {
            if (s.optBoolean("excused", false)) return one(ctx, "🌸", "Excused", "rest today", open(ctx, "prayer", 12));
            String next = s.optString("next", "");
            String cur = s.optString("prayer", "");
            String sub = cur.isEmpty() ? "Prayers"
                    : cur + (s.optBoolean("prayerDone", false) ? " ✓ · " + s.optInt("prayersDone", 0) + "/5" : " · tap when prayed");
            return one(ctx, "🕌", next.isEmpty() ? (cur.isEmpty() ? "—" : cur) : next, sub, tap(ctx, "prayer", s.optString("prayerKey", ""), 12));
        }
        if (kind == AzkarWidget.class) {
            boolean morning = !"evening".equals(s.optString("azkar", "morning"));
            return one(ctx, morning ? "🌅" : "🌇", morning ? "Morning" : "Evening",
                    s.optBoolean("azkarDone", false) ? "azkar ✓" : "azkar", open(ctx, "azkar", 13));
        }
        if (kind == PartnerWidget.class) return partner(ctx, s);
        if (kind == HabitWidget.class) {
            JSONObject h = s.optJSONObject("nextHabit");
            String count = s.optInt("habitsDone", 0) + "/" + s.optInt("habitsDue", 0);
            if (empty) return one(ctx, "✅", "Habits", "—", open(ctx, "habits", 15));
            if (h == null) {
                boolean none = s.optInt("habitsDue", 0) == 0;
                return one(ctx, "✅", none ? "No habits today" : "All done", none ? "" : count + " today", open(ctx, "habits", 15));
            }
            if (h.optBoolean("ticked", false)) return one(ctx, "✅", h.optString("name"), "done ✓ · " + count, open(ctx, "habits", 15));
            return one(ctx, h.optString("emoji", "✅"), h.optString("name"), count + " · tap when done", tap(ctx, "habit", h.optString("id"), 15));
        }
        if (kind == TasbihWidget.class)
            return one(ctx, "📿", empty ? "—" : String.valueOf(s.optInt("tasbih", 0)), "tap +1", tap(ctx, "tasbih", "1", 16));
        if (kind == MoodWidget.class) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_mood);
            int mood = s.optInt("mood", 0);
            v.setTextViewText(R.id.bt_m_title, mood > 0 ? "Today’s mood " + MOODS[mood - 1] + " · tap to change" : "How are you feeling?");
            for (int i = 0; i < 5; i++) {
                v.setInt(MOOD_IDS[i], "setBackgroundResource", mood == i + 1 ? R.drawable.bt_widget_tile : 0);
                v.setOnClickPendingIntent(MOOD_IDS[i], tap(ctx, "mood", String.valueOf(i + 1), 21 + i));
            }
            return v;
        }
        return three(ctx, s);
    }

    /** One tile: an emoji, a value and a line under it. */
    private static RemoteViews one(Context ctx, String emoji, String value, String sub, PendingIntent onTap) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_one);
        v.setTextViewText(R.id.bt_one_emoji, emoji);
        v.setTextViewText(R.id.bt_one_value, value);
        v.setTextViewText(R.id.bt_one_sub, sub);
        v.setOnClickPendingIntent(R.id.bt_one_root, onTap);
        return v;
    }

    private static RemoteViews partner(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_partner);
        JSONObject p = s.optJSONObject("partner");
        v.setTextViewText(R.id.bt_p_initial, p != null ? p.optString("initial", "?") : "💞");
        String last = p != null ? p.optString("last", "") : "";
        v.setTextViewText(R.id.bt_p_last, last.isEmpty() ? "Nothing yet today" : last);
        v.setTextViewText(R.id.bt_p_sub, p == null ? "Open the app" : last.isEmpty() ? "" : p.optString("at", "") + " · " + p.optInt("count", 0) + " today");
        v.setOnClickPendingIntent(R.id.bt_p_root, open(ctx, "partner", 14));
        return v;
    }

    private static RemoteViews three(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget);
        v.setTextViewText(R.id.bt_w_water, s.optString("water", "—"));
        v.setTextViewText(R.id.bt_w_water_sub, "+" + s.optInt("waterStep", 250) + " ml");
        v.setOnClickPendingIntent(R.id.bt_w_water_tile, tap(ctx, "water", "", 1));

        String prayer = s.optString("prayer", "");
        if (s.optBoolean("excused", false)) {
            v.setTextViewText(R.id.bt_w_prayer_emoji, "🌸");
            v.setTextViewText(R.id.bt_w_prayer, "Excused");
            v.setTextViewText(R.id.bt_w_prayer_sub, "rest today");
            v.setOnClickPendingIntent(R.id.bt_w_prayer_tile, open(ctx, "prayer", 2));
        } else {
            v.setTextViewText(R.id.bt_w_prayer_emoji, "🕌");
            v.setTextViewText(R.id.bt_w_prayer, prayer.isEmpty() ? "—" : prayer);
            v.setTextViewText(R.id.bt_w_prayer_sub, prayer.isEmpty() ? "Prayers" : s.optBoolean("prayerDone", false) ? "prayed ✓" : "tap when prayed");
            v.setOnClickPendingIntent(R.id.bt_w_prayer_tile, tap(ctx, "prayer", s.optString("prayerKey", ""), 2));
        }

        JSONObject h = s.optJSONObject("nextHabit");
        v.setTextViewText(R.id.bt_w_habits, s.optString("habits", "—"));
        if (h != null && !h.optBoolean("ticked", false)) {
            v.setTextViewText(R.id.bt_w_habits_emoji, h.optString("emoji", "✅"));
            v.setTextViewText(R.id.bt_w_habits_sub, h.optString("name"));
            v.setOnClickPendingIntent(R.id.bt_w_habits_tile, tap(ctx, "habit", h.optString("id"), 3));
        } else {
            v.setTextViewText(R.id.bt_w_habits_emoji, "✅");
            v.setTextViewText(R.id.bt_w_habits_sub, s.length() == 0 ? "Habits" : h != null ? "done ✓" : "all done");
            v.setOnClickPendingIntent(R.id.bt_w_habits_tile, open(ctx, "habits", 3));
        }
        return v;
    }

    /** A tap that's done in the background (the app doesn't open). */
    private static PendingIntent tap(Context ctx, String what, String arg, int code) {
        Intent i = new Intent(ctx, QuickWidget.class).setAction(ACTION_TAP).putExtra("what", what).putExtra("arg", arg);
        return PendingIntent.getBroadcast(ctx, 100 + code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** A tap that opens the app on a page. */
    private static PendingIntent open(Context ctx, String what, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://muuaa.github.io/FIT/quick/" + what))
                .setClass(ctx, LauncherActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
