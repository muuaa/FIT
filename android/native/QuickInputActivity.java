package io.github.muuaa.bettertogether;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;

/**
 * The small box that pops up over the home screen when a widget needs you to type or confirm
 * something: an expense, a grocery item, a to-do, a reminder, paying a bill, a nudge, azkar.
 * It doesn't open the app: what you enter is queued and done in the background (QuickRunner).
 */
public class QuickInputActivity extends Activity {
    private static final int BG = Color.parseColor("#11131B");
    private static final int TILE = Color.parseColor("#1B1E2A");
    private static final int ACCENT = Color.parseColor("#A89BFF");
    private static final int INK = Color.parseColor("#F3F4F8");
    private static final int INK3 = Color.parseColor("#8E93A6");

    private LinearLayout box;
    private JSONObject s;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        s = QuickWidget.summaryFor(this);
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = dp(20);
        box.setPadding(p, p, p, dp(14));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(BG);
        bg.setCornerRadius(dp(26));
        box.setBackground(bg);
        String mode = String.valueOf(getIntent().getStringExtra("mode"));
        String arg = getIntent().getStringExtra("arg");
        if (arg == null) arg = "";
        switch (mode) {
            case "expense": expense(); break;
            case "item": item(); break;
            case "todo": todo(); break;
            case "reminder": reminder(); break;
            case "bill": bill(arg); break;
            case "nudge": nudge(); break;
            case "azkar": azkar(arg); break;
            default: finish(); return;
        }
        setContentView(box, new ViewGroup.LayoutParams(Math.min(dp(380), (int) (getResources().getDisplayMetrics().widthPixels * 0.92)), ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    // ------------------------------------------------------------------ the boxes

    private void expense() {
        JSONObject mo = s.optJSONObject("money");
        title("💸 Add expense", mo == null ? "" : "Today " + mo.optString("today") + " · this month " + mo.optString("month"));
        final EditText amount = field(s.optString("currency", "USD").equals("USD") ? "$ 0.00" : s.optString("currency") + " 0.00", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        amount.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        amount.setGravity(Gravity.CENTER);
        final String[] cat = {"Food"};
        JSONArray cats = s.optJSONArray("categories");
        List<String[]> options = new ArrayList<>();
        for (int i = 0; cats != null && i < cats.length(); i++) options.add(new String[] {cats.optJSONObject(i).optString("id"), cats.optJSONObject(i).optString("label")});
        if (options.isEmpty()) for (String c : new String[] {"Food", "Groceries", "Transport", "Beverages", "Shopping", "Bills", "Other"}) options.add(new String[] {c, c});
        chips(options, cat);
        final EditText note = field("Note (optional)", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        buttons("Add", () -> {
            double a;
            try {
                a = Double.parseDouble(amount.getText().toString().replace(',', '.').trim());
            } catch (NumberFormatException e) {
                amount.setError("Type an amount");
                return false;
            }
            if (a <= 0 || a >= 1_000_000) {
                amount.setError("Type an amount");
                return false;
            }
            try {
                JSONObject sp = new JSONObject().put("a", Math.round(a * 100) / 100.0).put("c", cat[0]).put("n", note.getText().toString().trim());
                send("expense", sp.toString(), "Added ✓");
            } catch (Exception ignored) {
                return false;
            }
            return true;
        });
        focus(amount);
    }

    private void item() {
        JSONObject g = s.optJSONObject("grocery");
        title("🛒 Add to " + (g == null ? "Groceries" : g.optString("name")), "Press enter to add another");
        final EditText text = field("e.g. Milk", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        final int[] added = {0};
        Runnable addOne = () -> {
            String v = text.getText().toString().trim();
            if (v.isEmpty()) return;
            queue("additem", v);
            added[0]++;
            text.setText("");
            Toast.makeText(this, "Added " + v, Toast.LENGTH_SHORT).show();
        };
        text.setImeOptions(EditorInfo.IME_ACTION_NEXT);
        text.setOnEditorActionListener((v, id, ev) -> {
            addOne.run();
            return true;
        });
        buttons("Add", () -> {
            addOne.run();
            if (added[0] == 0) return false;
            run();
            return true;
        });
        focus(text);
    }

    private void todo() {
        title("☑️ New to-do for today", "");
        final EditText text = field("What needs doing?", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        buttons("Add", () -> {
            String v = text.getText().toString().trim();
            if (v.isEmpty()) return false;
            send("addtodo", v, "Added ✓");
            return true;
        });
        focus(text);
    }

    private void reminder() {
        title("🔔 New reminder", "");
        final EditText text = field("Remind me to…", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        Calendar c = Calendar.getInstance();
        c.add(Calendar.HOUR_OF_DAY, 1);
        final int[] hm = {c.get(Calendar.HOUR_OF_DAY), 0};
        final TextView time = chip(clock(hm[0], hm[1]), true);
        time.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        time.setOnClickListener(v -> new TimePickerDialog(this, (tp, h, m) -> {
            hm[0] = h;
            hm[1] = m;
            time.setText(clock(h, m));
        }, hm[0], hm[1], android.text.format.DateFormat.is24HourFormat(this)).show());
        box.addView(time, block());
        final String[] repeat = {"once"};
        List<String[]> opts = new ArrayList<>();
        opts.add(new String[] {"once", "Once"});
        opts.add(new String[] {"daily", "Every day"});
        chips(opts, repeat);
        buttons("Save", () -> {
            String v = text.getText().toString().trim();
            if (v.isEmpty()) {
                text.setError("What should it say?");
                return false;
            }
            String hhmm = String.format(Locale.US, "%02d:%02d", hm[0], hm[1]);
            Calendar now = Calendar.getInstance();
            boolean passed = hm[0] * 60 + hm[1] <= now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            if (passed) now.add(Calendar.DAY_OF_MONTH, 1);
            String date = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now.getTime());
            try {
                send("addreminder", new JSONObject().put("title", v).put("time", hhmm).put("daily", "daily".equals(repeat[0])).put("date", date).toString(),
                        "Reminder set for " + (passed ? "tomorrow " : "") + clock(hm[0], hm[1]));
            } catch (Exception ignored) {
                return false;
            }
            return true;
        });
        focus(text);
    }

    private void bill(String id) {
        JSONObject b = s.optJSONObject("bill");
        String name = b == null ? "this bill" : b.optString("title");
        title("🧾 " + name, b == null ? "" : (b.optString("amount").isEmpty() ? "" : b.optString("amount") + " · ") + b.optString("when"));
        TextView info = text("Mark it paid? The next due date moves on, and it’s added to Money if you set it up that way.", 14, INK3);
        box.addView(info, block());
        buttons("Paid ✓", () -> {
            send("paybill", id, "Marked paid ✓");
            return true;
        });
    }

    private void nudge() {
        title("💞 Send a nudge", "They get a notification (no names shown)");
        JSONArray list = s.optJSONArray("nudges");
        for (int i = 0; list != null && i < list.length(); i++) {
            final String msg = list.optString(i);
            TextView c = chip(msg, false);
            c.setGravity(Gravity.CENTER_VERTICAL);
            c.setOnClickListener(v -> {
                send("nudge", msg, "Sent ✓");
                finish();
            });
            box.addView(c, block());
        }
        final EditText own = field("Or write your own…", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        buttons("Send", () -> {
            String v = own.getText().toString().trim();
            if (v.isEmpty()) return false;
            send("nudge", v, "Sent ✓");
            return true;
        });
    }

    private void azkar(String which) {
        boolean morning = !"evening".equals(which);
        title((morning ? "🌅 Morning" : "🌇 Evening") + " azkar", s.optBoolean("azkarDone", false) ? "Done today ✓" : "");
        TextView read = chip("📖 Read them", false);
        read.setOnClickListener(v -> {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://muuaa.github.io/FIT/quick/azkar")).setClass(this, LauncherActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        });
        box.addView(read, block());
        buttons("✓ I’ve said them", () -> {
            send("azkar-done", morning ? "morning" : "evening", "Marked done ✓");
            return true;
        });
    }

    // ------------------------------------------------------------------ saving

    /** Queue it, show it on the widgets now, and get it done in the background. */
    private void send(String what, String arg, String toast) {
        queue(what, arg);
        run();
        Toast.makeText(this, toast, Toast.LENGTH_SHORT).show();
    }

    private boolean pending;

    private void queue(String what, String arg) {
        pending = true;
        QuickWidget.enqueue(this, what, arg);
        QuickWidget.showTap(this, what, arg);
    }

    private void run() {
        pending = false;
        sendBroadcast(new Intent(this, QuickWidget.class).setAction(QuickWidget.ACTION_RUN));
    }

    // ------------------------------------------------------------------ pieces

    private interface Save {
        boolean run();
    }

    private void title(String t, String sub) {
        box.addView(text(t, 19, INK), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        if (!sub.isEmpty()) box.addView(text(sub, 13, INK3), block());
    }

    private TextView text(String t, int sp, int color) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        if (sp >= 18) v.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        return v;
    }

    private EditText field(String hint, int type) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setInputType(type);
        e.setTextColor(INK);
        e.setHintTextColor(INK3);
        e.setSingleLine(true);
        int p = dp(12);
        e.setPadding(p, p, p, p);
        e.setBackground(round(TILE, 16));
        box.addView(e, block());
        return e;
    }

    private TextView chip(String label, boolean on) {
        TextView c = text(label, 14, INK);
        c.setPadding(dp(14), dp(10), dp(14), dp(10));
        c.setBackground(round(on ? Color.parseColor("#2E2A4D") : TILE, 14));
        c.setGravity(Gravity.CENTER);
        return c;
    }

    /** A row of choices (scrolls sideways); `picked[0]` holds the chosen id. */
    private void chips(List<String[]> options, String[] picked) {
        HorizontalScrollView sc = new HorizontalScrollView(this);
        sc.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(this);
        sc.addView(row);
        final List<TextView> all = new ArrayList<>();
        for (String[] o : options) {
            final TextView c = chip(o[1], o[0].equals(picked[0]));
            all.add(c);
            c.setOnClickListener(v -> {
                picked[0] = o[0];
                for (TextView x : all) x.setBackground(round(x == c ? Color.parseColor("#2E2A4D") : TILE, 14));
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.setMarginEnd(dp(6));
            row.addView(c, lp);
        }
        box.addView(sc, block());
    }

    private void buttons(String ok, Save save) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.END);
        Button cancel = new Button(this, null, android.R.attr.borderlessButtonStyle);
        cancel.setText("Cancel");
        cancel.setTextColor(INK3);
        cancel.setOnClickListener(v -> finish());
        Button go = new Button(this, null, android.R.attr.borderlessButtonStyle);
        go.setText(ok);
        go.setTextColor(Color.parseColor("#07080D"));
        go.setBackground(round(ACCENT, 16));
        go.setPadding(dp(18), 0, dp(18), 0);
        go.setOnClickListener(v -> {
            if (save.run()) finish();
        });
        row.addView(cancel);
        row.addView(go);
        box.addView(row, block());
    }

    private void focus(EditText e) {
        e.requestFocus();
        e.setOnKeyListener((v, code, ev) -> code == KeyEvent.KEYCODE_BACK && ev.getAction() == KeyEvent.ACTION_UP && closeNow());
    }

    private boolean closeNow() {
        finish();
        return true;
    }

    private GradientDrawable round(int color, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(radiusDp));
        return d;
    }

    private LinearLayout.LayoutParams block() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(10);
        return lp;
    }

    private String clock(int h, int m) {
        if (android.text.format.DateFormat.is24HourFormat(this)) return String.format(Locale.US, "%02d:%02d", h, m);
        return String.format(Locale.US, "%d:%02d %s", h % 12 == 0 ? 12 : h % 12, m, h < 12 ? "AM" : "PM");
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onStop() {
        if (pending) run(); // items added with enter, then closed: still do them
        super.onStop();
    }
}
