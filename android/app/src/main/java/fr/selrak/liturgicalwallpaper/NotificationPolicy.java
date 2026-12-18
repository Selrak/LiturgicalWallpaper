package fr.selrak.liturgicalwallpaper;

/** Pure decisions; a reminder must not reorder a present notification. */
final class NotificationPolicy {
    /** V0.12.8: two exclusive renderings only. disc = fixed app icon + exact-color disc; dynamic = changing launcher icon. */
    static final int APPEARANCE_VERSION=8;
    static final String DISC="disc", DYNAMIC="dynamic";
    static final String FIXED_ALIAS="MainActivity";
    static boolean validIconMode(String mode){return DISC.equals(mode)||DYNAMIC.equals(mode);}
    static String iconMode(String stored){return validIconMode(stored)?stored:DISC;}
    // Same palette as decoration() in model.js and android/generate-launcher-icons.py.
    private static final String[][] PALETTE={{"#f5f5f5","white"},{"#a82b32","red"},{"#287543","green"},{"#724095","purple"},
        {"#df9aae","rose"},{"#171717","black"},{"#e4be60","gold"},{"#59616d","neutral"}};
    static String colorName(String hex){
        String h=hex==null?"":hex.toLowerCase(java.util.Locale.ROOT);
        for(String[] entry:PALETTE)if(entry[0].equals(h))return entry[1];
        return "neutral";
    }
    static String mark(String letter,boolean cross){
        switch(letter==null?"":letter){
            case "S":return "solemnity";case "F":return "feast";case "f":return "feria";
            case "M":return "memorial";case "m":return "optional";case "D":return "sunday";
            default:return cross?"cross":"empty";
        }
    }
    /** Launcher alias to enable: the fixed icon, or the generated alias for this color and mark. */
    static String launcherAlias(String mode,boolean enabled,String bg,String letter,boolean cross){
        return enabled&&DYNAMIC.equals(mode)&&bg!=null?"Icon_"+colorName(bg)+"_"+mark(letter,cross):FIXED_ALIAS;
    }
    static String appearanceKey(String mode,String letter,boolean cross){
        return APPEARANCE_VERSION+":"+iconMode(mode)+":"+(letter.isEmpty()?(cross?"cross":"empty"):"letter");
    }
    static boolean shouldPost(String reason,boolean present,boolean sameContent,boolean sameAppearance){
        if("reminder".equals(reason))return !present;
        if("manual".equals(reason))return true;
        // Migrate only a still-present notification. Do not revive one deliberately dismissed.
        return !sameContent||(present&&!sameAppearance);
    }
}
