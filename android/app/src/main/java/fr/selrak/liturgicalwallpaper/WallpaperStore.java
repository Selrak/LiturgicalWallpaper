package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.app.WallpaperManager;
import android.content.Intent;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.Settings;
import android.provider.MediaStore;
import android.view.WindowInsetsController;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Paint;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.json.JSONObject;
import java.io.*;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import android.content.Context;
import static android.content.Context.MODE_PRIVATE;
final class WallpaperStore {
    static final Object LOCK=new Object();
    private static final long MAX_BYTES=60L*1024*1024;
    private final Context context;
    private final File images;
    private final int screenW,screenH;
    WallpaperStore(Context context,int w,int h){
        this.context=context.getApplicationContext();screenW=w;screenH=h;
        images=new File(context.getFilesDir(),"images");images.mkdirs();
    }
    static WallpaperStore forBackground(Context context){
        android.content.SharedPreferences p=context.getSharedPreferences("automation",MODE_PRIVATE);
        int w=p.getInt("screenW",0),h=p.getInt("screenH",0);
        // Same portrait rendering geometry as the last Activity, no window needed.
        if(w<=0||h<=0){
            android.hardware.display.DisplayManager dm=context.getSystemService(android.hardware.display.DisplayManager.class);
            android.view.Display d=dm.getDisplay(android.view.Display.DEFAULT_DISPLAY);
            if(d==null)throw new IllegalStateException("Écran indisponible");
            android.util.DisplayMetrics m=new android.util.DisplayMetrics();d.getRealMetrics(m);w=Math.min(m.widthPixels,m.heightPixels);h=Math.max(m.widthPixels,m.heightPixels);
        }
        return new WallpaperStore(context,w,h);
    }
    File imageFile(String id) throws IOException {
        if(id==null || !id.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) throw new IOException("Identifiant image invalide");
        return new File(images,id);
    }
    Bitmap decode(File f,int limit) throws IOException {
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(f),(decoder,info,source)->{
            int w=info.getSize().getWidth(), h=info.getSize().getHeight();
            double s=Math.min(1.0,(double)limit/Math.max(w,h));
            decoder.setTargetSize(Math.max(1,(int)Math.round(w*s)),Math.max(1,(int)Math.round(h*s)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        });
    }

    boolean canReadWallpaper(){return android.os.Build.VERSION.SDK_INT<30||Environment.isExternalStorageManager();}
    JSONObject personalState(){
        try{return new JSONObject(context.getSharedPreferences("wallpaper",MODE_PRIVATE).getString("state","{}"));}catch(Exception e){return new JSONObject();}
    }
    void storePersonal(JSONObject s) throws IOException {
        if(!context.getSharedPreferences("wallpaper",MODE_PRIVATE).edit().putString("state",s.toString()).commit())throw new IOException("Impossible de sauvegarder les références personnelles");
    }
    static String token(int home,int lock,String screen){return screen.equals("home")?("home:"+home):(lock>0?"lock:"+lock:"shared:"+home);}
    JSONObject entry(JSONObject s,String screen) throws Exception {JSONObject e=s.optJSONObject(screen);if(e==null){e=new JSONObject();s.put(screen,e);}return e;}
    String copyImage(InputStream in) throws IOException {
        String id=UUID.randomUUID().toString();File f=imageFile(id);
        try(OutputStream out=new FileOutputStream(f)){
            byte[] buf=new byte[32768];int n;long size=0;
            while((n=in.read(buf))!=-1){size+=n;if(size>MAX_BYTES)throw new IOException("Image supérieure à 60 Mo");out.write(buf,0,n);}
        }catch(Exception e){f.delete();throw e;}
        try{Bitmap check=decode(f,512);check.recycle();}catch(Exception|OutOfMemoryError e){f.delete();throw e;}
        return id;
    }
    JSONObject captured(WallpaperManager wm,int which) throws Exception {
        if(!canReadWallpaper())throw new IOException("Autorisation de lecture non accordée");
        ParcelFileDescriptor fd=wm.getWallpaperFile(which);
        if(fd==null)throw new IOException("Fond non lisible (dynamique, animé ou intégré)");
        try(InputStream in=new ParcelFileDescriptor.AutoCloseInputStream(fd)){
            String id=copyImage(in);
            return new JSONObject().put("id",id).put("x",0).put("y",0).put("z",1).put("raw",true);
        }
    }
    boolean recordExists(JSONObject r){try{return r!=null&&imageFile(r.getString("id")).isFile();}catch(Exception e){return false;}}
    // Called only under personalLock. IDs detect change but do not identify its author.
    JSONObject reconcile() throws Exception {
        WallpaperManager wm=WallpaperManager.getInstance(context);
        JSONObject s=personalState();s.put("permission",canReadWallpaper());
        int h=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM),l=wm.getWallpaperId(WallpaperManager.FLAG_LOCK);
        for(String screen:new String[]{"home","lock"}){
            JSONObject e=entry(s,screen);String t=token(h,l,screen);
            if(s.optBoolean("pending")){
                e.put("safe",false).put("status","Modification interrompue ; confirmation requise");continue;
            }
            boolean changed=!t.equals(e.optString("token"));
            if(changed){e.put("token",t).put("managed",false).put("safe",false);}
            if(e.optBoolean("safe")&&recordExists(e.optJSONObject("record")))continue;
            e.put("safe",false);
            if(e.optBoolean("managed")){e.put("status","Référence personnelle manquante ; importer manuellement");continue;}
            if((screen.equals("home")&&h<=0)||(screen.equals("lock")&&l<=0&&h<=0)){
                e.put("status","Fond système non identifiable ; importer la référence");continue;
            }
            try{
                JSONObject record;
                if(screen.equals("lock")&&l<=0){
                    JSONObject home=entry(s,"home");
                    if(home.optBoolean("managed")||!home.optBoolean("safe")||!recordExists(home.optJSONObject("record")))throw new IOException("Fond partagé non identifiable comme personnel");
                    record=new JSONObject(home.getJSONObject("record").toString());
                }else record=captured(wm,screen.equals("home")?WallpaperManager.FLAG_SYSTEM:WallpaperManager.FLAG_LOCK);
                e.put("record",record).put("safe",true).put("capturedAt",System.currentTimeMillis()).put("status",screen.equals("lock")&&l<=0?"Fond personnel partagé sauvegardé":"Fond personnel sauvegardé");
            }catch(Exception ex){e.put("status",ex.getMessage()==null?"Lecture impossible":ex.getMessage());}
        }
        // Do not attribute a capture if the wallpaper changed during I/O.
        if(h!=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM)||l!=wm.getWallpaperId(WallpaperManager.FLAG_LOCK)){
            for(String screen:new String[]{"home","lock"})entry(s,screen).put("safe",false).put("status","Fond modifié pendant la sauvegarde ; actualiser");
        }
        storePersonal(s);return s;
    }
    JSONObject checkedRecord(JSONObject q) throws Exception {
        String id=q.getString("id");if(!imageFile(id).isFile())throw new IOException("Image absente");
        double z=q.getDouble("z"),x=q.getDouble("x"),y=q.getDouble("y");
        if(!Double.isFinite(z)||!Double.isFinite(x)||!Double.isFinite(y)||z<0.000001||z>4||Math.abs(x)>10||Math.abs(y)>10)throw new IOException("Cadrage invalide");
        return new JSONObject().put("id",id).put("x",x).put("y",y).put("z",z).put("raw",q.optBoolean("raw"));
    }
    void setPip(WallpaperManager wm,int which) throws Exception {
        Bitmap out=Bitmap.createBitmap(screenW,screenH,Bitmap.Config.ARGB_8888);
        try{
            Canvas c=new Canvas(out);c.drawColor(Color.BLACK);
            float s=Math.min(screenW/145f,screenH/314f);
            c.translate((screenW-145*s)/2,(screenH-314*s)/2);c.scale(s,s);
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.WHITE);
            p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(7);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
            android.graphics.Path path=new android.graphics.Path();
            path.moveTo(53,91);path.cubicTo(53,65,96,65,96,90);path.cubicTo(96,111,73,111,73,128);path.lineTo(73,225);
            c.drawPath(path,p);c.drawLine(43,133,103,133,p);
            p.setStyle(Paint.Style.FILL);c.drawCircle(73,246,4.5f,p);
            wm.setBitmap(out,new android.graphics.Rect(0,0,screenW,screenH),false,which);
        }finally{out.recycle();}
    }
    void setRendered(WallpaperManager wm,JSONObject q,int which) throws Exception {
        if(q.optBoolean("raw")){
            try(InputStream in=new FileInputStream(imageFile(q.getString("id")))){wm.setStream(in,null,false,which);}
            return;
        }
        Bitmap input=null,out=null;
        try{
            input=decode(imageFile(q.getString("id")),8192);out=Bitmap.createBitmap(screenW,screenH,Bitmap.Config.ARGB_8888);
            Canvas c=new Canvas(out);c.drawColor(Color.BLACK);
            double scale=Math.max((double)screenW/input.getWidth(),(double)screenH/input.getHeight())*q.getDouble("z");
            double w=input.getWidth()*scale,h=input.getHeight()*scale,cx=screenW*(0.5+q.getDouble("x")),cy=screenH*(0.5+q.getDouble("y"));
            c.drawBitmap(input,null,new RectF((float)(cx-w/2),(float)(cy-h/2),(float)(cx+w/2),(float)(cy+h/2)),new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG));
            wm.setBitmap(out,new android.graphics.Rect(0,0,screenW,screenH),false,which);
        }finally{if(input!=null)input.recycle();if(out!=null)out.recycle();}
    }
    // All callers hold the same process-wide lock, including the Activity.
    int apply(String json,Runnable onWrite) throws Exception {
                JSONObject plan=new JSONObject(json);
                WallpaperManager wm=WallpaperManager.getInstance(context);
                if(!wm.isWallpaperSupported()||!wm.isSetWallpaperAllowed())throw new IOException("Android interdit le changement du fond d’écran.");
                JSONObject s=reconcile();
                if(s.optBoolean("pending"))throw new IOException("Modification précédente interrompue : vérifier les fonds personnels.");
                int writes=0;
                // Home first: Android may move a shared wallpaper to the lock screen.
                for(String screen:new String[]{"home","lock"}){
                    JSONObject q=plan.getJSONObject(screen),e=entry(s,screen);
                    JSONObject requested=q.optJSONObject("record");boolean restoring=requested==null;
                    String rule=q.getString("rule");
                    boolean pip=requested!=null&&requested.optBoolean("pip");
                    if(rule.length()>512||restoring!=rule.equals("personal")||pip!=rule.equals("pip:v1"))throw new IOException("Règle de fond invalide");
                    // Always compare actual IDs before a write or a no-op attribution.
                    int h=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM),l=wm.getWallpaperId(WallpaperManager.FLAG_LOCK);
                    for(String t:new String[]{"home","lock"})if(!token(h,l,t).equals(entry(s,t).optString("token")))throw new IOException("Fond modifié pendant la vérification ; actualiser.");
                    if(restoring&&!e.optBoolean("managed")){
                        e.put("rule",rule);storePersonal(s);continue;
                    }
                    if(!restoring&&rule.equals(e.optString("rule"))){
                        // Same effective rule: preserve both an already applied image and a later manual override.
                        continue;
                    }
                    for(String t:new String[]{"home","lock"}){
                        JSONObject v=entry(s,t);
                        if(!v.optBoolean("safe")||!recordExists(v.optJSONObject("record")))throw new IOException("Sauvegarder d’abord les deux fonds personnels (accueil et verrouillage).");
                    }
                    JSONObject r=pip?null:checkedRecord(restoring?e.getJSONObject("record"):requested);if(!restoring&&!pip)r.put("raw",false);
                    s.put("pending",true);storePersonal(s);
                    if(writes==0)onWrite.run();
                    int which=screen.equals("home")?WallpaperManager.FLAG_SYSTEM:WallpaperManager.FLAG_LOCK;
                    if(pip)setPip(wm,which);else setRendered(wm,r,which);
                    int nh=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM),nl=wm.getWallpaperId(WallpaperManager.FLAG_LOCK);
                    for(String t:new String[]{"home","lock"}){
                        JSONObject v=entry(s,t);String before=token(h,l,t),after=token(nh,nl,t);v.put("token",after);
                        if(t.equals(screen)){
                            v.put("managed",!restoring).put("rule",rule);
                        }else if(!before.equals(after)){
                            if(screen.equals("home")&&t.equals("lock")&&l<=0&&nl>0){
                                // Standard shared-to-separate migration retains the old lock content.
                                // Preserve the prior attribution and effective rule.
                            }else{
                                v.put("managed",true);v.remove("rule");
                            }
                        }
                        v.put("status",v.optBoolean("managed")?"Fond de l’application ; référence personnelle conservée":"Fond personnel sauvegardé");
                    }
                    s.put("pending",false);storePersonal(s);writes++;
                }
        return writes;
    }
}
