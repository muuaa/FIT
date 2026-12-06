package io.github.muuaa.bettertogether;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.MenstruationPeriodRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.health.connect.datatypes.WeightRecord;
import android.os.Build;
import android.os.OutcomeReceiver;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Health Connect (Android 14+): reads steps, sleep, weight and period days that Samsung Health
 * (and other health apps) share there. Read-only.
 */
final class Health {
    static final String[] PERMISSIONS = {
            "android.permission.health.READ_STEPS",
            "android.permission.health.READ_SLEEP",
            "android.permission.health.READ_WEIGHT",
            "android.permission.health.READ_MENSTRUATION",
    };
    static final int REQUEST = 4207;

    private static final Executor IO = Executors.newSingleThreadExecutor();
    /** Health Connect's answers are handled right where they arrive (our worker thread waits for them). */
    private static final Executor CB = Runnable::run;
    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");

    private Health() {}

    /** 'unsupported' (older Android / no Health Connect), 'none', 'partial' or 'granted'. */
    static String status(Context c) {
        if (Build.VERSION.SDK_INT < 34 || c.getSystemService(HealthConnectManager.class) == null) return "unsupported";
        int n = 0;
        for (String p : PERMISSIONS) if (c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) n++;
        return n == 0 ? "none" : n == PERMISSIONS.length ? "granted" : "partial";
    }

    static void requestPermissions(Activity a) {
        if (Build.VERSION.SDK_INT < 34) return;
        a.requestPermissions(PERMISSIONS, REQUEST);
    }

    private static boolean has(Context c, String p) {
        return c.checkSelfPermission("android.permission.health." + p) == PackageManager.PERMISSION_GRANTED;
    }

    interface Done {
        void done(String json);
    }

    /** The last `days` days, as JSON: {days:[{date, steps, sleep:{bed,wake,minutes,napMin}, weightKg, period}]}. */
    static void read(Context c, int days, Done done) {
        IO.execute(() -> {
            JSONObject out = new JSONObject();
            try {
                if (Build.VERSION.SDK_INT < 34) throw new IllegalStateException("unsupported");
                HealthConnectManager hc = c.getSystemService(HealthConnectManager.class);
                if (hc == null) throw new IllegalStateException("unsupported");
                ZoneId zone = ZoneId.systemDefault();
                LocalDate today = LocalDate.now(zone);
                JSONArray list = new JSONArray();
                JSONObject[] byDay = new JSONObject[days];
                for (int i = 0; i < days; i++) {
                    LocalDate d = today.minusDays(i);
                    JSONObject o = new JSONObject();
                    o.put("date", d.toString());
                    byDay[i] = o;
                    list.put(o);
                }

                // Steps: Health Connect's own total for each day (no double counting phone + watch).
                if (has(c, "READ_STEPS")) {
                    for (int i = 0; i < days; i++) {
                        LocalDate d = today.minusDays(i);
                        Instant a = d.atStartOfDay(zone).toInstant();
                        Instant b = d.plusDays(1).atStartOfDay(zone).toInstant();
                        AggregateRecordsRequest<Long> req = new AggregateRecordsRequest.Builder<Long>(range(a, b))
                                .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL)
                                .build();
                        AggregateRecordsResponse<Long> res = await((cb) -> hc.aggregate(req, CB, cb));
                        Long steps = res != null ? res.get(StepsRecord.STEPS_COUNT_TOTAL) : null;
                        if (steps != null && steps > 0) byDay[i].put("steps", steps);
                    }
                }

                Instant from = today.minusDays(days).atStartOfDay(zone).toInstant();
                Instant to = Instant.now();

                // Sleep: the longest session ending on a day is that night's sleep; shorter ones are naps.
                if (has(c, "READ_SLEEP")) {
                    for (SleepSessionRecord s : readAll(hc, SleepSessionRecord.class, from, to)) {
                        LocalDateTime start = LocalDateTime.ofInstant(s.getStartTime(), zone);
                        LocalDateTime end = LocalDateTime.ofInstant(s.getEndTime(), zone);
                        int idx = (int) (today.toEpochDay() - end.toLocalDate().toEpochDay());
                        if (idx < 0 || idx >= days) continue;
                        long minutes = java.time.Duration.between(s.getStartTime(), s.getEndTime()).toMinutes();
                        if (minutes <= 0) continue;
                        JSONObject day = byDay[idx];
                        JSONObject cur = day.optJSONObject("sleep");
                        if (cur == null || minutes > cur.optLong("minutes")) {
                            JSONObject n = new JSONObject();
                            n.put("bed", start.format(HM));
                            n.put("wake", end.format(HM));
                            n.put("minutes", minutes);
                            n.put("napMin", cur == null ? 0 : cur.optLong("napMin") + cur.optLong("minutes"));
                            day.put("sleep", n);
                        } else {
                            cur.put("napMin", cur.optLong("napMin") + minutes);
                        }
                    }
                }

                // Weight: the last reading of each day.
                if (has(c, "READ_WEIGHT")) {
                    for (WeightRecord w : readAll(hc, WeightRecord.class, from, to)) {
                        LocalDate d = LocalDateTime.ofInstant(w.getTime(), zone).toLocalDate();
                        int idx = (int) (today.toEpochDay() - d.toEpochDay());
                        if (idx < 0 || idx >= days) continue;
                        byDay[idx].put("weightKg", Math.round(w.getWeight().getInGrams() / 100.0) / 10.0);
                    }
                }

                // Period days.
                if (has(c, "READ_MENSTRUATION")) {
                    for (MenstruationPeriodRecord p : readAll(hc, MenstruationPeriodRecord.class, from.minusSeconds(40L * 86400), to)) {
                        LocalDate a = LocalDateTime.ofInstant(p.getStartTime(), zone).toLocalDate();
                        LocalDate b = LocalDateTime.ofInstant(p.getEndTime(), zone).toLocalDate();
                        for (LocalDate d = a; !d.isAfter(b); d = d.plusDays(1)) {
                            int idx = (int) (today.toEpochDay() - d.toEpochDay());
                            if (idx >= 0 && idx < days) byDay[idx].put("period", true);
                        }
                    }
                }

                out.put("ok", true);
                out.put("days", list);
            } catch (Exception e) {
                try {
                    out.put("ok", false);
                    out.put("error", e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
                } catch (Exception ignored) {
                    // nothing more to say
                }
            }
            done.done(out.toString());
        });
    }

    private static TimeInstantRangeFilter range(Instant a, Instant b) {
        return new TimeInstantRangeFilter.Builder().setStartTime(a).setEndTime(b).build();
    }

    private static <T extends Record> List<T> readAll(HealthConnectManager hc, Class<T> type, Instant a, Instant b) throws Exception {
        ReadRecordsRequestUsingFilters<T> req = new ReadRecordsRequestUsingFilters.Builder<>(type)
                .setTimeRangeFilter(range(a, b))
                .setPageSize(1000)
                .build();
        ReadRecordsResponse<T> res = await((cb) -> hc.readRecords(req, CB, cb));
        return res != null ? res.getRecords() : java.util.Collections.emptyList();
    }

    private interface Call<R> {
        void call(OutcomeReceiver<R, HealthConnectException> cb);
    }

    /** Wait (on our worker thread) for a Health Connect callback. */
    private static <R> R await(Call<R> call) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<R> result = new AtomicReference<>();
        AtomicReference<Exception> error = new AtomicReference<>();
        call.call(new OutcomeReceiver<R, HealthConnectException>() {
            @Override
            public void onResult(R r) {
                result.set(r);
                latch.countDown();
            }

            @Override
            public void onError(HealthConnectException e) {
                error.set(e);
                latch.countDown();
            }
        });
        if (!latch.await(20, TimeUnit.SECONDS)) throw new IllegalStateException("Health Connect didn't answer");
        if (error.get() != null) throw error.get();
        return result.get();
    }
}
