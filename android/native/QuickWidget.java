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

    static void refresh(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, QuickWidget.class));
        if (ids.length > 0) for (int id : ids) m.updateAppWidget(id, views(ctx));
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(ctx));
    }

    private static RemoteViews views(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget);
        JSONObject s = new JSONObject();
        try {
            android.content.SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            // Yesterday's numbers would be wrong: show blanks until the app is opened today.
            if (today().equals(p.getString("day", ""))) s = new JSONObject(p.getString("json", "{}"));
        } catch (Exception ignored) {
            // nothing saved yet
        }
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
