package fr.selrak.liturgicalwallpaper;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.*;
import java.util.Iterator;
import java.io.IOException;

/** Additive framing migration. Never deletes an association, entry, reference or existing field. */
final class FramingData {
    private FramingData(){}
    static double number(JSONObject o,String key)throws Exception {
        Object v=o.get(key);
        if(!(v instanceof Number)||!Double.isFinite(((Number)v).doubleValue()))throw new IOException("Coordonnée invalide : "+key);
        return ((Number)v).doubleValue();
    }
    static void complete(JSONObject frame)throws Exception {
        double x=number(frame,"x"),y=number(frame,"y"),z=number(frame,"z");
        if(Math.abs(x)>10||Math.abs(y)>10||z<.000001||z>4)throw new IOException("Cadrage invalide");
        if(!frame.has("crop"))frame.put("crop",new JSONObject().put("left",0).put("top",0).put("right",1).put("bottom",1));
        JSONObject c=frame.getJSONObject("crop");
        double l=number(c,"left"),t=number(c,"top"),r=number(c,"right"),b=number(c,"bottom");
        if(l<0||t<0||r>1||b>1||!(l<r)||!(t<b))throw new IOException("Rognage invalide");
        if(!frame.has("fillColor"))frame.put("fillColor","#000000");
        Object color=frame.get("fillColor");
        if(!(color instanceof String)||!((String)color).matches("#[0-9a-fA-F]{6}"))throw new IOException("Remplissage invalide");
    }
    private static void id(JSONObject o)throws Exception {
        if(!o.getString("id").matches(BackupFormat.UUID))throw new IOException("Référence image invalide");
    }
    static String library(String raw)throws Exception {
        JSONObject root=new JSONObject(raw);
        int version=root.optInt("version",1);
        if(version<1||version>4)throw new IOException("Version de bibliothèque inconnue");
        JSONObject associations=root.has("version")?root.getJSONObject("associations"):root;
        for(Iterator<String> it=associations.keys();it.hasNext();){
            String key=it.next();
            if(!key.matches("(home|lock|both)\\|(day|period|season):[A-Za-z0-9_]+"))throw new IOException("Association invalide : "+key);
            JSONObject album=associations.getJSONObject(key);
            if(!album.has("photos")){
                if(version==4)throw new IOException("Album invalide");
                id(album);complete(album);continue;
            }
            JSONArray photos=album.getJSONArray("photos");
            java.util.HashSet<String> pids=new java.util.HashSet<>();
            if(version==4){
                if(photos.length()==0||photos.length()>300||
                   !album.getString("mode").matches("fixed|occurrence|daily|hours")||
                   !album.getString("order").matches("sequential|random")||
                   !String.valueOf(album.getInt("hours")).matches("1|2|3|4|6|8|12"))throw new IOException("Réglages d’album invalides");
                if(key.startsWith("both|")&&(associations.has("home|"+key.substring(5))||associations.has("lock|"+key.substring(5))))throw new IOException("Association liée contradictoire");
            }
            for(int i=0;i<photos.length();i++){
                JSONObject p=photos.getJSONObject(i);id(p);
                if(version==4&&(!p.getString("pid").matches("[A-Za-z0-9_-]{1,40}")||!pids.add(p.getString("pid"))))throw new IOException("Identifiant de photo invalide");
                if(key.startsWith("both|")&&version==4){
                    complete(p.getJSONObject("home"));complete(p.getJSONObject("lock"));
                }else complete(p);
            }
            if(version==4&&album.has("fixed")&&!pids.contains(album.getString("fixed")))throw new IOException("Photo fixe invalide");
        }
        // Avoid gratuitous preference writes and preserve the original serialization when unchanged.
        String result=root.toString();
        return new JSONObject(raw).toString().equals(result)?raw:result;
    }
    static String personal(String raw)throws Exception {
        JSONObject root=new JSONObject(raw);
        for(String screen:new String[]{"home","lock"}){
            JSONObject e=root.optJSONObject(screen);if(e==null||!e.has("record")||e.isNull("record"))continue;
            JSONObject r=e.getJSONObject("record");if(r.optBoolean("raw"))continue;
            id(r);complete(r);
        }
        String result=root.toString();return new JSONObject(raw).toString().equals(result)?raw:result;
    }
    /** Caller holds the common lock. Parse/validate both documents BEFORE writing either;
     * independent additive commits are safe to retry after an interruption. No file cleanup. */
    static String migrateStored(Context c)throws Exception {
        synchronized(WallpaperStore.LOCK){
            SharedPreferences l=c.getSharedPreferences("library",Context.MODE_PRIVATE),p=c.getSharedPreferences("wallpaper",Context.MODE_PRIVATE);
            String old=l.getString("v2",l.getString("v1","{}")),oldPersonal=p.getString("state","{}");
            String next=library(old),nextPersonal=personal(oldPersonal);
            if(!old.equals(next)&&!l.edit().putString("v2",next).commit())throw new IOException("Migration bibliothèque refusée");
            if(!oldPersonal.equals(nextPersonal)&&!p.edit().putString("state",nextPersonal).commit())throw new IOException("Migration des références personnelles refusée");
            return next;
        }
    }
}
