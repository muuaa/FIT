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
            MoneyWidget.class, SupplementWidget.class, TodoWidget.class, EventWidget.class, SleepWidget.class,
            BillWidget.class, WorkoutWidget.class, GroceryWidget.class, WeekWidget.class,
            HabitsListWidget.class, RemindersWidget.class,
    };

    private static final String[] MOODS = {"😞", "😕", "😐", "🙂", "😄"};
    private static final int[] MOOD_IDS = {R.id.bt_m_1, R.id.bt_m_2, R.id.bt_m_3, R.id.bt_m_4, R.id.bt_m_5};
    private static final int[] ITEM_IDS = {R.id.bt_g_1, R.id.bt_g_2, R.id.bt_g_3};
    private static final int[] SPEND_IDS = {R.id.bt_mo_c1, R.id.bt_mo_c2, R.id.bt_mo_c3};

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
            for (int id : ids) m.updateAppWidget(id, draw(ctx, k, id));
            if (listOf(k) != null && ids.length > 0) m.notifyAppWidgetViewDataChanged(ids, R.id.bt_l_list);
        }
    }

    static JSONObject summaryFor(Context ctx) {
        return summary(ctx);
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
    static void showTap(Context ctx, String what, String arg) {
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
                case "expense": {
                    JSONObject mo = s.optJSONObject("money");
                    if (mo != null) mo.put("added", true);
                    break;
                }
                case "supp": {
                    JSONObject sp = s.optJSONObject("supp");
                    JSONObject next = sp == null ? null : sp.optJSONObject("next");
                    if (next != null && !next.optBoolean("ticked", false)) {
                        next.put("ticked", true);
                        sp.put("taken", sp.optInt("taken", 0) + 1);
                    }
                    break;
                }
                case "todo": {
                    JSONObject td = s.optJSONObject("todo");
                    JSONObject next = td == null ? null : td.optJSONObject("next");
                    if (next != null && !next.optBoolean("ticked", false)) {
                        next.put("ticked", true);
                        td.put("left", Math.max(0, td.optInt("left", 1) - 1));
                    }
                    break;
                }
                case "item": {
                    JSONObject g = s.optJSONObject("grocery");
                    JSONArray items = g == null ? null : g.optJSONArray("items");
                    for (int i = 0; items != null && i < items.length(); i++) {
                        JSONObject it = items.optJSONObject(i);
                        if (it != null && arg.equals(it.optString("id"))) {
                            items.remove(i);
                            g.put("left", Math.max(0, g.optInt("left", 1) - 1));
                            break;
                        }
                    }
                    break;
                }
                case "habit-toggle": {
                    JSONObject h = flip(s.optJSONArray("habitList"), arg, "done");
                    if (h != null) {
                        int done = s.optInt("habitsDone", 0) + (h.optBoolean("done") ? 1 : -1);
                        s.put("habitsDone", done);
                        s.put("habits", done + "/" + s.optInt("habitsDue", 0));
                    }
                    break;
                }
                case "todo-toggle":
                    flip(s.optJSONArray("todoList"), arg, "done");
                    break;
                case "supp-toggle":
                    flip(s.optJSONArray("suppList"), arg, "taken");
                    break;
                case "addtodo": {
                    JSONArray l = s.optJSONArray("todoList");
                    if (l == null) s.put("todoList", l = new JSONArray());
                    l.put(new JSONObject().put("id", "").put("title", arg).put("done", false));
                    break;
                }
                case "additem": {
                    JSONObject g = s.optJSONObject("grocery");
                    if (g == null) s.put("grocery", g = new JSONObject().put("name", "Groceries").put("left", 0).put("items", new JSONArray()));
                    JSONArray items = g.optJSONArray("items");
                    if (items == null) g.put("items", items = new JSONArray());
                    items.put(new JSONObject().put("id", "").put("text", arg));
                    g.put("left", g.optInt("left", 0) + 1);
                    break;
                }
                case "addreminder": {
                    JSONArray l = s.optJSONArray("reminders");
                    if (l == null) s.put("reminders", l = new JSONArray());
                    JSONObject r = new JSONObject(arg);
                    l.put(new JSONObject().put("title", "🔔 " + r.optString("title")).put("when", r.optString("time") + " · saving…"));
                    break;
                }
                case "azkar-done":
                    s.put("azkarDone", true);
                    break;
                case "paybill": {
                    JSONObject b = s.optJSONObject("bill");
                    if (b != null) b.put("when", "Paid ✓ (updating…)");
                    break;
                }
                case "nudge":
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

    /** Flip a true/false field on the row with this id; returns the row. */
    private static JSONObject flip(JSONArray list, String id, String field) throws org.json.JSONException {
        for (int i = 0; list != null && i < list.length(); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r != null && id.equals(r.optString("id"))) {
                r.put(field, !r.optBoolean(field, false));
                return r;
            }
        }
        return null;
    }

    static final String ACTION_RUN = "io.github.muuaa.bettertogether.WIDGET_RUN";

    /** Widgets that are scrollable lists, and which list each one shows. */
    static String listOf(Class<?> kind) {
        if (kind == HabitsListWidget.class) return "habits";
        if (kind == TodoWidget.class) return "todos";
        if (kind == GroceryWidget.class) return "grocery";
        if (kind == SupplementWidget.class) return "supps";
        if (kind == RemindersWidget.class) return "reminders";
        if (kind == EventWidget.class) return "events";
        return null;
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (ACTION_RUN.equals(intent.getAction())) {
            QuickRunner.run(ctx, goAsync());
            return;
        }
        if (ACTION_TAP.equals(intent.getAction())) {
            String what = intent.getStringExtra("what");
            String arg = intent.getStringExtra("arg");
            if (what == null || what.isEmpty()) return;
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
        for (int id : ids) m.updateAppWidget(id, draw(ctx, getClass(), id));
        if (listOf(getClass()) != null) m.notifyAppWidgetViewDataChanged(ids, R.id.bt_l_list);
        // Hourly (and when a widget is placed): get fresh numbers from the app, unseen, if they're old.
        long age = System.currentTimeMillis() - prefs(ctx).getLong("saved", 0);
        if (age > 45 * 60_000L || !today().equals(prefs(ctx).getString("day", ""))) QuickRunner.refresh(ctx, goAsync());
    }

    // ------------------------------------------------------------------ drawing

    private static String litres(int ml, int target) {
        return String.format(Locale.US, "%.1f / %.1f L", ml / 1000.0, target / 1000.0);
    }

    private static RemoteViews draw(Context ctx, Class<?> kind, int widgetId) {
        JSONObject s = summary(ctx);
        boolean empty = s.length() == 0;
        String list = listOf(kind);
        if (list != null) return listView(ctx, kind, list, s, widgetId);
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
                    s.optBoolean("azkarDone", false) ? "azkar ✓" : "azkar", ask(ctx, "azkar", morning ? "morning" : "evening", 13));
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
        if (kind == MoneyWidget.class) return moneyView(ctx, s);
        if (kind == SupplementWidget.class) {
            JSONObject sp = s.optJSONObject("supp");
            if (sp == null) return one(ctx, "💊", "Supplements", "—", open(ctx, "supp", 31));
            JSONObject next = sp.optJSONObject("next");
            String count = sp.optInt("taken", 0) + "/" + sp.optInt("of", 0) + " taken";
            if (sp.optInt("of", 0) == 0) return one(ctx, "💊", "No supplements", "add them in Fuel", open(ctx, "supp", 31));
            if (next == null) return one(ctx, "💊", "All taken", count + " ✓", open(ctx, "supp", 31));
            if (next.optBoolean("ticked", false)) return one(ctx, "💊", next.optString("name"), "taken ✓ · " + count, open(ctx, "supp", 31));
            return one(ctx, "💊", next.optString("name"), count + " · tap when taken", tap(ctx, "supp", next.optString("id"), 31));
        }
        if (kind == TodoWidget.class) {
            JSONObject td = s.optJSONObject("todo");
            if (td == null) return one(ctx, "☑️", "To-dos", "—", open(ctx, "todo", 32));
            JSONObject next = td.optJSONObject("next");
            int left = td.optInt("left", 0);
            if (next == null) return one(ctx, "☑️", td.optInt("of", 0) == 0 ? "Nothing to do today" : "All done", td.optInt("of", 0) == 0 ? "" : td.optInt("of", 0) + " done today ✓", open(ctx, "todo", 32));
            if (next.optBoolean("ticked", false)) return one(ctx, "✅", next.optString("title"), "done ✓ · " + left + " left", open(ctx, "todo", 32));
            String sub = (next.optBoolean("overdue", false) ? "overdue · " : "") + left + " left today · tap when done";
            return one(ctx, "☑️", next.optString("title"), sub, tap(ctx, "todo", next.optString("id"), 32));
        }
        if (kind == EventWidget.class) {
            JSONObject ev = s.optJSONObject("event");
            if (empty) return one(ctx, "📅", "Calendar", "—", open(ctx, "event", 33));
            if (ev == null) return one(ctx, "📅", "Nothing planned", "today or tomorrow", open(ctx, "event", 33));
            return one(ctx, "📅", ev.optString("title"), ev.optString("when"), open(ctx, "event", 33));
        }
        if (kind == SleepWidget.class) {
            JSONObject sl = s.optJSONObject("sleep");
            if (sl == null) return one(ctx, "😴", empty ? "Sleep" : "No sleep yet", empty ? "—" : "log last night", open(ctx, "sleep", 34));
            return one(ctx, "😴", sl.optString("total"), sl.optString("range"), open(ctx, "sleep", 34));
        }
        if (kind == BillWidget.class) {
            JSONObject b = s.optJSONObject("bill");
            if (b == null) return one(ctx, "🧾", empty ? "Bills" : "No bills", empty ? "—" : "add them in Life", open(ctx, "bill", 35));
            String amount = b.optString("amount", "");
            return one(ctx, b.optBoolean("late", false) ? "⚠️" : "🧾", b.optString("title") + (amount.isEmpty() ? "" : " · " + amount), b.optString("when") + " · tap when paid",
                    s.optString("billId", "").isEmpty() ? open(ctx, "bill", 35) : ask(ctx, "bill", s.optString("billId"), 35));
        }
        if (kind == WorkoutWidget.class) {
            JSONObject w = s.optJSONObject("workout");
            if (w == null) return one(ctx, "🏋️", "Workout", "—", open(ctx, "workout", 36));
            String week = w.optInt("week", 0) + " this week";
            return one(ctx, "🏋️", w.optString("today"), w.optBoolean("done", false) ? "done ✓ · " + week : "tap to start · " + week, open(ctx, "workout", 36));
        }
        if (kind == GroceryWidget.class) return groceryView(ctx, s);
        if (kind == WeekWidget.class) return weekView(ctx, s);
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

    /** A scrollable list widget: a header (with ＋ where you can add) and rows you tap to tick. */
    private static RemoteViews listView(Context ctx, Class<?> kind, String list, JSONObject s, int widgetId) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_list);
        Intent svc = new Intent(ctx, ListWidgetService.class)
                .putExtra("list", list)
                .setData(Uri.parse("bt://list/" + list + "/" + widgetId));
        v.setRemoteAdapter(R.id.bt_l_list, svc);
        v.setEmptyView(R.id.bt_l_list, R.id.bt_l_empty);
        Intent t = new Intent(ctx, QuickWidget.class).setAction(ACTION_TAP);
        int mutable = android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        v.setPendingIntentTemplate(R.id.bt_l_list, PendingIntent.getBroadcast(ctx, 900 + list.hashCode() % 50, t, PendingIntent.FLAG_UPDATE_CURRENT | mutable));
        String title;
        String empty;
        PendingIntent add = null;
        PendingIntent header;
        switch (list) {
            case "habits":
                title = "🎯 Habits " + s.optInt("habitsDone", 0) + "/" + s.optInt("habitsDue", 0);
                empty = s.length() == 0 ? "Open the app once to start" : "No habits today";
                header = open(ctx, "habits", 70);
                break;
            case "todos": {
                JSONArray l = s.optJSONArray("todoList");
                int left = 0;
                for (int i = 0; l != null && i < l.length(); i++) if (!l.optJSONObject(i).optBoolean("done")) left++;
                title = "☑️ To-dos · " + (left == 0 ? "all done" : left + " left");
                empty = "Nothing to do today. ＋ to add";
                add = ask(ctx, "todo", "", 71);
                header = open(ctx, "todo", 72);
                break;
            }
            case "grocery": {
                JSONObject g = s.optJSONObject("grocery");
                title = "🛒 " + (g == null ? "Groceries" : g.optString("name") + " · " + (g.optInt("left", 0) == 0 ? "all got ✓" : g.optInt("left", 0) + " to get"));
                empty = "Nothing to get. ＋ to add";
                add = ask(ctx, "item", "", 73);
                header = open(ctx, "grocery", 74);
                break;
            }
            case "supps": {
                JSONArray l = s.optJSONArray("suppList");
                int n = l == null ? 0 : l.length(), taken = 0;
                for (int i = 0; i < n; i++) if (l.optJSONObject(i).optBoolean("taken")) taken++;
                title = "💊 Supplements " + taken + "/" + n;
                empty = "No supplements yet";
                header = open(ctx, "supp", 75);
                break;
            }
            case "reminders":
                title = "🔔 Today’s reminders";
                empty = "No reminders today. ＋ to add";
                add = ask(ctx, "reminder", "", 76);
                header = open(ctx, "reminders", 77);
                break;
            default:
                title = "📅 Today";
                empty = "Nothing planned today";
                header = open(ctx, "event", 78);
        }
        v.setTextViewText(R.id.bt_l_title, title);
        v.setTextViewText(R.id.bt_l_empty, empty);
        v.setOnClickPendingIntent(R.id.bt_l_title, header);
        if (add != null) {
            v.setViewVisibility(R.id.bt_l_add, android.view.View.VISIBLE);
            v.setOnClickPendingIntent(R.id.bt_l_add, add);
            v.setOnClickPendingIntent(R.id.bt_l_empty, add);
        } else {
            v.setViewVisibility(R.id.bt_l_add, android.view.View.GONE);
            v.setOnClickPendingIntent(R.id.bt_l_empty, header);
        }
        return v;
    }

    /** The small pop-up box over the home screen (type an amount, add an item…): not the app. */
    static PendingIntent ask(Context ctx, String mode, String arg, int code) {
        Intent i = new Intent(ctx, QuickInputActivity.class)
                .putExtra("mode", mode)
                .putExtra("arg", arg)
                .setData(Uri.parse("bt://ask/" + mode + "/" + code))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        return PendingIntent.getActivity(ctx, 500 + code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static RemoteViews groceryView(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_grocery);
        JSONObject g = s.optJSONObject("grocery");
        v.setOnClickPendingIntent(R.id.bt_g_add, open(ctx, "grocery", 50));
        v.setOnClickPendingIntent(R.id.bt_g_root, open(ctx, "grocery", 50));
        JSONArray items = g == null ? null : g.optJSONArray("items");
        if (g == null) v.setTextViewText(R.id.bt_g_title, "🛒 Make a list in Life → Lists");
        else v.setTextViewText(R.id.bt_g_title, "🛒 " + g.optString("name") + " · " + (g.optInt("left", 0) == 0 ? "all got ✓" : g.optInt("left", 0) + " to get"));
        for (int i = 0; i < ITEM_IDS.length; i++) {
            JSONObject it = items == null ? null : items.optJSONObject(i);
            if (it == null) {
                v.setViewVisibility(ITEM_IDS[i], android.view.View.INVISIBLE);
                continue;
            }
            v.setViewVisibility(ITEM_IDS[i], android.view.View.VISIBLE);
            boolean ticked = it.optBoolean("ticked", false);
            v.setTextViewText(ITEM_IDS[i], (ticked ? "✓  " : "○  ") + it.optString("text"));
            v.setOnClickPendingIntent(ITEM_IDS[i], ticked ? open(ctx, "grocery", 50) : tap(ctx, "item", it.optString("id"), 51 + i));
        }
        return v;
    }

    private static RemoteViews weekView(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_week);
        JSONObject w = s.optJSONObject("week");
        JSONObject me = w == null ? null : w.optJSONObject("me");
        JSONObject p = w == null ? null : w.optJSONObject("partner");
        v.setTextViewText(R.id.bt_wk_ph, w == null ? "" : w.optString("initial", ""));
        String[] keys = {"habits", "water", "workouts", "sleep"};
        int[] mine = {R.id.bt_wk_habits_me, R.id.bt_wk_water_me, R.id.bt_wk_workouts_me, R.id.bt_wk_sleep_me};
        int[] theirs = {R.id.bt_wk_habits_p, R.id.bt_wk_water_p, R.id.bt_wk_workouts_p, R.id.bt_wk_sleep_p};
        for (int i = 0; i < keys.length; i++) {
            v.setTextViewText(mine[i], me == null ? "—" : me.optString(keys[i], "—"));
            v.setTextViewText(theirs[i], p == null ? "" : p.optString(keys[i], "—"));
        }
        v.setOnClickPendingIntent(R.id.bt_wk_root, open(ctx, "week", 60));
        return v;
    }

    private static RemoteViews moneyView(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_money);
        JSONObject mo = s.optJSONObject("money");
        v.setOnClickPendingIntent(R.id.bt_mo_add, ask(ctx, "expense", "", 40));
        v.setOnClickPendingIntent(R.id.bt_mo_root, ask(ctx, "expense", "", 40));
        if (mo == null) {
            v.setTextViewText(R.id.bt_mo_today, "Money");
            v.setTextViewText(R.id.bt_mo_month, "Open the app once to start");
            for (int id : SPEND_IDS) v.setViewVisibility(id, android.view.View.INVISIBLE);
            return v;
        }
        v.setTextViewText(R.id.bt_mo_today, "Today " + mo.optString("today"));
        String budget = mo.optString("budget", "");
        String line = mo.optBoolean("added", false) ? "Added ✓ (updating…)"
                : "This month " + mo.optString("month") + (budget.isEmpty() ? "" : " of " + budget + " · " + mo.optString("left") + " left");
        v.setTextViewText(R.id.bt_mo_month, line);
        JSONArray usual = mo.optJSONArray("usual");
        for (int i = 0; i < SPEND_IDS.length; i++) {
            JSONObject u = usual == null ? null : usual.optJSONObject(i);
            if (u == null) {
                v.setViewVisibility(SPEND_IDS[i], android.view.View.INVISIBLE);
                continue;
            }
            v.setViewVisibility(SPEND_IDS[i], android.view.View.VISIBLE);
            v.setTextViewText(SPEND_IDS[i], u.optString("label") + "\n" + u.optString("amount"));
            v.setOnClickPendingIntent(SPEND_IDS[i], tap(ctx, "expense", u.optString("arg"), 41 + i));
        }
        return v;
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
        v.setTextViewText(R.id.bt_p_sub, p == null ? "Open the app" : (last.isEmpty() ? "" : p.optString("at", "") + " · " + p.optInt("count", 0) + " today · ") + "tap to nudge");
        v.setOnClickPendingIntent(R.id.bt_p_root, p == null ? open(ctx, "partner", 14) : ask(ctx, "nudge", "", 14));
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
