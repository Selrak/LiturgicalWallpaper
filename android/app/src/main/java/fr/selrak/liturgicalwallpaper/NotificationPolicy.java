package fr.selrak.liturgicalwallpaper;

/** Pure publication decision; a reminder must not reorder a present notification. */
final class NotificationPolicy {
    static boolean shouldPost(String reason,boolean present,boolean sameContent){
        if("reminder".equals(reason))return !present;
        if("manual".equals(reason))return true;
        return !sameContent;
    }
}
