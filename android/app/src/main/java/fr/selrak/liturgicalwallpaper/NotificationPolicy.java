package fr.selrak.liturgicalwallpaper;

/** Pure decisions; a reminder must not reorder a present notification. */
final class NotificationPolicy {
    static final int APPEARANCE_VERSION=2;
    static final String PREFER_SMALL_ICON="android.app.preferSmallIcon";
    static final String SAMSUNG_SMALL_ICON="android.showSmallIcon";
    static boolean useSamsungHint(String manufacturer){
        return "samsung".equalsIgnoreCase(manufacturer);
    }
    static final String NATIVE="native", PURE="pure", BITMAP="bitmap";
    static boolean validNeutralMode(String mode){
        return NATIVE.equals(mode)||PURE.equals(mode)||BITMAP.equals(mode);
    }
    static String defaultNeutralMode(String manufacturer){
        return useSamsungHint(manufacturer)?BITMAP:NATIVE;
    }
    // Only the two explicit liturgical palette colors, not the gray for an unknown color.
    static int neutralKind(int color){
        if(color==0xfff5f5f5||color==0xffffffff)return 1;
        if(color==0xff171717||color==0xff000000)return -1;
        return 0;
    }
    static String effectiveMode(int color,String mode){
        return neutralKind(color)!=0&&validNeutralMode(mode)?mode:NATIVE;
    }
    static int accent(int color,String mode){
        if(NATIVE.equals(effectiveMode(color,mode)))return color;
        return neutralKind(color)>0?0xffffffff:0xff000000;
    }
    static String appearanceKey(int color,String mode,String letter,boolean cross){
        return APPEARANCE_VERSION+":"+effectiveMode(color,mode)+":"+
            (letter.isEmpty()?(cross?"cross":"empty"):"letter");
    }
    static boolean shouldPost(String reason,boolean present,boolean sameContent,boolean sameAppearance){
        if("reminder".equals(reason))return !present;
        if("manual".equals(reason))return true;
        // Migrate only a still-present notification. Do not revive one deliberately dismissed.
        return !sameContent||(present&&!sameAppearance);
    }
}
