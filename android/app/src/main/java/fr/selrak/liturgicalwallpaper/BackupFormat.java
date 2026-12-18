package fr.selrak.liturgicalwallpaper;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure rules of the backup archive (no Android dependency, tested on the JVM). */
final class BackupFormat {
    static final String FORMAT="fond-liturgique-sauvegarde";
    static final int VERSION=1;
    static final String MANIFEST="manifest.json";
    /** Preference files saved and replaced; device-bound state (personal wallpapers, widgets, scheduling) is not. */
    static final String[] PREFS={"library","rotation","framing_guides","liturgical_notification"};
    static final long MAX_FILE=60L*1024*1024, MAX_TOTAL=4L*1024*1024*1024;
    static final String UUID="[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
    private static final Pattern IMAGE=Pattern.compile("images/("+UUID+")");
    private static final Pattern GUIDE=Pattern.compile("guides/(guide-reference-(?:home|lock)\\.jpg)");
    private static final Pattern ID=Pattern.compile("\"id\"\\s*:\\s*\"("+UUID+")\"");
    enum Kind{MANIFEST,IMAGE,GUIDE}
    private BackupFormat(){}
    /** Accepted entry kind, or null: any other name (paths, traversal, directories) is ignored. */
    static Kind kind(String name){
        if(name==null)return null;
        if(name.equals(MANIFEST))return Kind.MANIFEST;
        if(IMAGE.matcher(name).matches())return Kind.IMAGE;
        if(GUIDE.matcher(name).matches())return Kind.GUIDE;
        return null;
    }
    /** File name inside the images or files directory for an accepted entry. */
    static String fileName(String name){
        Matcher m=IMAGE.matcher(name);if(m.matches())return m.group(1);
        m=GUIDE.matcher(name);if(m.matches())return m.group(1);
        throw new IllegalArgumentException("Entrée refusée");
    }
    /** Every image identifier referenced by a JSON text (library or personal state). */
    static Set<String> imageIds(String json){
        Set<String> out=new LinkedHashSet<>();
        if(json==null)return out;
        Matcher m=ID.matcher(json);while(m.find())out.add(m.group(1));
        return out;
    }
    /** Notification: only the user's choices; publication state (last, payload, visual, appearance) stays local. */
    static boolean savedKey(String prefs,String key){
        if(!"liturgical_notification".equals(prefs))return true;
        return key.equals("enabled")||key.equals("importance")||key.equals("reminder")||key.equals("iconMode")||key.equals("emptyCross");
    }
    static boolean guideFile(String name){return name!=null&&name.matches("guide-reference-(?:home|lock)\\.jpg");}
}
