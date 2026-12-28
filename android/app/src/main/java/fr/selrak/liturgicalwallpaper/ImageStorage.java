package fr.selrak.liturgicalwallpaper;

import android.app.usage.StorageStats;
import android.app.usage.StorageStatsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.os.Process;
import android.os.storage.StorageManager;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.security.MessageDigest;
import java.util.*;

/** Private copies, staged imports, and storage maintenance. All mutations hold WallpaperStore.LOCK. */
final class ImageStorage {
    private static final long MAX_PIXELS=32_000_000L;
    private static final long REENCODE_BYTES=1_000_000L;
    private static final Set<File> ACTIVE_SESSIONS=new HashSet<>();
    private final Context c;
    private final File images,session;
    private final int sw,sh;
    private final WallpaperStore store;
    private final Map<String,File> planned=new LinkedHashMap<>();
    private final Map<String,String> plannedHashes=new HashMap<>();
    private final Map<String,Double> plannedZooms=new HashMap<>();
    ImageStorage(Context context,WallpaperStore store,int w,int h){
        c=context.getApplicationContext();this.store=store;sw=w;sh=h;
        images=new File(c.getFilesDir(),"images");
        File pending=new File(c.getFilesDir(),"pending-images");pending.mkdirs();
        synchronized(WallpaperStore.LOCK){
            File[] old=pending.listFiles();if(old!=null)for(File f:old)if(!ACTIVE_SESSIONS.contains(f)){
                Set<String> abandoned=new HashSet<>();for(File file:files(f))abandoned.add(file.getName());
                // A crash between publishing the copy and saving its association: only remove if still unreferenced.
                removeReleased(c,abandoned);Backup.deleteTree(f);
            }
            File[] captures=c.getFilesDir().listFiles(f->f.isFile()&&f.getName().endsWith(".capture")&&validId(f.getName().substring(0,f.getName().length()-8)));if(captures!=null)for(File f:captures)f.delete();
            session=new File(pending,UUID.randomUUID().toString());session.mkdirs();ACTIVE_SESSIONS.add(session);
        }
    }
    void close(){synchronized(WallpaperStore.LOCK){
        Set<String> abandoned=new HashSet<>();for(File f:files(session))abandoned.add(f.getName());
        removeReleased(c,abandoned);Backup.deleteTree(session);ACTIVE_SESSIONS.remove(session);
    }}
    private static boolean validId(String id){return id!=null&&id.matches(BackupFormat.UUID);}
    private File staged(String id)throws IOException{if(!validId(id))throw new IOException("Identifiant image invalide");return new File(session,id);}
    File preview(String id)throws IOException{File f=staged(id);return f.isFile()?f:store.imageFile(id);}
    boolean isStaged(String id){try{return staged(id).isFile();}catch(IOException e){return false;}}
    void discard(String id){try{staged(id).delete();}catch(IOException ignored){}}
    String stage(InputStream in)throws Exception{
        String id=UUID.randomUUID().toString();File f=staged(id);
        try{WallpaperStore.writeImage(in,f);store.decode(f,512).recycle();return id;}
        catch(Exception|OutOfMemoryError e){f.delete();throw e;}
    }
    static String library(Context c){return Backup.library(c);}
    static String personal(Context c){return c.getSharedPreferences("wallpaper",Context.MODE_PRIVATE).getString("state","{}");}
    /** Fail closed on malformed persisted JSON: never infer that files are unreferenced. */
    static Set<String> refs(String json)throws Exception{
        Set<String> out=new HashSet<>();collect(new JSONObject(json),out);return out;
    }
    private static void collect(Object node,Set<String> out)throws Exception{
        if(node instanceof JSONObject){JSONObject q=(JSONObject)node;
            String id=q.optString("id","");if(validId(id))out.add(id);
            for(Iterator<String> it=q.keys();it.hasNext();)collect(q.get(it.next()),out);
        }else if(node instanceof JSONArray){JSONArray a=(JSONArray)node;for(int i=0;i<a.length();i++)collect(a.get(i),out);}
    }
    static File[] files(File dir){File[] fs=dir.listFiles(f->f.isFile()&&validId(f.getName()));return fs==null?new File[0]:fs;}
    static void removeReleased(Context c,Set<String> candidates){
        if(candidates.isEmpty())return;
        try{
            Set<String> removable=StoragePolicy.removable(candidates,refs(library(c)),refs(personal(c)));
            File dir=new File(c.getFilesDir(),"images");SharedPreferences.Editor meta=metadata(c).edit();
            for(String id:removable)if(validId(id)){File f=new File(dir,id);if(!f.exists()||f.delete())meta.remove(id);}
            meta.apply();
        }catch(Exception ignored){/* no deletion on malformed state */}
    }
    private static SharedPreferences metadata(Context c){return c.getSharedPreferences("image_storage",Context.MODE_PRIVATE);}
    static void forgetMetadata(Context c){metadata(c).edit().clear().commit();}
    boolean optimizeNew(){return c.getSharedPreferences("app",Context.MODE_PRIVATE).getBoolean("optimize_images",true);}
    boolean setOptimizeNew(boolean enabled){return c.getSharedPreferences("app",Context.MODE_PRIVATE).edit().putBoolean("optimize_images",enabled).commit();}
    static String hash(File f)throws Exception{
        MessageDigest d=MessageDigest.getInstance("SHA-256");byte[] b=new byte[65536];int n;
        try(InputStream in=new FileInputStream(f)){while((n=in.read(b))>0)d.update(b,0,n);}
        StringBuilder s=new StringBuilder();for(byte x:d.digest())s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();
    }
    static int[] dimensions(File f){
        BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;BitmapFactory.decodeFile(f.getPath(),o);return new int[]{o.outWidth,o.outHeight};
    }
    private static final class Skip extends RuntimeException {}
    /** Keeps the whole composition. Decode at the requested size (EXIF respected); no upscale or crop. */
    private File optimized(File src,File dst,double zoom,boolean alreadyOptimized)throws Exception{
        dst.delete();Bitmap b=null;
        try{
            b=ImageDecoder.decodeBitmap(ImageDecoder.createSource(src),(decoder,info,source)->{
                int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                double scale=StoragePolicy.scale(w,h,sw,sh,zoom);
                if(info.isAnimated()||(scale>=0.999&&(src.length()<REENCODE_BYTES||alreadyOptimized)))throw new Skip();
                int tw=Math.min(w,Math.max(1,(int)Math.ceil(w*scale))),th=Math.min(h,Math.max(1,(int)Math.ceil(h*scale)));
                Runtime rt=Runtime.getRuntime();long free=rt.maxMemory()-(rt.totalMemory()-rt.freeMemory());
                if((long)tw*th>Math.min(MAX_PIXELS,free/8))throw new Skip(); // don't trade quality for a memory limit
                decoder.setTargetSize(tw,th);decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
            try(FileOutputStream out=new FileOutputStream(dst)){
                if(!b.compress(b.hasAlpha()?Bitmap.CompressFormat.PNG:Bitmap.CompressFormat.JPEG,94,out))throw new IOException("Compression impossible");
                out.getFD().sync();
            }
            if(!StoragePolicy.worthwhile(src.length(),dst.length())){dst.delete();return null;}
            store.decode(dst,256).recycle();return dst;
        }catch(Skip ex){dst.delete();return null;}
        catch(Exception|OutOfMemoryError ex){dst.delete();return null;} // import still works with the intact original
        finally{if(b!=null)b.recycle();}
    }
    private static Map<String,Double> zooms(JSONObject lib)throws Exception{
        Map<String,Double> out=new LinkedHashMap<>();
        JSONObject a=lib.getJSONObject("associations");
        for(Iterator<String> it=a.keys();it.hasNext();){
            String key=it.next();JSONArray ps=a.getJSONObject(key).getJSONArray("photos");
            for(int i=0;i<ps.length();i++){
                JSONObject p=ps.getJSONObject(i);String id=p.getString("id");
                double z=key.startsWith("both|")?Math.max(p.getJSONObject("lock").getDouble("z"),p.getJSONObject("home").getDouble("z")):p.getDouble("z");
                if(!validId(id)||!Double.isFinite(z)||z<=0||z>4)throw new IOException("Cadrage invalide");
                out.merge(id,z,Math::max);
            }
        }
        return out;
    }
    private static void remap(JSONObject lib,Map<String,String> replacements)throws Exception{
        JSONObject a=lib.getJSONObject("associations");
        for(Iterator<String> it=a.keys();it.hasNext();){JSONArray ps=a.getJSONObject(it.next()).getJSONArray("photos");
            for(int i=0;i<ps.length();i++){JSONObject p=ps.getJSONObject(i);String id=p.getString("id");if(replacements.containsKey(id))p.put("id",replacements.get(id));}}
    }
    /** Exact duplicate, or a verified copy of the same original with at least the required resolution. */
    private String equivalent(File src,File candidate,String sourceHash,String candidateHash,boolean full)throws Exception{
        int[] needed=dimensions(candidate);
        for(File f:files(images)){
            if(f.length()==candidate.length()&&candidateHash.equals(hash(f)))return f.getName();
            if(src.length()==f.length()&&sourceHash.equals(hash(f)))return f.getName();
            if(full||needed[0]<=0||needed[1]<=0)continue;
            String meta=metadata(c).getString(f.getName(),"");
            if(!meta.startsWith(sourceHash+":"))continue;
            int[] size=dimensions(f);
            if(Math.min(size[0],size[1])>=Math.min(needed[0],needed[1])&&Math.max(size[0],size[1])>=Math.max(needed[0],needed[1])&&meta.equals(sourceHash+":"+hash(f)))return f.getName();
        }
        return null;
    }
    private String promote(String id,double zoom,boolean full,Set<String> promoted)throws Exception{
        File src=staged(id);if(!src.isFile())throw new IOException("Import temporaire absent");
        File temp=new File(session,id+".optimized"),candidate=full?null:optimized(src,temp,zoom,false);
        try{
            File selected=candidate==null?src:candidate;String sourceHash=hash(src),candidateHash=selected==src?sourceHash:hash(selected);
            String existing=equivalent(src,selected,sourceHash,candidateHash,full);
            if(existing!=null)return existing;
            File dest=store.imageFile(id);
            if(dest.exists())throw new IOException("Identifiant déjà utilisé");
            // Keep the staging original until the preference transaction succeeds.
            File tmp=new File(session,id+".publish");
            try{copy(selected,tmp);if(!tmp.renameTo(dest))throw new IOException("Écriture de l’image impossible");}
            finally{tmp.delete();}
            promoted.add(id);metadata(c).edit().putString(id,sourceHash+":"+candidateHash).commit();return id;
        }finally{temp.delete();}
    }
    private static void copy(File src,File dst)throws IOException{
        try(InputStream in=new FileInputStream(src);FileOutputStream out=new FileOutputStream(dst)){
            byte[] b=new byte[65536];int n;while((n=in.read(b))>0)out.write(b,0,n);out.getFD().sync();
        }
    }
    String saveImport(String json,boolean full)throws Exception{
        JSONObject lib=new JSONObject(FramingData.library(json));Map<String,Double> z=zooms(lib);Map<String,String> replacements=new HashMap<>();Set<String> promoted=new HashSet<>();
        Set<String> old=refs(library(c));boolean committed=false;
        try{
            for(Map.Entry<String,Double> e:z.entrySet())if(isStaged(e.getKey()))replacements.put(e.getKey(),promote(e.getKey(),e.getValue(),full,promoted));
            if(replacements.isEmpty())throw new IOException("Aucune image à importer");
            remap(lib,replacements);
            if(!c.getSharedPreferences("library",Context.MODE_PRIVATE).edit().putString("v2",lib.toString()).commit())throw new IOException("Écriture refusée");
            committed=true;for(String id:replacements.keySet())discard(id);old.removeAll(refs(lib.toString()));removeReleased(c,old);
            return lib.toString();
        }finally{if(!committed)removeReleased(c,promoted);}
    }
    interface PersonalSaver{boolean save(String json)throws Exception;}
    boolean savePersonalImport(String json,PersonalSaver saver)throws Exception{
        JSONObject r=new JSONObject(json);String id=r.getString("id");
        if(!isStaged(id))return saver.save(json);
        Set<String> promoted=new HashSet<>();boolean ok=false;
        try{r.put("id",promote(id,r.getDouble("z"),true,promoted));ok=saver.save(r.toString());if(ok)discard(id);return ok;}
        finally{if(!ok)removeReleased(c,promoted);}
    }
    private static long size(File f){
        if(f.isFile())return f.length();File[] fs=f.listFiles();long total=0;if(fs!=null)for(File child:fs)total+=size(child);return total;
    }
    private static JSONObject bucket(int count,long bytes)throws Exception{return new JSONObject().put("count",count).put("bytes",bytes);}
    JSONObject stats()throws Exception{
        Set<String> lit=refs(library(c)),personal=refs(personal(c));long lb=0,pb=0,ob=0,sb=0;int lc=0,pc=0,oc=0,sc=0;
        List<File> fs=new ArrayList<>(Arrays.asList(files(images)));fs.sort(Comparator.comparingLong(File::length).reversed());
        JSONArray rows=new JSONArray();long duplicates=0;int duplicateCount=0;Map<Long,Set<String>> seen=new HashMap<>();
        Map<String,Integer> counts=new HashMap<>();for(File f:fs)if(lit.contains(f.getName())&&!personal.contains(f.getName()))counts.merge(""+f.length(),1,Integer::sum);
        for(File f:fs){
            String id=f.getName();boolean l=lit.contains(id),p=personal.contains(id);long n=f.length();
            if(l&&p){sb+=n;sc++;}else if(l){lb+=n;lc++;}else if(p){pb+=n;pc++;}else{ob+=n;oc++;}
            if(l&&!p&&counts.get(""+n)>1){String digest=hash(f);if(!seen.computeIfAbsent(n,k->new HashSet<>()).add(digest)){duplicates+=n;duplicateCount++;}}
            if(l){int[] d=dimensions(f);rows.put(new JSONObject().put("id",id).put("bytes",n).put("width",d[0]).put("height",d[1]).put("personal",p));}
        }
        long cache=size(c.getCacheDir())+size(c.getCodeCacheDir()),data=-1,app=-1;
        try{
            StorageStatsManager manager=c.getSystemService(StorageStatsManager.class);
            StorageManager sm=c.getSystemService(StorageManager.class);
            StorageStats s=manager.queryStatsForPackage(sm.getUuidForPath(c.getDataDir()),c.getPackageName(),Process.myUserHandle());
            cache=s.getCacheBytes();data=s.getDataBytes();app=s.getAppBytes();
        }catch(Exception ignored){}
        long guides=size(new File(c.getFilesDir(),"guide-reference-home.jpg"))+size(new File(c.getFilesDir(),"guide-reference-lock.jpg"));
        long safety=size(new File(c.getFilesDir(),"safety")),pending=size(new File(c.getFilesDir(),"pending-images"));
        return new JSONObject().put("liturgical",bucket(lc,lb)).put("personal",bucket(pc,pb)).put("shared",bucket(sc,sb)).put("orphans",bucket(oc,ob))
            .put("duplicates",bucket(duplicateCount,duplicates)).put("guides",guides).put("safety",safety).put("pending",pending).put("cache",cache)
            .put("data",data).put("app",app).put("other",data<0?-1:Math.max(0,data-cache-lb-pb-ob-sb-guides-safety-pending))
            .put("missing",lit.stream().filter(id->!new File(images,id).isFile()).count()).put("images",rows).put("optimizeNew",optimizeNew());
    }
    void cleanOrphans()throws Exception{
        Set<String> candidates=new HashSet<>();for(File f:files(images))candidates.add(f.getName());
        refs(library(c));refs(personal(c));removeReleased(c,candidates);
    }
    String deduplicate()throws Exception{
        JSONObject lib=new JSONObject(library(c));Set<String> lit=refs(lib.toString()),personal=refs(personal(c));Map<String,String> seen=new HashMap<>(),replace=new HashMap<>();
        for(File f:files(images))if(lit.contains(f.getName())&&!personal.contains(f.getName())){
            String previous=seen.putIfAbsent(hash(f),f.getName());if(previous!=null)replace.put(f.getName(),previous);
        }
        if(replace.isEmpty())return lib.toString();
        remap(lib,replace);if(!c.getSharedPreferences("library",Context.MODE_PRIVATE).edit().putString("v2",lib.toString()).commit())throw new IOException("Écriture refusée");
        removeReleased(c,replace.keySet());return lib.toString();
    }
    void cancelPlan(){for(File f:planned.values())f.delete();planned.clear();plannedHashes.clear();plannedZooms.clear();}
    JSONObject plan(String only)throws Exception{
        cancelPlan();JSONObject lib=new JSONObject(library(c));Map<String,Double> z=zooms(lib);Set<String> p=refs(personal(c));long gain=0,before=0;
        try{
            for(Map.Entry<String,Double> e:z.entrySet()){
                String id=e.getKey();if(p.contains(id)||(!only.isEmpty()&&!only.equals(id)))continue;
                File f=store.imageFile(id);if(!f.isFile())continue;
                String oldHash=hash(f),meta=metadata(c).getString(id,"");
                boolean already=meta.endsWith(":"+oldHash)&&!meta.startsWith(oldHash+":");
                File dst=new File(session,id+".plan"),out=optimized(f,dst,e.getValue(),already);
                if(out!=null){planned.put(id,out);plannedHashes.put(id,oldHash);plannedZooms.put(id,e.getValue());before+=f.length();gain+=f.length()-out.length();}
            }
            return bucket(planned.size(),gain).put("before",before);
        }catch(Exception|OutOfMemoryError e){cancelPlan();throw e;}
    }
    long applyPlan()throws Exception{
        long gain=0;Map<String,Double> z=zooms(new JSONObject(library(c)));Set<String> p=refs(personal(c));
        try{
            for(Map.Entry<String,File> e:planned.entrySet()){
                String id=e.getKey();File f=store.imageFile(id),out=e.getValue();
                if(!z.containsKey(id)||z.get(id)>plannedZooms.get(id)||p.contains(id)||!f.isFile()||!plannedHashes.get(id).equals(hash(f)))continue;
                long delta=f.length()-out.length();String old=plannedHashes.get(id),meta=metadata(c).getString(id,"");
                String original=meta.length()==129&&meta.endsWith(":"+old)?meta.substring(0,64):old,newHash=hash(out);
                if(!out.renameTo(f))throw new IOException("Optimisation interrompue ; les images non modifiées restent intactes");
                gain+=delta;metadata(c).edit().putString(id,original+":"+newHash).commit();
            }
            return gain;
        }finally{cancelPlan();}
    }
}
