package io.github.muuaa.bettertogether;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;

/** Shared helpers for native notifications. */
final class Push {
    static final String PREFS = "push";
    static final String TOKEN = "fcm_token";
    static final String CHANNEL = "reminders";

    private Push() {}

    static String token(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(TOKEN, null);
    }

    static void saveToken(Context c, String token) {
        if (token == null || token.isEmpty()) return;
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TOKEN, token).apply();
    }

    /** Take shown notifications away: the page says what they were about is done (JSON list of tags). */
    static void clear(Context c, String json) {
        try {
            org.json.JSONArray tags = new org.json.JSONArray(json);
            androidx.core.app.NotificationManagerCompat nm = androidx.core.app.NotificationManagerCompat.from(c);
            for (int i = 0; i < tags.length(); i++) nm.cancel(tags.getString(i), 1); // 1: the id MessagingService shows them with
        } catch (org.json.JSONException ignored) {
            // nothing to clear
        }
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, c.getString(R.string.pushChannelName), NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription(c.getString(R.string.pushChannelDescription));
        nm.createNotificationChannel(ch);
    }
}
