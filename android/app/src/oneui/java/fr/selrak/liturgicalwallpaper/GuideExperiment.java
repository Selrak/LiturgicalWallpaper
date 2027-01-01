package fr.selrak.liturgicalwallpaper;

import android.accessibilityservice.AccessibilityService;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.ComponentName;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/** Bound by Android until user revocation. Read only for a live editor request. */
public final class GuideExperiment extends AccessibilityService {
    private String target;
    private static final String SYSTEM = "com.android.systemui";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    // WebView bridge calls and the service serialize session changes on the main thread.
    private static volatile GuideExperiment service;
    private static Request request;

    private static final class Request {
        final WeakReference<WebView> owner;
        final boolean lock;
        final int id;
        boolean measuring;
        final long deadline = SystemClock.elapsedRealtime() + 60000;
        final Runnable timeout = this::expire;
        private void expire() {
            if (request != this) return;
            if (service == null) finish(null, "Activation non confirmée par Android. Relancez la mesure.");
            else if (!measuring) finish(null, "Délai écoulé avant la mesure. Relancez la mesure.");
            else finish(null, lock ? "Écran verrouillé non reconnu par Android." : "Page d’accueil non reconnue par Android.");
        }
        Request(WebView web, boolean lock, int id) {
            this.owner = new WeakReference<>(web);
            this.lock = lock;
            this.id = id;
        }
    }

    static void attach(AppActivity activity, WebView web) {
        web.addJavascriptInterface(new Object() {
            // The editor calls this only after a successful explicit measurement.
            // Two private slots, independent of guide profiles and their undo history.
            @JavascriptInterface public String last(String screen) {
                if (!"home".equals(screen) && !"lock".equals(screen)) return "";
                return activity.getSharedPreferences("one_ui_last", MODE_PRIVATE).getString(screen, "");
            }

            @JavascriptInterface public boolean remember(String screen, String json) {
                if (!"home".equals(screen) && !"lock".equals(screen)) return false;
                if (json == null || json.length() > 32768) return false;
                try {
                    JSONObject data = new JSONObject(json);
                    JSONArray regions = data.getJSONArray("regions");
                    if (regions.length() == 0 || regions.length() > 80) return false;
                    JSONArray clean = new JSONArray();
                    for (int i = 0; i < regions.length(); i++) {
                        JSONObject r = regions.getJSONObject(i);
                        double x = r.getDouble("x"), y = r.getDouble("y");
                        double w = r.getDouble("w"), h = r.getDouble("h");
                        if (!(x >= 0 && y >= 0 && w > 0 && h > 0 && x+w <= 1.000001 && y+h <= 1.000001)) return false;
                        clean.put(new JSONObject().put("x",x).put("y",y).put("w",w).put("h",h));
                    }
                    JSONObject stored = new JSONObject().put("width",data.getInt("width"))
                        .put("height",data.getInt("height")).put("regions",clean)
                        .put("hasNotifications",data.optBoolean("hasNotifications"))
                        .put("measuredAt",data.getLong("measuredAt"));
                    activity.getSharedPreferences("one_ui_last", MODE_PRIVATE).edit()
                        .putString(screen, stored.toString()).apply();
                    return true;
                } catch (org.json.JSONException e) {
                    return false;
                }
            }

            @JavascriptInterface public void forget(String screen) {
                if ("home".equals(screen) || "lock".equals(screen)) {
                    activity.getSharedPreferences("one_ui_last", MODE_PRIVATE).edit().remove(screen).apply();
                }
            }

            @JavascriptInterface public boolean connected() {
                return service != null;
            }

            // A downloaded APK cannot enable an accessibility service until the user lifts
            // Android's restriction from the application page.
            @JavascriptInterface public boolean restricted() {
                return service == null && mayBeRestricted(activity);
            }

            @JavascriptInterface public boolean openAppPage() {
                try {
                    activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            android.net.Uri.fromParts("package", activity.getPackageName(), null)));
                    return true;
                } catch (RuntimeException e) {
                    return false;
                }
            }

            @JavascriptInterface public void begin(String screen, int id) {
                if (!"home".equals(screen) && !"lock".equals(screen)) return;
                MAIN.post(() -> {
                    if (activity.isDestroyed() || activity.isFinishing()) return;
                    if (request != null) finish(null, "Lecture interrompue.");
                    request = new Request(web, "lock".equals(screen), id);
                    MAIN.postDelayed(request.timeout, 60000);
                    try {
                        if (service != null) {
                            service.prepare(false);
                            return;
                        }
                        openServiceSettings(activity);
                    } catch (RuntimeException e) {
                        finish(null, "Réglages d’accessibilité indisponibles.");
                    }
                });
            }

            @JavascriptInterface public void refresh(int id) {
                MAIN.post(() -> {
                    if (request == null || request.id != id || request.owner.get() != web) return;
                    if (service != null && !request.measuring) service.notifyReady();
                });
            }

            @JavascriptInterface public void measure(int id) {
                MAIN.post(() -> {
                    if (request == null || request.id != id || request.owner.get() != web) return;
                    if (service == null || SystemClock.elapsedRealtime() >= request.deadline) {
                        finish(null, "Service indisponible. Relancez la mesure.");
                        return;
                    }
                    if (request.measuring) return;
                    request.measuring = true;
                    // Returning to the previous task can bring back Samsung's app drawer.
                    // Send one Home action, only on the user's explicit home measurement.
                    if (!request.lock) {
                        boolean opened;
                        try {
                            opened = service.performGlobalAction(GLOBAL_ACTION_HOME);
                        } catch (RuntimeException unavailable) {
                            opened = false;
                        }
                        if (!opened) {
                            Toast.makeText(activity, "Faites le geste Accueil et restez 3 secondes sur la page souhaitée.",
                                    Toast.LENGTH_LONG).show();
                        }
                    }
                    MAIN.postDelayed(service.read, CHECK_MS);
                });
            }

            @JavascriptInterface public void cancel(int id) {
                MAIN.post(() -> {
                    if (request != null && request.id == id && request.owner.get() == web) {
                        finish(null, "Lecture annulée.");
                    }
                });
            }
        }, "OneUi");
        web.addOnAttachStateChangeListener(new android.view.View.OnAttachStateChangeListener() {
            @Override public void onViewAttachedToWindow(android.view.View view) {}
            @Override public void onViewDetachedFromWindow(android.view.View view) {
                if (request != null && request.owner.get() == web) finish(null, "Lecture interrompue.");
            }
        });
    }

    private static boolean mayBeRestricted(AppActivity activity) {
        if (android.os.Build.VERSION.SDK_INT < 33) return false;
        // Android hides the restriction itself from apps. Once connected, the service is known to be allowed.
        if (activity.getSharedPreferences("one_ui_last", MODE_PRIVATE).getBoolean("allowed", false)) return false;
        try {
            int source = activity.getPackageManager()
                    .getInstallSourceInfo(activity.getPackageName()).getPackageSource();
            return source == android.content.pm.PackageInstaller.PACKAGE_SOURCE_LOCAL_FILE
                    || source == android.content.pm.PackageInstaller.PACKAGE_SOURCE_DOWNLOADED_FILE;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private static void openServiceSettings(AppActivity activity) {
        String component = new ComponentName(activity, GuideExperiment.class).flattenToString();
        // AOSP Settings supports this optional destination. Vendors may only offer the list.
        Intent details = new Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS")
                .putExtra("android.intent.extra.COMPONENT_NAME", component);
        try {
            if (details.resolveActivity(activity.getPackageManager()) != null) {
                activity.startActivity(details);
                return;
            }
        } catch (android.content.ActivityNotFoundException | SecurityException ignored) {
            // Fall through to the public entry point.
        }
        Intent settings = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        if ("samsung".equalsIgnoreCase(android.os.Build.MANUFACTURER)) {
            // One UI may honour Settings' optional preference highlight on the first page.
            String key = ":settings:fragment_args_key";
            String installed = "accessibility_installed_services";
            Bundle arguments = new Bundle();
            arguments.putString(key, installed);
            settings.putExtra(key, installed);
            settings.putExtra(":settings:show_fragment_args", arguments);
            Toast.makeText(activity, "Applications installées → Repères One UI", Toast.LENGTH_LONG).show();
        }
        activity.startActivity(settings);
    }

    private static void finish(JSONObject result, String message) {
        Request r = request;
        request = null;
        if (service != null) {
            MAIN.removeCallbacks(service.read);
            service.readyAt = 0;
            service.readyWindow = -1;
            service.pauseEvents();
            service.target = null;
        }
        if (r == null) return;
        MAIN.removeCallbacks(r.timeout);
        WebView web = r.owner.get();
        if (web == null || !web.isAttachedToWindow()) return;
        String data = result == null ? "null" : result.toString();
        web.evaluateJavascript("window.onOneUiBounds && window.onOneUiBounds(" +
            r.id + "," + data + "," + JSONObject.quote(message) + ")", null);
    }

    @Override protected void onServiceConnected() {
        service = this;
        getSharedPreferences("one_ui_last", MODE_PRIVATE).edit().putBoolean("allowed", true).apply();
        if (request != null) prepare(true);
        else pauseEvents();
    }

    private void pauseEvents() {
        android.accessibilityservice.AccessibilityServiceInfo info = getServiceInfo();
        if (info == null) return;
        info.eventTypes = 0;
        setServiceInfo(info);
    }

    private void prepare(boolean fromSettings) {
        if (request == null || SystemClock.elapsedRealtime() >= request.deadline) {
            finish(null, "Relancez la mesure depuis l’éditeur.");
            return;
        }
        target = request.lock ? SYSTEM : homePackage();
        if (target == null) {
            finish(null, "Impossible d’identifier le lanceur par défaut.");
            return;
        }
        android.accessibilityservice.AccessibilityServiceInfo info = getServiceInfo();
        info.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED;
        info.packageNames = new String[]{target};
        setServiceInfo(info);
        if (fromSettings) Toast.makeText(this, "Revenez dans Fond liturgique et touchez Mesurer.", Toast.LENGTH_LONG).show();
        notifyReady();
    }

    private void notifyReady() {
        WebView web = request.owner.get();
        if (web == null || !web.isAttachedToWindow()) {
            finish(null, "Éditeur fermé.");
            return;
        }
        web.evaluateJavascript("window.onOneUiReady && window.onOneUiReady(" + request.id + ")", null);
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent ignored) {}
    @Override public void onInterrupt() {
        if (service == this) finish(null, "Lecture interrompue.");
    }
    @Override public boolean onUnbind(Intent intent) {
        if (service == this) {
            service = null;
            finish(null, "Service désactivé.");
        }
        return super.onUnbind(intent);
    }
    @Override public void onDestroy() {
        MAIN.removeCallbacks(read);
        if (service == this) {
            service = null;
            finish(null, "Service désactivé.");
        }
        super.onDestroy();
    }

    private String homePackage() {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        android.content.pm.ResolveInfo answer = getPackageManager().resolveActivity(home,
                android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
        if (answer == null || answer.activityInfo == null || "android".equals(answer.activityInfo.packageName)) return null;
        return answer.activityInfo.packageName;
    }

    private static final long CHECK_MS = 350;
    private static final long STABLE_MS = 1800;
    private int readyWindow = -1;
    private long readyAt;
    private final Runnable read = new Runnable() {
        @Override public void run() {
            if (service != GuideExperiment.this || request == null || !request.measuring) return;
            if (SystemClock.elapsedRealtime() >= request.deadline || request.owner.get() == null) {
                finish(null, "Délai écoulé.");
                return;
            }
            try {
                int window = readyWindowId(request.lock);
                if (window < 0) {
                    readyAt = 0;
                    readyWindow = -1;
                } else if (window != readyWindow || readyAt == 0) {
                    readyWindow = window;
                    readyAt = SystemClock.elapsedRealtime();
                } else if (SystemClock.elapsedRealtime() - readyAt >= STABLE_MS) {
                    JSONObject result = measure(request.lock);
                    finish(result, "");
                    return;
                }
                MAIN.postDelayed(this, CHECK_MS);
            } catch (Exception e) {
                finish(null, "One UI n’a pas fourni de géométrie exploitable.");
            }
        }
    };

    @SuppressWarnings("deprecation")
    private int readyWindowId(boolean lock) {
        if (!getSystemService(PowerManager.class).isInteractive()
                || getSystemService(KeyguardManager.class).isKeyguardLocked() != lock) return -1;
        AccessibilityNodeInfo active = getRootInActiveWindow();
        if (active == null || active.getPackageName() == null
                || !target.contentEquals(active.getPackageName())) return -1;
        return active.getWindowId();
    }

    @SuppressWarnings("deprecation")
    private JSONObject measure(boolean lock) throws Exception {
        android.util.DisplayMetrics metrics = new android.util.DisplayMetrics();
        getSystemService(android.view.WindowManager.class).getDefaultDisplay().getRealMetrics(metrics);
        int width = metrics.widthPixels, height = metrics.heightPixels;
        if (width <= 0 || height < width) throw new IllegalStateException();
        JSONArray boxes = new JSONArray();
        int remaining = 1200;
        for (AccessibilityWindowInfo window : getWindows()) {
            if (android.os.Build.VERSION.SDK_INT >= 30 && window.getDisplayId() != 0) continue;
            if (window.getType() != AccessibilityWindowInfo.TYPE_APPLICATION
                    && window.getType() != AccessibilityWindowInfo.TYPE_SYSTEM) continue;
            if (!lock && (!window.isActive() || window.getId() != readyWindow)) continue;
            AccessibilityNodeInfo root = window.getRoot();
            if (root == null || !target.equals(root.getPackageName())) continue;
            List<AccessibilityNodeInfo> nodes = new ArrayList<>();
            nodes.add(root);
            for (int i = 0; i < nodes.size() && remaining > 0; i++, remaining--) {
                AccessibilityNodeInfo node = nodes.get(i);
                if (node.isPassword() || !node.isVisibleToUser() || !target.equals(node.getPackageName())) continue;
                Rect b = new Rect();
                node.getBoundsInScreen(b);
                if (!b.intersect(0, 0, width, height)) continue;
                int count = node.getChildCount();
                // Use the resource name only for the notification stack. A status bar
                // icon should not extend the band all the way up to the clock.
                String resource = lock ? node.getViewIdResourceName() : null;
                boolean notification = resource != null && resource.contains("notification")
                        && b.top >= height * .06 && b.width() >= width * .25
                        && b.bottom <= height * .92 && b.height() <= height * .55;
                if (notification || node.isImportantForAccessibility() || node.isClickable() || count == 0) {
                    boxes.put(new JSONArray().put(b.left).put(b.top).put(b.right).put(b.bottom)
                        .put(notification).put(node.isClickable()));
                }
                if (notification) continue;
                for (int k = 0; k < count && nodes.size() < 1200; k++) {
                    AccessibilityNodeInfo child = node.getChild(k);
                    if (child != null) nodes.add(child);
                }
            }
        }
        return new JSONObject().put("width",width).put("height",height).put("boxes",boxes).put("measuredAt",System.currentTimeMillis());
    }
}
