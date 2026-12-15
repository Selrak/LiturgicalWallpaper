# Test LockStar 0.1.0
Standalone application fr.selrak.lockstarprobe; never changes the wallpaper or the main application. Standard AppWidgetProvider with RemoteViews, transparent single TextView, resizable, home_screen|keyguard, no periodic widget update or runtime permissions. User adds it via LockStar. Style: 11–20 sp, sans-serif normal/medium/bold, white/black; default 14 sp medium white. The fixed sample title is deliberately NOT a calendar computation. A one-shot non-persisted JobScheduler job changes it after a minimum of 60 seconds with 90-second deadline (Android may defer beyond this, notably Doze). Diagnostic records the execution timestamp, whether device was locked, whether screen was interactive and the number of widget IDs targeted; does not certify rendering by the host. Cancel the job on widget removal; no polling, wake lock, exact alarm, accessibility, network, boot receiver or exemption from battery optimization. No click action on widget.
 
## Physical test
1. Add widget from LockStar, place under the date, resize and save. Compare font and baseline to native date.
2. Set LockStar transparency so text remains fully opaque; background comes from the widget and is transparent. Check actual lock screen, not just editor.
3. Compare 12/14/16 sp, normal/medium/bold. Try the long title.
4. Launch test from app with widget already bound, lock immediately, observe after roughly two minutes without unlocking/opening app. If unchanged, observe again after five minutes. Screenshot and then open app for diagnostic. Delay is not exact. A job that ran while locked but text does not change points to host caching; a job that did not run points to scheduling.
5. Remove experimental widget and uninstall only Test LockStar when done.

Build: bash widget-probe/build.sh (requires project signing config). CI uses same compile-only step and isolated pinned signature. Main app unchanged. Sources: https://developer.android.com/reference/android/appwidget/AppWidgetProviderInfo ; https://developer.android.com/reference/android/app/job/JobInfo.Builder .
