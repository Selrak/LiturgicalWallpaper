package fr.selrak.liturgicalwallpaper;

import android.accessibilityservice.AccessibilityService;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Rect;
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

/** Test APK only. The settings toggle and an outstanding editor request are both required. */
public final class GuideExperiment extends AccessibilityService {
    private String target;
    private static final String SYSTEM = "com.android.systemui";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    // WebView bridge calls and the service serialize session changes on the main thread.
    private static GuideExperiment service;
    private static Request request;

    private static final class Request {
        final WeakReference<WebView> owner;
        final boolean lock;
        final int id;
        final long deadline = SystemClock.elapsedRealtime() + 60000;
        final Runnable timeout = () -> {
            if (request == this) finish(null, "Délai écoulé. Vérifiez l’activation et l’écran choisi.");
        };
        Request(WebView web, boolean lock, int id) {
            this.owner = new WeakReference<>(web);
            this.lock = lock;
            this.id = id;
        }
    }

    static void attach(AppActivity activity, WebView web) {
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void begin(String screen, int id) {
                if (!"home".equals(screen) && !"lock".equals(screen)) return;
                MAIN.post(() -> {
                    if (activity.isDestroyed() || activity.isFinishing()) return;
                    if (request != null) finish(null, "Lecture interrompue.");
                    request = new Request(web, "lock".equals(screen), id);
                    MAIN.postDelayed(request.timeout, 60000);
                    try {
                        activity.startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                    } catch (RuntimeException e) {
                        finish(null, "Réglages d’accessibilité indisponibles.");
                    }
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

    private static void finish(JSONObject result, String message) {
        Request r = request;
        request = null;
        if (service != null) {
            MAIN.removeCallbacks(service.read);
            service.disableSelf();
            service = null;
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
        if (request == null || SystemClock.elapsedRealtime() >= request.deadline) {
            finish(null, "Relancez Détecter depuis l’éditeur.");
            return;
        }
        target = request.lock ? SYSTEM : homePackage();
        if (target == null) {
            finish(null, "Impossible d’identifier le lanceur par défaut.");
            return;
        }
        android.accessibilityservice.AccessibilityServiceInfo info = getServiceInfo();
        info.packageNames = new String[]{target};
        setServiceInfo(info);
        String step = request.lock ? "Verrouillez puis affichez l’écran verrouillé." :
            "Affichez votre page d’accueil.";
        Toast.makeText(this, step, Toast.LENGTH_LONG).show();
        MAIN.postDelayed(read, 1000);
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent ignored) {}
    @Override public void onInterrupt() {
        if (service == this) finish(null, "Lecture interrompue.");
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

    private long readyAt;
    private final Runnable read = new Runnable() {
        @Override public void run() {
            if (service != GuideExperiment.this || request == null) return;
            if (SystemClock.elapsedRealtime() >= request.deadline || request.owner.get() == null) {
                finish(null, "Délai écoulé.");
                return;
            }
            try {
                if (!ready(request.lock)) {
                    readyAt = 0;
                } else if (readyAt == 0) {
                    readyAt = SystemClock.elapsedRealtime();
                } else if (SystemClock.elapsedRealtime() - readyAt >= 1800) {
                    JSONObject result = measure(request.lock);
                    finish(result, "");
                    return;
                }
                MAIN.postDelayed(this, 350);
            } catch (Exception e) {
                finish(null, "One UI n’a pas fourni de géométrie exploitable.");
            }
        }
    };

    @SuppressWarnings("deprecation")
    private boolean ready(boolean lock) {
        if (!getSystemService(PowerManager.class).isInteractive()
                || getSystemService(KeyguardManager.class).isKeyguardLocked() != lock) return false;
        AccessibilityNodeInfo active = getRootInActiveWindow();
        return active != null && target.contentEquals(
            active.getPackageName() == null ? "" : active.getPackageName());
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
            if (!lock && !window.isActive()) continue;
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
        return new JSONObject().put("width",width).put("height",height).put("boxes",boxes);
    }
}
