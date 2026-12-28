package fr.selrak.liturgicalwallpaper;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Backup archive (.zip): manifest with the saved preference files, the copied images and the guide captures.
 * A restore replaces everything, after a safety backup of the current state that can be restored the same way.
 * Device-bound state is never restored: personal wallpaper references and their images, widgets, scheduling.
 */
final class Backup {
    private Backup(){}
    static File safetyFile(Context c){return new File(new File(c.getFilesDir(),"safety"),"avant-restauration.zip");}
    private static File images(Context c){File d=new File(c.getFilesDir(),"images");d.mkdirs();return d;}

    // ---- export ----
    static void write(Context c,OutputStream raw,String appVersion) throws Exception {
        try(ZipOutputStream zip=new ZipOutputStream(new BufferedOutputStream(raw))){
            JSONObject prefs=new JSONObject();
            for(String name:BackupFormat.PREFS)prefs.put(name,dump(c.getSharedPreferences(name,Context.MODE_PRIVATE),name));
            JSONObject manifest=new JSONObject().put("format",BackupFormat.FORMAT).put("version",BackupFormat.VERSION)
                .put("app",appVersion).put("created",System.currentTimeMillis()).put("prefs",prefs);
            zip.putNextEntry(new ZipEntry(BackupFormat.MANIFEST));zip.write(manifest.toString().getBytes("UTF-8"));zip.closeEntry();
            // Only the images the library uses: personal references and orphans stay out.
            Set<String> used=ImageStorage.refs(library(c));
            for(String id:used){File f=new File(images(c),id);if(f.isFile())stored(zip,"images/"+id,f);}
            for(String g:new String[]{"guide-reference-home.jpg","guide-reference-lock.jpg"}){File f=new File(c.getFilesDir(),g);if(f.isFile())stored(zip,"guides/"+g,f);}
        }
    }
    static String library(Context c){SharedPreferences p=c.getSharedPreferences("library",Context.MODE_PRIVATE);return p.getString("v2",p.getString("v1","{}"));}
    // Images are already compressed: stored as is, CRC computed first.
    private static void stored(ZipOutputStream zip,String name,File f) throws IOException {
        java.util.zip.CRC32 crc=new java.util.zip.CRC32();byte[] buf=new byte[65536];int n;
        try(InputStream in=new FileInputStream(f)){while((n=in.read(buf))>0)crc.update(buf,0,n);}
        ZipEntry e=new ZipEntry(name);e.setMethod(ZipEntry.STORED);e.setSize(f.length());e.setCompressedSize(f.length());e.setCrc(crc.getValue());
        zip.putNextEntry(e);
        try(InputStream in=new FileInputStream(f)){while((n=in.read(buf))>0)zip.write(buf,0,n);}
        zip.closeEntry();
    }
    private static JSONObject dump(SharedPreferences p,String name) throws Exception {
        JSONObject out=new JSONObject();
        for(Map.Entry<String,?> e:p.getAll().entrySet()){
            if(!BackupFormat.savedKey(name,e.getKey()))continue;
            Object v=e.getValue();JSONObject t=new JSONObject();
            if(v instanceof String)t.put("t","s").put("v",v);
            else if(v instanceof Boolean)t.put("t","b").put("v",v);
            else if(v instanceof Integer)t.put("t","i").put("v",v);
            else if(v instanceof Long)t.put("t","l").put("v",v);
            else if(v instanceof Float)t.put("t","f").put("v",((Float)v).doubleValue());
            else if(v instanceof Set){JSONArray a=new JSONArray();for(Object o:(Set<?>)v)a.put(String.valueOf(o));t.put("t","ss").put("v",a);}
            else continue;
            out.put(e.getKey(),t);
        }
        return out;
    }

    // ---- restore ----
    /** Extracts and checks an archive into a staging directory; nothing of the current state is touched. */
    static File stage(Context c,InputStream raw) throws Exception {
        File dir=new File(c.getCacheDir(),"restore");deleteTree(dir);
        File imgs=new File(dir,"images"),guides=new File(dir,"guides");
        if(!imgs.mkdirs()||!guides.mkdirs())throw new IOException("Espace de travail indisponible");
        JSONObject manifest=null;long total=0;byte[] buf=new byte[65536];
        try(ZipInputStream zip=new ZipInputStream(new BufferedInputStream(raw))){
            ZipEntry e;
            while((e=zip.getNextEntry())!=null){
                BackupFormat.Kind k=e.isDirectory()?null:BackupFormat.kind(e.getName());
                if(k==null)continue;
                ByteArrayOutputStream mem=k==BackupFormat.Kind.MANIFEST?new ByteArrayOutputStream():null;
                File target=k==BackupFormat.Kind.IMAGE?new File(imgs,BackupFormat.fileName(e.getName())):k==BackupFormat.Kind.GUIDE?new File(guides,BackupFormat.fileName(e.getName())):null;
                long size=0;int n;
                try(OutputStream out=mem!=null?mem:new FileOutputStream(target)){
                    while((n=zip.read(buf))>0){
                        size+=n;total+=n;
                        if(size>BackupFormat.MAX_FILE||total>BackupFormat.MAX_TOTAL)throw new IOException("Sauvegarde trop volumineuse");
                        out.write(buf,0,n);
                    }
                }
                if(mem!=null)manifest=new JSONObject(mem.toString("UTF-8"));
            }
        }
        if(manifest==null||!BackupFormat.FORMAT.equals(manifest.optString("format")))throw new IOException("Ce fichier n’est pas une sauvegarde de Fond liturgique");
        if(manifest.optInt("version")>BackupFormat.VERSION)throw new IOException("Sauvegarde faite par une version plus récente de l’application");
        JSONObject prefs=manifest.optJSONObject("prefs");
        if(prefs==null)throw new IOException("Sauvegarde incomplète (réglages absents)");
        // The library must be readable, and every image it uses present and decodable.
        JSONObject lib=prefs.optJSONObject("library");
        String libJson=lib==null?null:lib.has("v2")?lib.getJSONObject("v2").optString("v"):lib.has("v1")?lib.getJSONObject("v1").optString("v"):null;
        if(libJson!=null){
            libJson=FramingData.library(libJson);
            lib.getJSONObject(lib.has("v2")?"v2":"v1").put("v",libJson);
            JSONObject l=new JSONObject(libJson);
            if(l.has("version")&&(l.optInt("version")<2||l.optInt("version")>4))throw new IOException("Format de bibliothèque inconnu");
            WallpaperStore check=WallpaperStore.forBackground(c);
            for(String id:ImageStorage.refs(libJson)){
                File f=new File(imgs,id);
                if(!f.isFile())throw new IOException("Sauvegarde incomplète : image manquante");
                try{check.decode(f,256).recycle();}catch(Exception|OutOfMemoryError err){throw new IOException("Image illisible dans la sauvegarde");}
            }
        }
        try(Writer w=new OutputStreamWriter(new FileOutputStream(new File(dir,BackupFormat.MANIFEST)),"UTF-8")){w.write(manifest.toString());}
        return dir;
    }
    /** Replaces the current state by a staged archive. Caller holds WallpaperStore.LOCK. */
    static void apply(Context c,File dir) throws Exception {
        JSONObject manifest;
        try(InputStream in=new FileInputStream(new File(dir,BackupFormat.MANIFEST))){ByteArrayOutputStream b=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))>0)b.write(buf,0,n);manifest=new JSONObject(b.toString("UTF-8"));}
        JSONObject prefs=manifest.getJSONObject("prefs");
        // Images: the archive's, plus those of this phone's personal references (never restored, never deleted).
        File imgs=images(c),staged=new File(dir,"images");
        Set<String> keep=new HashSet<>(ImageStorage.refs(c.getSharedPreferences("wallpaper",Context.MODE_PRIVATE).getString("state","{}")));
        File[] incoming=staged.listFiles();if(incoming==null)incoming=new File[0];
        for(File f:incoming){File to=new File(imgs,f.getName());if(keep.contains(f.getName())&&to.isFile()&&!ImageStorage.hash(to).equals(ImageStorage.hash(f)))throw new IOException("Une image de la sauvegarde aurait écrasé un fond personnel");}
        for(File f:incoming){keep.add(f.getName());File to=new File(imgs,f.getName());if(!f.renameTo(to)){File tmp=new File(imgs,f.getName()+".restore");try{copy(f,tmp);if(!tmp.renameTo(to))throw new IOException("Image non restaurée");}finally{tmp.delete();}}}
        for(String g:new String[]{"guide-reference-home.jpg","guide-reference-lock.jpg"}){
            File cur=new File(c.getFilesDir(),g),src=new File(new File(dir,"guides"),g);cur.delete();
            if(src.isFile()&&!src.renameTo(cur))copy(src,cur);
        }
        for(String name:BackupFormat.PREFS){
            SharedPreferences.Editor e=c.getSharedPreferences(name,Context.MODE_PRIVATE).edit().clear();
            JSONObject values=prefs.optJSONObject(name);
            if(values!=null)for(Iterator<String> it=values.keys();it.hasNext();){
                String k=it.next();if(!BackupFormat.savedKey(name,k))continue;JSONObject t=values.getJSONObject(k);
                switch(t.optString("t")){
                    case "s":e.putString(k,t.getString("v"));break;
                    case "b":e.putBoolean(k,t.getBoolean("v"));break;
                    case "i":e.putInt(k,t.getInt("v"));break;
                    case "l":e.putLong(k,t.getLong("v"));break;
                    case "f":e.putFloat(k,(float)t.getDouble("v"));break;
                    case "ss":{Set<String> s=new HashSet<>();JSONArray a=t.getJSONArray("v");for(int i=0;i<a.length();i++)s.add(a.getString(i));e.putStringSet(k,s);break;}
                    default:break;
                }
            }
            if(!e.commit())throw new IOException("Écriture des réglages impossible");
        }
        // Old images remain until all restored preferences have been committed.
        // Re-evaluate the live references (including personal) instead of deleting a shared file.
        Set<String> obsolete=new HashSet<>();for(File f:ImageStorage.files(imgs))obsolete.add(f.getName());
        ImageStorage.removeReleased(c,obsolete);ImageStorage.forgetMetadata(c);
        deleteTree(dir);
    }
    private static void copy(File from,File to) throws IOException {
        try(InputStream in=new FileInputStream(from);OutputStream out=new FileOutputStream(to)){byte[] buf=new byte[65536];int n;while((n=in.read(buf))>0)out.write(buf,0,n);}
    }
    static void deleteTree(File f){File[] k=f.listFiles();if(k!=null)for(File x:k)deleteTree(x);f.delete();}
    /** Writes the current state to the safety file (replacing the previous one only once complete). */
    static void writeSafety(Context c,String appVersion) throws Exception {
        File f=safetyFile(c),tmp=new File(f.getParentFile(),"avant-restauration.tmp");
        f.getParentFile().mkdirs();
        try(OutputStream out=new FileOutputStream(tmp)){write(c,out,appVersion);}
        if(!tmp.renameTo(f)){tmp.delete();throw new IOException("Sauvegarde de sécurité impossible");}
    }
}
