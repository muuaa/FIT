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
import android.health.connect.datatypes.HeartRateRecord;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Health Connect (Android 14+): reads steps, sleep (with stages and heart rate), weight and period
 * days that Samsung Health, Huawei Health (through an app like Health Sync) and other health apps
 * share there. Read-only.
 */
final class Health {
    static final String[] PERMISSIONS = {
            "android.permission.health.READ_STEPS",
            "android.permission.health.READ_SLEEP",
            "android.permission.health.READ_WEIGHT",
            "android.permission.health.READ_MENSTRUATION",
            "android.permission.health.READ_HEART_RATE",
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

                Set<String> apps = new LinkedHashSet<>();

                // Sleep: sessions close together (woke up in the night) or written twice (two apps) are one
                // night. The longest one ending on a day is that night; shorter ones are naps.
                if (has(c, "READ_SLEEP")) {
                    List<SleepSessionRecord> all = readAll(hc, SleepSessionRecord.class, from.minusSeconds(86400), to);
                    all.sort(Comparator.comparing(SleepSessionRecord::getStartTime));
                    List<List<SleepSessionRecord>> groups = new ArrayList<>();
                    Instant groupEnd = null;
                    for (SleepSessionRecord r : all) {
                        if (!r.getEndTime().isAfter(r.getStartTime())) continue;
                        apps.add(appName(c, r));
                        if (groupEnd != null && !r.getStartTime().isAfter(groupEnd.plusSeconds(90 * 60))) {
                            groups.get(groups.size() - 1).add(r);
                            if (r.getEndTime().isAfter(groupEnd)) groupEnd = r.getEndTime();
                        } else {
                            List<SleepSessionRecord> g = new ArrayList<>();
                            g.add(r);
                            groups.add(g);
                            groupEnd = r.getEndTime();
                        }
                    }
                    for (List<SleepSessionRecord> g : groups) {
                        JSONObject n = night(c, hc, g, zone);
                        LocalDate wakeDay = LocalDate.parse(n.getString("day"));
                        n.remove("day");
                        int idx = (int) (today.toEpochDay() - wakeDay.toEpochDay());
                        if (idx < 0 || idx >= days) continue;
                        JSONObject day = byDay[idx];
                        JSONObject cur = day.optJSONObject("sleep");
                        long minutes = n.getLong("minutes");
                        if (cur == null || minutes > cur.optLong("minutes")) {
                            n.put("napMin", cur == null ? 0 : cur.optLong("napMin") + cur.optLong("asleep"));
                            day.put("sleep", n);
                        } else {
                            cur.put("napMin", cur.optLong("napMin") + n.optLong("asleep"));
                        }
                    }
                    // Heart rate only for each day's main night (keeps reading quick).
                    if (has(c, "READ_HEART_RATE")) {
                        for (int i = 0; i < Math.min(days, 14); i++) {
                            JSONObject n = byDay[i].optJSONObject("sleep");
                            if (n == null) continue;
                            Instant a = Instant.ofEpochMilli(n.getLong("startMs"));
                            Instant b = Instant.ofEpochMilli(n.getLong("endMs"));
                            long sum = 0, count = 0, min = Long.MAX_VALUE, max = 0;
                            for (HeartRateRecord h : readAll(hc, HeartRateRecord.class, a, b)) {
                                for (HeartRateRecord.HeartRateSample x : h.getSamples()) {
                                    if (x.getTime().isBefore(a) || x.getTime().isAfter(b)) continue;
                                    long bpm = x.getBeatsPerMinute();
                                    if (bpm < 25 || bpm > 220) continue;
                                    sum += bpm;
                                    count++;
                                    min = Math.min(min, bpm);
                                    max = Math.max(max, bpm);
                                }
                            }
                            if (count > 0) {
                                JSONObject hr = new JSONObject();
                                hr.put("avg", Math.round((double) sum / count));
                                hr.put("min", min);
                                hr.put("max", max);
                                n.put("hr", hr);
                            }
                        }
                    }
                }

                // Weight: the last reading of each day.
                if (has(c, "READ_WEIGHT")) {
                    List<WeightRecord> ws = readAll(hc, WeightRecord.class, from, to);
                    ws.sort(Comparator.comparing(WeightRecord::getTime));
                    for (WeightRecord w : ws) {
                        apps.add(appName(c, w));
                        LocalDate d = LocalDateTime.ofInstant(w.getTime(), zone).toLocalDate();
                        int idx = (int) (today.toEpochDay() - d.toEpochDay());
                        if (idx < 0 || idx >= days) continue;
                        byDay[idx].put("weightKg", Math.round(w.getWeight().getInGrams() / 100.0) / 10.0);
                    }
                }

                // Period days.
                if (has(c, "READ_MENSTRUATION")) {
                    for (MenstruationPeriodRecord p : readAll(hc, MenstruationPeriodRecord.class, from.minusSeconds(40L * 86400), to)) {
                        apps.add(appName(c, p));
                        LocalDate a = LocalDateTime.ofInstant(p.getStartTime(), zone).toLocalDate();
                        LocalDate b = LocalDateTime.ofInstant(p.getEndTime(), zone).toLocalDate();
                        for (LocalDate d = a; !d.isAfter(b); d = d.plusDays(1)) {
                            int idx = (int) (today.toEpochDay() - d.toEpochDay());
                            if (idx >= 0 && idx < days) byDay[idx].put("period", true);
                        }
                    }
                }

                out.put("ok", true);
                out.put("apps", new JSONArray(apps));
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

    /** Every record of a type in a range (all pages). */
    private static <T extends Record> List<T> readAll(HealthConnectManager hc, Class<T> type, Instant a, Instant b) throws Exception {
        List<T> out = new ArrayList<>();
        long token = -1;
        for (int page = 0; page < 50; page++) {
            ReadRecordsRequestUsingFilters.Builder<T> rb = new ReadRecordsRequestUsingFilters.Builder<>(type)
                    .setTimeRangeFilter(range(a, b))
                    .setPageSize(1000);
            if (token != -1) rb.setPageToken(token);
            ReadRecordsRequestUsingFilters<T> req = rb.build();
            ReadRecordsResponse<T> res = await((cb) -> hc.readRecords(req, CB, cb));
            if (res == null) break;
            out.addAll(res.getRecords());
            token = res.getNextPageToken();
            if (token == -1) break;
        }
        return out;
    }

    private static final Map<String, String> KNOWN = new HashMap<>();
    static {
        KNOWN.put("com.sec.android.app.shealth", "Samsung Health");
        KNOWN.put("com.huawei.health", "Huawei Health");
        KNOWN.put("nl.appyhapps.healthsync", "Health Sync");
        KNOWN.put("com.google.android.apps.fitness", "Google Fit");
        KNOWN.put("com.google.android.apps.healthdata", "Health Connect");
    }

    /** The app that wrote a record, by name. */
    private static String appName(Context c, Record r) {
        String pkg = r.getMetadata().getDataOrigin().getPackageName();
        if (pkg == null) return "?";
        String known = KNOWN.get(pkg);
        if (known != null) return known;
        try {
            PackageManager pm = c.getPackageManager();
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    /**
     * One night from its sessions. If two apps wrote the same night, the one that covers most of it
     * (preferring one with sleep stages) is used, so nothing is counted twice.
     * {bed, wake, minutes (in bed), asleep, awake, wakeups, stages:[[type, fromMin, min]], app, startMs, endMs, day}
     */
    private static JSONObject night(Context c, HealthConnectManager hc, List<SleepSessionRecord> g, ZoneId zone) throws Exception {
        Map<String, Long> cover = new HashMap<>();
        for (SleepSessionRecord r : g) {
            long m = java.time.Duration.between(r.getStartTime(), r.getEndTime()).toMinutes();
            if (!r.getStages().isEmpty()) m += 100000; // stages beat no stages
            cover.merge(appName(c, r), m, Long::sum);
        }
        String app = null;
        for (Map.Entry<String, Long> e : cover.entrySet()) if (app == null || e.getValue() > cover.get(app)) app = e.getKey();
        List<SleepSessionRecord> use = new ArrayList<>();
        for (SleepSessionRecord r : g) if (appName(c, r).equals(app)) use.add(r);

        Instant start = use.get(0).getStartTime();
        Instant end = use.get(0).getEndTime();
        for (SleepSessionRecord r : use) {
            if (r.getStartTime().isBefore(start)) start = r.getStartTime();
            if (r.getEndTime().isAfter(end)) end = r.getEndTime();
        }
        long total = java.time.Duration.between(start, end).toMinutes();
        JSONArray stages = new JSONArray();
        long awake = 0, asleepStaged = 0, covered = 0;
        int wakeups = 0;
        boolean slept = false, wasAwake = false;
        List<SleepSessionRecord.Stage> all = new ArrayList<>();
        for (SleepSessionRecord r : use) all.addAll(r.getStages());
        all.sort(Comparator.comparing(SleepSessionRecord.Stage::getStartTime));
        for (SleepSessionRecord.Stage st : all) {
            long from = java.time.Duration.between(start, st.getStartTime()).toMinutes();
            long len = java.time.Duration.between(st.getStartTime(), st.getEndTime()).toMinutes();
            if (len <= 0) continue;
            int type = st.getType();
            boolean isAwake = type == SleepSessionRecord.StageType.STAGE_TYPE_AWAKE
                    || type == SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_IN_BED
                    || type == SleepSessionRecord.StageType.STAGE_TYPE_AWAKE_OUT_OF_BED;
            JSONArray x = new JSONArray();
            x.put(type);
            x.put(from);
            x.put(len);
            stages.put(x);
            covered += len;
            if (isAwake) {
                awake += len;
                if (slept && !wasAwake) wakeups++;
            } else {
                asleepStaged += len;
                slept = true;
            }
            wasAwake = isAwake;
        }
        // Time between sessions (got up in the night) is awake too.
        long inSessions = 0;
        for (SleepSessionRecord r : use) inSessions += java.time.Duration.between(r.getStartTime(), r.getEndTime()).toMinutes();
        long gaps = Math.max(0, total - inSessions);
        if (use.size() > 1) wakeups += use.size() - 1;
        long asleep = covered > 0 ? asleepStaged : Math.max(0, inSessions - awake);
        if (wasAwake && wakeups > 0) wakeups--; // waking up at the end isn't waking in the night

        LocalDateTime s0 = LocalDateTime.ofInstant(start, zone);
        LocalDateTime e0 = LocalDateTime.ofInstant(end, zone);
        JSONObject n = new JSONObject();
        n.put("bed", s0.format(HM));
        n.put("wake", e0.format(HM));
        n.put("minutes", total);
        n.put("asleep", asleep);
        n.put("awake", awake + gaps);
        n.put("wakeups", wakeups);
        if (stages.length() > 0) n.put("stages", stages);
        n.put("app", app);
        n.put("startMs", start.toEpochMilli());
        n.put("endMs", end.toEpochMilli());
        n.put("day", e0.toLocalDate().toString());
        return n;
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
