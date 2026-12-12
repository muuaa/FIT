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
            HabitsListWidget.class, RemindersWidget.class, MyRemindersWidget.class,
            IstighfarWidget.class, SalawatWidget.class,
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
                    if (!s.optBoolean("myRemindersPinned", false)) {
                        JSONArray m = s.optJSONArray("myReminders");
                        if (m == null) s.put("myReminders", m = new JSONArray());
                        m.put(new JSONObject().put("title", "🔔 " + r.optString("title")).put("when", r.optString("time") + " · saving…"));
                    }
                    break;
                }
                case "azkar-done":
                    s.put("azkarDone", true);
                    break;
                case "paybill": {
                    JSONObject b = s.optJSONObject("bill");
                    if (b != null) b.put("when", "paid ✓");
                    break;
                }
                case "nudge":
                    break;
                case "tasbih":
                    s.put("tasbih", s.optInt("tasbih", 0) + 1);
                    break;
                case "wird": {
                    JSONObject w = s.optJSONObject("wird");
                    if (w == null) s.put("wird", w = new JSONObject());
                    if (!w.optBoolean(arg + "Done", false)) {
                        int n = Math.min(100, w.optInt(arg, 0) + 1);
                        w.put(arg, n);
                        if (n >= 100) w.put(arg + "Done", true);
                    }
                    break;
                }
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
        if (kind == MyRemindersWidget.class) return "mine";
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
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager m, int id, android.os.Bundle options) {
        // Resized: redraw to fit (small sizes leave out the bar and money chips).
        m.updateAppWidget(id, draw(ctx, getClass(), id));
        if (listOf(getClass()) != null) m.notifyAppWidgetViewDataChanged(new int[] {id}, R.id.bt_l_list);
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

    // The app's colours, one per section.
    static final int INK = 0xFFF3F4F8, MUTED = 0xFF8E93A6, FAINT = 0xFF5C6174, OFF = 0xFF4A4F63;
    static final int WATER = 0xFF63C9FF, ISLAM = 0xFF7AD9C0, HABIT = 0xFFB9E56F, MOOD = 0xFFFFB47E, MONEY = 0xFFFFD86E,
            SUPP = 0xFFD3A6FF, TODO = 0xFF9EAAFF, PLAN = 0xFFA89BFF, SLEEP = 0xFFCBC3FF, LIFT = 0xFFF7B46A, LISTS = 0xFF8FDBFF,
            US = 0xFFFF9EB5, DANGER = 0xFFFF7A85;

    /** Colour a round tick, the ＋ button or a bar (Android 12+; older phones keep the app's purple). */
    static void tint(RemoteViews v, int id, String method, int color) {
        if (android.os.Build.VERSION.SDK_INT >= 31) v.setColorStateList(id, method, android.content.res.ColorStateList.valueOf(color));
    }

    private static int pct(int done, int of) {
        return of <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(done * 100f / of)));
    }

    /** How tall the widget is now (dp), to leave things out when it's small. */
    private static int heightDp(Context ctx, int widgetId) {
        if (widgetId == 0) return 200;
        android.os.Bundle o = AppWidgetManager.getInstance(ctx).getAppWidgetOptions(widgetId);
        int h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return h <= 0 ? 200 : h;
    }

    /** How wide the widget is now (dp). */
    private static int widthDp(Context ctx, int widgetId) {
        if (widgetId == 0) return 300;
        android.os.Bundle o = AppWidgetManager.getInstance(ctx).getAppWidgetOptions(widgetId);
        int w = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        return w <= 0 ? 300 : w;
    }

    /** Set while drawing a widget that's one cell wide: the small widgets centre and drop their label. */
    private static boolean narrow;

    private static RemoteViews draw(Context ctx, Class<?> kind, int widgetId) {
        JSONObject s = summary(ctx);
        boolean empty = s.length() == 0;
        boolean small = heightDp(ctx, widgetId) < 110;
        narrow = widthDp(ctx, widgetId) < 110;
        String list = listOf(kind);
        if (list != null) return listView(ctx, kind, list, s, widgetId, small);
        if (kind == WaterWidget.class) {
            int ml = s.optInt("ml", 0), target = s.optInt("target", 0);
            return one(ctx, "💧", "Water", WATER, empty ? "—" : s.optString("water", "—"), "tap +" + s.optInt("waterStep", 250) + " ml",
                    target > 0 ? pct(ml, target) : -1, small, tap(ctx, "water", "", 11));
        }
        if (kind == PrayerWidget.class) {
            if (s.optBoolean("excused", false)) return one(ctx, "🌸", "Prayer", ISLAM, "Excused", "rest today", -1, small, open(ctx, "prayer", 12));
            String next = s.optString("next", "");
            String cur = s.optString("prayer", "");
            boolean done = s.optBoolean("prayerDone", false);
            String sub = cur.isEmpty() ? "" : done ? cur + " prayed ✓" : "tap when prayed";
            String value = cur.isEmpty() ? "—" : done && !next.isEmpty() ? next : cur;
            return one(ctx, "🕌", "Prayer · " + s.optInt("prayersDone", 0) + "/5", ISLAM, value, sub, empty ? -1 : pct(s.optInt("prayersDone", 0), 5), small,
                    cur.isEmpty() ? open(ctx, "prayer", 12) : tap(ctx, "prayer", s.optString("prayerKey", ""), 12));
        }
        if (kind == AzkarWidget.class) {
            boolean morning = !"evening".equals(s.optString("azkar", "morning"));
            boolean done = s.optBoolean("azkarDone", false);
            return one(ctx, morning ? "🌅" : "🌇", "Azkar", ISLAM, morning ? "Morning" : "Evening", done ? "said ✓" : "tap when said", -1, small,
                    ask(ctx, "azkar", morning ? "morning" : "evening", 13));
        }
        if (kind == PartnerWidget.class) return partner(ctx, s);
        if (kind == HabitWidget.class) {
            JSONObject h = s.optJSONObject("nextHabit");
            int done = s.optInt("habitsDone", 0), due = s.optInt("habitsDue", 0);
            String label = "Habits · " + done + "/" + due;
            if (empty) return one(ctx, "🎯", "Habits", HABIT, "—", "", -1, small, open(ctx, "habits", 15));
            if (h == null) return one(ctx, "🎯", label, HABIT, due == 0 ? "No habits today" : "All done", due == 0 ? "" : "nice work ✓", pct(done, due), small, open(ctx, "habits", 15));
            if (h.optBoolean("ticked", false)) return one(ctx, h.optString("emoji", "🎯"), label, HABIT, h.optString("name"), "done ✓", pct(done, due), small, open(ctx, "habits", 15));
            return one(ctx, h.optString("emoji", "🎯"), label, HABIT, h.optString("name"), "tap when done", pct(done, due), small, tap(ctx, "habit", h.optString("id"), 15));
        }
        if (kind == MoneyWidget.class) return moneyView(ctx, s, small);
        if (kind == SleepWidget.class) {
            JSONObject sl = s.optJSONObject("sleep");
            if (sl == null) return one(ctx, "😴", "Sleep", SLEEP, empty ? "—" : "No sleep yet", empty ? "" : "tap to log last night", -1, small, open(ctx, "sleep", 34));
            return one(ctx, "😴", "Sleep", SLEEP, sl.optString("total"), sl.optString("range"), -1, small, open(ctx, "sleep", 34));
        }
        if (kind == BillWidget.class) {
            JSONObject b = s.optJSONObject("bill");
            if (b == null) return one(ctx, "🧾", "Bills", MONEY, empty ? "—" : "No bills", empty ? "" : "add them in Life", -1, small, open(ctx, "bill", 35));
            String amount = b.optString("amount", "");
            boolean late = b.optBoolean("late", false);
            RemoteViews v = one(ctx, late ? "⚠️" : "🧾", "Bill · " + b.optString("when"), late ? DANGER : MONEY, b.optString("title") + (amount.isEmpty() ? "" : " · " + amount),
                    "tap when paid", -1, small, s.optString("billId", "").isEmpty() ? open(ctx, "bill", 35) : ask(ctx, "bill", s.optString("billId"), 35));
            return v;
        }
        if (kind == WorkoutWidget.class) {
            JSONObject w = s.optJSONObject("workout");
            if (w == null) return one(ctx, "🏋️", "Workout", LIFT, "—", "", -1, small, open(ctx, "workout", 36));
            int week = w.optInt("week", 0);
            return one(ctx, "🏋️", "Workout · " + week + " this week", LIFT, w.optString("today"), w.optBoolean("done", false) ? "done ✓" : "tap to start", -1, small, open(ctx, "workout", 36));
        }
        if (kind == WeekWidget.class) return weekView(ctx, s);
        if (kind == IstighfarWidget.class || kind == SalawatWidget.class) {
            boolean ist = kind == IstighfarWidget.class;
            String key = ist ? "istighfar" : "salawat";
            JSONObject w = s.optJSONObject("wird");
            int n = w == null ? 0 : w.optInt(key, 0);
            boolean done = w != null && w.optBoolean(key + "Done", false);
            String value = empty ? "—" : done ? "100 ✓" : n + " / 100";
            String sub = done ? "done today" : n == 0 ? "tap to count" : "tap +1";
            return one(ctx, ist ? "🤲" : "🕊️", ist ? "أستغفر الله" : "الصلاة على النبي ﷺ", ISLAM, value, sub, empty ? -1 : done ? 100 : n, small,
                    done ? open(ctx, key, ist ? 17 : 18) : tap(ctx, "wird", key, ist ? 17 : 18));
        }
        if (kind == TasbihWidget.class)
            return one(ctx, "📿", "Tasbih", ISLAM, empty ? "—" : String.valueOf(s.optInt("tasbih", 0)), "tap +1", -1, small, tap(ctx, "tasbih", "1", 16));
        if (kind == MoodWidget.class) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_mood);
            int mood = s.optInt("mood", 0);
            v.setTextViewText(R.id.bt_m_title, mood > 0 ? "today · tap to change" : "How are you feeling?");
            for (int i = 0; i < 5; i++) {
                v.setInt(MOOD_IDS[i], "setBackgroundResource", mood == i + 1 ? R.drawable.bt_mood_on : R.drawable.bt_widget_tile);
                v.setOnClickPendingIntent(MOOD_IDS[i], tap(ctx, "mood", String.valueOf(i + 1), 21 + i));
            }
            return v;
        }
        return three(ctx, s);
    }

    /** A scrollable list widget: a label, a count, ＋ where you can add, a bar, and rows you tap to tick. */
    private static RemoteViews listView(Context ctx, Class<?> kind, String list, JSONObject s, int widgetId, boolean small) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_list);
        Intent svc = new Intent(ctx, ListWidgetService.class)
                .putExtra("list", list)
                .setData(Uri.parse("bt://list/" + list + "/" + widgetId));
        v.setRemoteAdapter(R.id.bt_l_list, svc);
        v.setEmptyView(R.id.bt_l_list, R.id.bt_l_empty);
        Intent t = new Intent(ctx, QuickWidget.class).setAction(ACTION_TAP);
        int mutable = android.os.Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
        v.setPendingIntentTemplate(R.id.bt_l_list, PendingIntent.getBroadcast(ctx, 900 + Math.abs(list.hashCode() % 50), t, PendingIntent.FLAG_UPDATE_CURRENT | mutable));
        String emoji, label, count = "", empty;
        int color, progress = -1;
        PendingIntent add = null;
        PendingIntent header;
        switch (list) {
            case "habits": {
                int done = s.optInt("habitsDone", 0), due = s.optInt("habitsDue", 0);
                emoji = "🎯"; label = "Habits"; color = HABIT;
                count = s.length() == 0 ? "" : done + "/" + due;
                progress = due > 0 ? pct(done, due) : -1;
                empty = s.length() == 0 ? "Open the app once to start" : due == 0 ? "No habits today" : "All done for today ✓";
                header = open(ctx, "habits", 70);
                break;
            }
            case "todos": {
                JSONArray l = s.optJSONArray("todoList");
                int n = l == null ? 0 : l.length(), left = 0;
                for (int i = 0; i < n; i++) if (!l.optJSONObject(i).optBoolean("done")) left++;
                emoji = "☑️"; label = "To-do"; color = TODO;
                count = n == 0 ? "" : left == 0 ? "all done ✓" : left + " left";
                progress = n > 0 ? pct(n - left, n) : -1;
                empty = n > 0 && left == 0 ? "All done ✓\nTap ＋ to add more" : "Nothing for today\nTap ＋ to add one";
                add = ask(ctx, "todo", "", 71);
                header = open(ctx, "todo", 72);
                break;
            }
            case "grocery": {
                JSONObject g = s.optJSONObject("grocery");
                emoji = "🛒"; label = g == null ? "Groceries" : g.optString("name", "Groceries"); color = LISTS;
                count = g == null ? "" : g.optInt("left", 0) == 0 ? "all got ✓" : g.optInt("left", 0) + " to get";
                empty = "Nothing to get\nTap ＋ to add";
                add = ask(ctx, "item", "", 73);
                header = open(ctx, "grocery", 74);
                break;
            }
            case "supps": {
                JSONArray l = s.optJSONArray("suppList");
                int n = l == null ? 0 : l.length(), taken = 0;
                for (int i = 0; i < n; i++) if (l.optJSONObject(i).optBoolean("taken")) taken++;
                emoji = "💊"; label = "Supplements"; color = SUPP;
                count = n == 0 ? "" : taken + "/" + n;
                progress = n > 0 ? pct(taken, n) : -1;
                empty = n == 0 ? "No supplements yet\nAdd them in Fuel" : "All taken today ✓";
                header = open(ctx, "supp", 75);
                break;
            }
            case "reminders": {
                JSONArray l = s.optJSONArray("reminders");
                emoji = "🔔"; label = "Reminders"; color = PLAN;
                int upcoming = 0;
                for (int i = 0; l != null && i < l.length(); i++) if (!l.optJSONObject(i).optBoolean("past")) upcoming++;
                count = upcoming == 0 ? "today" : upcoming + " to go today";
                empty = l != null && l.length() > 0 ? "No more reminders today ✓\nTap ＋ to add one" : "No reminders today\nTap ＋ to add one";
                add = ask(ctx, "reminder", "", 76);
                header = open(ctx, "reminders", 77);
                break;
            }
            case "mine": {
                JSONArray l = s.optJSONArray("myReminders");
                boolean pinned = s.optBoolean("myRemindersPinned", false);
                emoji = "📌"; label = "My reminders"; color = PLAN;
                count = l == null || l.length() == 0 ? "" : pinned ? "pinned" : "custom";
                empty = s.length() == 0 ? "Open the app once to start" : "No reminders yet\nTap ＋ to add one";
                add = ask(ctx, "reminder", "", 79);
                header = open(ctx, "myreminders", 80);
                break;
            }
            default:
                emoji = "📅"; label = "Today"; color = PLAN;
                { JSONArray l = s.optJSONArray("eventList"); empty = l != null && l.length() > 0 ? "Nothing more today ✓" : "Nothing planned today"; }
                header = open(ctx, "event", 78);
        }
        v.setTextViewText(R.id.bt_l_emoji, emoji);
        v.setTextViewText(R.id.bt_l_title, label);
        v.setTextColor(R.id.bt_l_title, color);
        v.setTextViewText(R.id.bt_l_count, count);
        v.setTextViewText(R.id.bt_l_empty, empty);
        v.setOnClickPendingIntent(R.id.bt_l_title, header);
        v.setOnClickPendingIntent(R.id.bt_l_count, header);
        if (progress >= 0 && !small) {
            v.setViewVisibility(R.id.bt_l_bar, android.view.View.VISIBLE);
            v.setProgressBar(R.id.bt_l_bar, 100, progress, false);
            tint(v, R.id.bt_l_bar, "setProgressTintList", color);
        } else v.setViewVisibility(R.id.bt_l_bar, android.view.View.GONE);
        if (add != null) {
            v.setViewVisibility(R.id.bt_l_add, android.view.View.VISIBLE);
            tint(v, R.id.bt_l_add, "setBackgroundTintList", color);
            v.setOnClickPendingIntent(R.id.bt_l_add, add);
            v.setOnClickPendingIntent(R.id.bt_l_empty, add);
        } else {
            v.setViewVisibility(R.id.bt_l_add, android.view.View.GONE);
            v.setOnClickPendingIntent(R.id.bt_l_empty, header);
        }
        return v;
    }

    /** The colour of a list's ticks (the rows ask for it). */
    static int listColor(String list) {
        switch (list) {
            case "habits": return HABIT;
            case "todos": return TODO;
            case "grocery": return LISTS;
            case "supps": return SUPP;
            default: return PLAN;
        }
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

    private static RemoteViews weekView(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_week);
        JSONObject w = s.optJSONObject("week");
        JSONObject me = w == null ? null : w.optJSONObject("me");
        JSONObject p = w == null ? null : w.optJSONObject("partner");
        v.setTextViewText(R.id.bt_wk_ph, p == null ? "" : w.optString("initial", ""));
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

    private static final int[][] CHIPS = {
            {R.id.bt_mo_c1, R.id.bt_mo_c1_l, R.id.bt_mo_c1_a},
            {R.id.bt_mo_c2, R.id.bt_mo_c2_l, R.id.bt_mo_c2_a},
            {R.id.bt_mo_c3, R.id.bt_mo_c3_l, R.id.bt_mo_c3_a},
    };

    private static RemoteViews moneyView(Context ctx, JSONObject s, boolean small) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_money);
        JSONObject mo = s.optJSONObject("money");
        tint(v, R.id.bt_mo_add, "setBackgroundTintList", MONEY);
        v.setOnClickPendingIntent(R.id.bt_mo_add, ask(ctx, "expense", "", 40));
        v.setOnClickPendingIntent(R.id.bt_mo_root, ask(ctx, "expense", "", 40));
        if (mo == null) {
            v.setTextViewText(R.id.bt_mo_today, "—");
            v.setTextViewText(R.id.bt_mo_month, "Open the app once to start");
            for (int[] c : CHIPS) v.setViewVisibility(c[0], android.view.View.INVISIBLE);
            return v;
        }
        v.setTextViewText(R.id.bt_mo_today, mo.optString("today"));
        String budget = mo.optString("budget", "");
        String line = mo.optBoolean("added", false) ? "Added ✓ · updating…"
                : "This month " + mo.optString("month") + (budget.isEmpty() ? "" : " · " + mo.optString("left") + " left");
        v.setTextViewText(R.id.bt_mo_month, line);
        JSONArray usual = mo.optJSONArray("usual");
        for (int i = 0; i < CHIPS.length; i++) {
            JSONObject u = usual == null ? null : usual.optJSONObject(i);
            if (u == null || small) {
                v.setViewVisibility(CHIPS[i][0], u == null && i == 0 && !small ? android.view.View.INVISIBLE : android.view.View.GONE);
                continue;
            }
            v.setViewVisibility(CHIPS[i][0], android.view.View.VISIBLE);
            v.setTextViewText(CHIPS[i][1], u.optString("label"));
            v.setTextViewText(CHIPS[i][2], u.optString("amount"));
            v.setOnClickPendingIntent(CHIPS[i][0], tap(ctx, "expense", u.optString("arg"), 41 + i));
        }
        return v;
    }

    /** A small widget: a coloured label, a big value, a grey line and, when it fits, a thin bar (progress < 0: none). */
    private static RemoteViews one(Context ctx, String emoji, String label, int color, String value, String sub, int progress, boolean small, PendingIntent onTap) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_one);
        v.setTextViewText(R.id.bt_one_emoji, emoji);
        v.setTextViewText(R.id.bt_one_label, label);
        v.setTextColor(R.id.bt_one_label, color);
        v.setTextViewText(R.id.bt_one_value, value);
        v.setTextViewText(R.id.bt_one_sub, sub);
        v.setViewVisibility(R.id.bt_one_sub, sub.isEmpty() ? android.view.View.GONE : android.view.View.VISIBLE);
        if (narrow) {
            // One cell wide: centred emoji, a short value and line, no label.
            int c = android.view.Gravity.CENTER;
            v.setInt(R.id.bt_one_root, "setGravity", c);
            v.setInt(R.id.bt_one_head, "setGravity", c);
            v.setViewVisibility(R.id.bt_one_label, android.view.View.GONE);
            v.setViewVisibility(R.id.bt_one_gap, android.view.View.GONE);
            v.setTextViewTextSize(R.id.bt_one_emoji, android.util.TypedValue.COMPLEX_UNIT_SP, 20);
            v.setTextViewTextSize(R.id.bt_one_value, android.util.TypedValue.COMPLEX_UNIT_SP, 17);
            v.setTextViewTextSize(R.id.bt_one_sub, android.util.TypedValue.COMPLEX_UNIT_SP, 11);
            int slash = value.indexOf(" / ");
            if (slash > 0 && value.endsWith(" L")) v.setTextViewText(R.id.bt_one_value, value.substring(0, slash) + " L");
            else if (slash > 0) v.setTextViewText(R.id.bt_one_value, value.replace(" / ", "/"));
            v.setViewVisibility(R.id.bt_one_bar, android.view.View.GONE);
            v.setOnClickPendingIntent(R.id.bt_one_root, onTap);
            return v;
        }
        // Back to the normal look (a widget made wider again keeps what was set before).
        int start = android.view.Gravity.START | android.view.Gravity.TOP;
        v.setInt(R.id.bt_one_root, "setGravity", start);
        v.setInt(R.id.bt_one_head, "setGravity", android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
        v.setViewVisibility(R.id.bt_one_label, android.view.View.VISIBLE);
        v.setViewVisibility(R.id.bt_one_gap, android.view.View.VISIBLE);
        v.setTextViewTextSize(R.id.bt_one_emoji, android.util.TypedValue.COMPLEX_UNIT_SP, 13);
        v.setTextViewTextSize(R.id.bt_one_value, android.util.TypedValue.COMPLEX_UNIT_SP, 20);
        v.setTextViewTextSize(R.id.bt_one_sub, android.util.TypedValue.COMPLEX_UNIT_SP, 12);
        if (progress >= 0 && !small) {
            v.setViewVisibility(R.id.bt_one_bar, android.view.View.VISIBLE);
            v.setProgressBar(R.id.bt_one_bar, 100, progress, false);
            tint(v, R.id.bt_one_bar, "setProgressTintList", color);
        } else v.setViewVisibility(R.id.bt_one_bar, android.view.View.GONE);
        v.setOnClickPendingIntent(R.id.bt_one_root, onTap);
        return v;
    }

    private static RemoteViews partner(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_partner);
        JSONObject p = s.optJSONObject("partner");
        String initial = p != null ? p.optString("initial", "") : "";
        v.setTextViewText(R.id.bt_p_initial, initial.isEmpty() ? "💞" : initial);
        String last = p != null ? p.optString("last", "") : "";
        v.setTextViewText(R.id.bt_p_last, p == null ? "Open the app once" : last.isEmpty() ? "Nothing yet today" : last);
        String at = p == null ? "" : p.optString("at", "");
        v.setTextViewText(R.id.bt_p_sub, p == null ? "" : (last.isEmpty() || at.isEmpty() ? "" : at + " · ") + "tap to nudge");
        v.setOnClickPendingIntent(R.id.bt_p_root, p == null ? open(ctx, "partner", 14) : ask(ctx, "nudge", "", 14));
        return v;
    }

    private static RemoteViews three(Context ctx, JSONObject s) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget);
        boolean empty = s.length() == 0;
        int ml = s.optInt("ml", 0);
        v.setTextViewText(R.id.bt_w_water, empty ? "—" : String.format(Locale.US, "%.1f L", ml / 1000.0));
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
            v.setTextViewText(R.id.bt_w_prayer_sub, prayer.isEmpty() ? "" : s.optBoolean("prayerDone", false) ? "prayed ✓" : "tap when prayed");
            v.setOnClickPendingIntent(R.id.bt_w_prayer_tile, prayer.isEmpty() ? open(ctx, "prayer", 2) : tap(ctx, "prayer", s.optString("prayerKey", ""), 2));
        }

        JSONObject h = s.optJSONObject("nextHabit");
        v.setTextViewText(R.id.bt_w_habits, empty ? "—" : s.optInt("habitsDone", 0) + "/" + s.optInt("habitsDue", 0));
        if (h != null && !h.optBoolean("ticked", false)) {
            v.setTextViewText(R.id.bt_w_habits_emoji, h.optString("emoji", "🎯"));
            v.setTextViewText(R.id.bt_w_habits_sub, h.optString("name"));
            v.setOnClickPendingIntent(R.id.bt_w_habits_tile, tap(ctx, "habit", h.optString("id"), 3));
        } else {
            v.setTextViewText(R.id.bt_w_habits_emoji, "🎯");
            v.setTextViewText(R.id.bt_w_habits_sub, empty ? "" : h != null ? "done ✓" : "all done ✓");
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
