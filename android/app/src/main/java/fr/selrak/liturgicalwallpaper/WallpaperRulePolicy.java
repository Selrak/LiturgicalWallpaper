package fr.selrak.liturgicalwallpaper;

/** The native wallpaper plan distinguishes personal, image and missing-image rules.
 * Caption data is checked separately against the JSON record before any wallpaper write. */
final class WallpaperRulePolicy {
    static final String PIP="pip:v1", CAPTION="|caption:";
    private static final int MAX_BASE=512, MAX_CAPTION_RULE=4096;
    private WallpaperRulePolicy(){}
    static boolean valid(String rule,boolean restoring,boolean pip,boolean caption,boolean lock){
        if(rule==null||rule.isEmpty())return false;
        int split=rule.indexOf(CAPTION);
        if(caption!=(split>=0)||caption&&(!lock||restoring))return false;
        String base=split<0?rule:rule.substring(0,split);
        if(base.isEmpty()||base.length()>MAX_BASE||rule.length()>(caption?MAX_CAPTION_RULE:MAX_BASE))return false;
        if(caption&&split+CAPTION.length()==rule.length())return false;
        if(restoring)return !pip&&base.equals("personal");
        if(base.equals("personal"))return false;
        return pip?base.equals(PIP):!base.startsWith("pip:");
    }
    static String captionJson(String rule){return rule.substring(rule.indexOf(CAPTION)+CAPTION.length());}
}
