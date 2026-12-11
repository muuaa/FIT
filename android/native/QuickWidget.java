package io.github.muuaa.bettertogether;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * Home-screen widget: water, the current prayer and habits. Tapping a tile opens the app at
 * /FIT/quick/<what>, where the app itself does it (so it's saved, synced and time-stamped like any
 * tap). The app hands over what to show through window.BTNative.widgetUpdate(json).
 */
public class QuickWidget extends AppWidgetProvider {
    static final String PREFS = "bt_widget";

    /** Save what the tiles show (from the app) and redraw every widget. */
    static void save(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("json", json)
                .putString("day", today())
                .apply();
        refresh(ctx);
    }

    private static String today() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
    }

    /** Every kind of widget there is; each one draws its own layout from the same saved summary. */
    static final Class<?>[] KINDS = {QuickWidget.class, WaterWidget.class, PrayerWidget.class, AzkarWidget.class, PartnerWidget.class};

    static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        for (Class<?> k : KINDS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(ctx, k));
            for (int id : ids) m.updateAppWidget(id, draw(ctx, k));
        }
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, draw(ctx, getClass()));
    }

    private static RemoteViews draw(Context ctx, Class<?> kind) {
        JSONObject s = summary(ctx);
        if (kind == WaterWidget.class)
            return one(ctx, "💧", s.optString("water", "—"), "+" + s.optInt("waterStep", 250) + " ml", "water", 11);
        if (kind == PrayerWidget.class) {
            if (s.optBoolean("excused", false)) return one(ctx, "🤲", "Excused", "rest 🌸", "prayer", 12);
            String next = s.optString("next", "");
            String sub = s.optString("prayer", "").isEmpty() ? "Prayers"
                    : s.optString("prayer") + (s.optBoolean("prayerDone", false) ? " ✓" : " · tap when prayed");
            return one(ctx, "🤲", next.isEmpty() ? s.optString("prayer", "—") : next, sub, "prayer", 12);
        }
        if (kind == AzkarWidget.class) {
            boolean morning = !"evening".equals(s.optString("azkar", "morning"));
            return one(ctx, morning ? "🌅" : "🌇", morning ? "Morning" : "Evening",
                    s.optBoolean("azkarDone", false) ? "azkar ✓" : "azkar", "azkar", 13);
        }
        if (kind == PartnerWidget.class) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_partner);
            JSONObject p = s.optJSONObject("partner");
            v.setTextViewText(R.id.bt_p_initial, p != null ? p.optString("initial", "?") : "💞");
            String last = p != null ? p.optString("last", "") : "";
            v.setTextViewText(R.id.bt_p_last, last.isEmpty() ? "Nothing yet today" : last);
            v.setTextViewText(R.id.bt_p_sub, p == null ? "Open the app" : last.isEmpty() ? "" : p.optString("at", "") + " · " + p.optInt("count", 0) + " today");
            v.setOnClickPendingIntent(R.id.bt_p_root, open(ctx, "partner", 14));
            return v;
        }
        return three(ctx, s);
    }

    /** One tile: an emoji, a value and a line under it. */
    private static RemoteViews one(Context ctx, String emoji, String value, String sub, String what, int code) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_one);
        v.setTextViewText(R.id.bt_one_emoji, emoji);
        v.setTextViewText(R.id.bt_one_value, value);
        v.setTextViewText(R.id.bt_one_sub, sub);
        v.setOnClickPendingIntent(R.id.bt_one_root, open(ctx, what, code));
        return v;
    }

    private static JSONObject summary(Context ctx) {
        JSONObject s = new JSONObject();
        try {
            android.content.SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            // Yesterday's numbers would be wrong: show blanks until the app is opened today.
            if (today().equals(p.getString("day", ""))) s = new JSONObject(p.getString("json", "{}"));
        } catch (Exception ignored) {
            // nothing saved yet
        }
        return s;
    }

    private static RemoteViews three(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget);
        v.setTextViewText(R.id.bt_w_water, s.optString("water", "—"));
        v.setTextViewText(R.id.bt_w_water_sub, "+" + s.optInt("waterStep", 250) + " ml");
        String prayer = s.optString("prayer", "");
        if (s.optBoolean("excused", false)) {
            v.setTextViewText(R.id.bt_w_prayer, "Excused");
            v.setTextViewText(R.id.bt_w_prayer_sub, "rest 🌸");
        } else {
            v.setTextViewText(R.id.bt_w_prayer, prayer.isEmpty() ? "—" : prayer);
            v.setTextViewText(R.id.bt_w_prayer_sub, prayer.isEmpty() ? "Prayers" : s.optBoolean("prayerDone", false) ? "prayed ✓" : "tap when prayed");
        }
        v.setTextViewText(R.id.bt_w_habits, s.optString("habits", "—"));
        v.setTextViewText(R.id.bt_w_habits_sub, "Habits");
        v.setOnClickPendingIntent(R.id.bt_w_water_tile, open(ctx, "water", 1));
        v.setOnClickPendingIntent(R.id.bt_w_prayer_tile, open(ctx, "prayer", 2));
        v.setOnClickPendingIntent(R.id.bt_w_habits_tile, open(ctx, "habits", 3));
        return v;
    }

    private static PendingIntent open(Context ctx, String what, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://muuaa.github.io/FIT/quick/" + what))
                .setClass(ctx, LauncherActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
