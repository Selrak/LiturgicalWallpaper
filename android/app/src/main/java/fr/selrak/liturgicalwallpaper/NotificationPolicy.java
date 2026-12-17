package fr.selrak.liturgicalwallpaper;

/** Pure decisions; a reminder must not reorder a present notification. */
final class NotificationPolicy {
    static final int APPEARANCE_VERSION=1;
    static final String PREFER_SMALL_ICON="android.app.preferSmallIcon";
    static final String SAMSUNG_SMALL_ICON="android.showSmallIcon";
    static boolean useSamsungHint(String manufacturer){
        return "samsung".equalsIgnoreCase(manufacturer);
    }
    static boolean shouldPost(String reason,boolean present,boolean sameContent,boolean sameAppearance){
        if("reminder".equals(reason))return !present;
        if("manual".equals(reason))return true;
        // Migrate only a still-present notification. Do not revive one deliberately dismissed.
        return !sameContent||(present&&!sameAppearance);
    }
}
