package io.github.muuaa.bettertogether;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** The rows of the list widgets (habits, to-dos, groceries, supplements, reminders, events). */
public class ListWidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Rows(getApplicationContext(), intent.getStringExtra("list"));
    }

    /** One row: a mark (✓ / ○ / emoji), the text, a line on the right, and what a tap does. */
    private static final class Row {
        String mark, text, side, what, arg;
        boolean dim;
    }

    private static final class Rows implements RemoteViewsFactory {
        private final Context ctx;
        private final String list;
        private final List<Row> rows = new ArrayList<>();

        Rows(Context ctx, String list) {
            this.ctx = ctx;
            this.list = list == null ? "" : list;
        }

        @Override public void onCreate() {}
        @Override public void onDestroy() {}
        @Override public int getCount() { return rows.size(); }
        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int position) { return position; }
        @Override public boolean hasStableIds() { return false; }

        @Override
        public void onDataSetChanged() {
            rows.clear();
            JSONObject s = QuickWidget.summaryFor(ctx);
            switch (list) {
                case "habits": {
                    JSONArray l = s.optJSONArray("habitList");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject h = l.optJSONObject(i);
                        boolean done = h.optBoolean("done");
                        add(done ? "✅" : "⬜", h.optString("emoji") + " " + h.optString("name"), "", "habit-toggle", h.optString("id"), done);
                    }
                    break;
                }
                case "todos": {
                    JSONArray l = s.optJSONArray("todoList");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject x = l.optJSONObject(i);
                        boolean done = x.optBoolean("done");
                        add(done ? "✅" : "⬜", x.optString("title"), x.optBoolean("overdue") ? "overdue" : "", x.optString("id").isEmpty() ? "" : "todo-toggle", x.optString("id"), done);
                    }
                    break;
                }
                case "grocery": {
                    JSONObject g = s.optJSONObject("grocery");
                    JSONArray l = g == null ? null : g.optJSONArray("items");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject x = l.optJSONObject(i);
                        add("⬜", x.optString("text"), "", x.optString("id").isEmpty() ? "" : "item", x.optString("id"), false);
                    }
                    break;
                }
                case "supps": {
                    JSONArray l = s.optJSONArray("suppList");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject x = l.optJSONObject(i);
                        boolean taken = x.optBoolean("taken");
                        add(taken ? "✅" : "⬜", x.optString("name"), taken ? "taken" : "", "supp-toggle", x.optString("id"), taken);
                    }
                    break;
                }
                case "reminders": {
                    JSONArray l = s.optJSONArray("reminders");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject x = l.optJSONObject(i);
                        add("", x.optString("title"), x.optString("when"), "", "", x.optBoolean("past"));
                    }
                    break;
                }
                case "mine": {
                    JSONArray l = s.optJSONArray("myReminders");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject x = l.optJSONObject(i);
                        add("", x.optString("title"), x.optString("when"), "", "", false);
                    }
                    break;
                }
                default: {
                    JSONArray l = s.optJSONArray("eventList");
                    for (int i = 0; l != null && i < l.length(); i++) {
                        JSONObject x = l.optJSONObject(i);
                        add("", x.optString("title"), x.optString("when"), "", "", x.optBoolean("past"));
                    }
                }
            }
        }

        private void add(String mark, String text, String side, String what, String arg, boolean dim) {
            // Done things (ticked, taken, or a time that's gone by) leave the list: only what's still to do shows.
            if ("✅".equals(mark) || dim) return;
            Row r = new Row();
            r.mark = mark;
            r.text = text.trim();
            r.side = side;
            r.what = what;
            r.arg = arg;
            r.dim = dim;
            rows.add(r);
        }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.bt_widget_row);
            if (position >= rows.size()) return v;
            Row r = rows.get(position);
            boolean on = "✅".equals(r.mark);
            if (r.mark.isEmpty()) v.setViewVisibility(R.id.bt_r_mark, android.view.View.GONE);
            else {
                // A round tick: filled in the list's colour when done, an empty ring when not.
                v.setViewVisibility(R.id.bt_r_mark, android.view.View.VISIBLE);
                v.setTextViewText(R.id.bt_r_mark, on ? "✓" : "");
                v.setInt(R.id.bt_r_mark, "setBackgroundResource", on ? R.drawable.bt_check_on : R.drawable.bt_check_off);
                QuickWidget.tint(v, R.id.bt_r_mark, "setBackgroundTintList", on ? QuickWidget.listColor(list) : QuickWidget.OFF);
            }
            v.setTextViewText(R.id.bt_r_text, r.text);
            v.setTextColor(R.id.bt_r_text, r.dim ? QuickWidget.FAINT : QuickWidget.INK);
            v.setTextViewText(R.id.bt_r_side, r.side);
            v.setTextColor(R.id.bt_r_side, r.dim ? QuickWidget.FAINT : QuickWidget.MUTED);
            v.setOnClickFillInIntent(R.id.bt_r_root, new Intent().putExtra("what", r.what).putExtra("arg", r.arg));
            return v;
        }
    }
}
