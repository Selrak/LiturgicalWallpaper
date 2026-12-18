package fr.selrak.liturgicalwallpaper;

/** Pure decisions; a reminder must not reorder a present notification. */
final class NotificationPolicy {
    static final int APPEARANCE_VERSION=4;
    static final String PREFER_SMALL_ICON="android.app.preferSmallIcon";
    static final String SAMSUNG_SMALL_ICON="android.showSmallIcon";
    static boolean useSamsungHint(String manufacturer){
        return "samsung".equalsIgnoreCase(manufacturer);
    }
    static final String NATIVE="native", ADAPTIVE="adaptive", OPAQUE="opaque";
    static boolean validNeutralMode(String mode){
        return NATIVE.equals(mode)||ADAPTIVE.equals(mode)||OPAQUE.equals(mode);
    }
    static String defaultNeutralMode(String manufacturer){
        return NATIVE;
    }
    /** Choices saved before V0.12.7 were icon trials or the stripe: they return once to native, the disc carries the color. */
    static String storedNeutralMode(String mode,boolean chosenSinceDisc,String manufacturer){
        return chosenSinceDisc?migrateNeutralMode(mode,manufacturer):NATIVE;
    }
    static final int DISC_VERSION=6;
    static String migrateNeutralMode(String mode,String manufacturer){
        if("pure".equals(mode)||"band".equals(mode))return NATIVE;
        if("bitmap".equals(mode)||"shade".equals(mode))return ADAPTIVE;
        return validNeutralMode(mode)?mode:defaultNeutralMode(manufacturer);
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
    static boolean coloredBitmap(int color,String mode){
        return !NATIVE.equals(effectiveMode(color,mode));
    }
    static boolean adaptiveBitmap(int color,String mode){
        return ADAPTIVE.equals(effectiveMode(color,mode));
    }
    static int bitmapFill(int color){
        return neutralKind(color)>0?0xffffffff:0xff000000;
    }
    static int accent(int color,String mode){
        if(NATIVE.equals(effectiveMode(color,mode)))return color;
        return neutralKind(color)>0?0xffffffff:0xff000000;
    }
    /** The exact-color disc is a large icon, so its key is versioned separately from the small icon. */
    static String appearanceKey(int color,String mode,String letter,boolean cross,boolean disc){
        String key=appearanceKey(color,mode,letter,cross);
        return disc?DISC_VERSION+":disc:"+key+(letter.isEmpty()?"":":"+letter):key;
    }
    static String appearanceKey(int color,String mode,String letter,boolean cross){
        String effective=effectiveMode(color,mode);
        // Native pixels and publication logic are unchanged since v3.
        return (NATIVE.equals(effective)?3:APPEARANCE_VERSION)+":"+effective+":"+
            (letter.isEmpty()?(cross?"cross":"empty"):"letter");
    }
    static boolean shouldPost(String reason,boolean present,boolean sameContent,boolean sameAppearance){
        if("reminder".equals(reason))return !present;
        if("manual".equals(reason))return true;
        // Migrate only a still-present notification. Do not revive one deliberately dismissed.
        return !sameContent||(present&&!sameAppearance);
    }
}
