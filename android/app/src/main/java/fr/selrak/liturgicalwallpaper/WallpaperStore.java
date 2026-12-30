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
        String old=ImageStorage.personal(context);
        if(!context.getSharedPreferences("wallpaper",MODE_PRIVATE).edit().putString("state",s.toString()).commit())throw new IOException("Impossible de sauvegarder les références personnelles");
        try{java.util.Set<String> released=ImageStorage.refs(old);released.removeAll(ImageStorage.refs(s.toString()));ImageStorage.removeReleased(context,released);}catch(Exception ignored){}
    }
    static String token(int home,int lock,String screen){return screen.equals("home")?("home:"+home):(lock>0?"lock:"+lock:"shared:"+home);}
    JSONObject entry(JSONObject s,String screen) throws Exception {JSONObject e=s.optJSONObject(screen);if(e==null){e=new JSONObject();s.put(screen,e);}return e;}
    static void writeImage(InputStream in,File f)throws IOException{
        try(FileOutputStream out=new FileOutputStream(f)){
            byte[] buf=new byte[32768];int n;long size=0;
            while((n=in.read(buf))!=-1){size+=n;if(size>MAX_BYTES)throw new IOException("Image supérieure à 60 Mo");out.write(buf,0,n);}
            out.getFD().sync();
        }catch(IOException e){f.delete();throw e;}
    }
    String copyImage(InputStream in) throws IOException {
        String id=UUID.randomUUID().toString();File f=imageFile(id);
        File tmp=new File(context.getFilesDir(),id+".capture");
        try{
            writeImage(in,tmp);Bitmap check=decode(tmp,512);check.recycle();
            // Raw personal captures can share an exact copy; never recompress them.
            String digest=null;
            for(File existing:ImageStorage.files(images))if(existing.length()==tmp.length()){
                try{if(digest==null)digest=ImageStorage.hash(tmp);if(digest.equals(ImageStorage.hash(existing)))return existing.getName();}catch(Exception ignored){}
            }
            if(!tmp.renameTo(f))throw new IOException("Sauvegarde du fond personnel impossible");
            return id;
        }finally{tmp.delete();}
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
        java.util.Set<String> capturedIds=new java.util.HashSet<>();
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
                }else {record=captured(wm,screen.equals("home")?WallpaperManager.FLAG_SYSTEM:WallpaperManager.FLAG_LOCK);capturedIds.add(record.getString("id"));}
                e.put("record",record).put("safe",true).put("capturedAt",System.currentTimeMillis()).put("status",screen.equals("lock")&&l<=0?"Fond personnel partagé sauvegardé":"Fond personnel sauvegardé");
            }catch(Exception ex){e.put("status",ex.getMessage()==null?"Lecture impossible":ex.getMessage());}
        }
        // Do not attribute a capture if the wallpaper changed during I/O.
        if(h!=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM)||l!=wm.getWallpaperId(WallpaperManager.FLAG_LOCK)){
            for(String screen:new String[]{"home","lock"})entry(s,screen).put("safe",false).put("status","Fond modifié pendant la sauvegarde ; actualiser");
        }
        try{storePersonal(s);return s;}finally{ImageStorage.removeReleased(context,capturedIds);}
    }
    JSONObject checkedRecord(JSONObject q) throws Exception {
        String id=q.getString("id");if(!imageFile(id).isFile())throw new IOException("Image absente");
        double z=q.getDouble("z"),x=q.getDouble("x"),y=q.getDouble("y");
        if(!Double.isFinite(z)||!Double.isFinite(x)||!Double.isFinite(y)||z<0.000001||z>4||Math.abs(x)>10||Math.abs(y)>10)throw new IOException("Cadrage invalide");
        JSONObject result=new JSONObject().put("id",id).put("x",x).put("y",y).put("z",z).put("raw",q.optBoolean("raw"));
        if(!q.optBoolean("raw")){FramingData.complete(q);result.put("crop",q.getJSONObject("crop")).put("fillColor",q.getString("fillColor"));}
        return result;
    }
    static JSONObject checkedCaption(JSONObject q){
        if(q==null)return null;
        String title=q.optString("title",""),letter=q.optString("letter",""),bg=q.optString("bg",""),fg=q.optString("fg","");
        if(title.isEmpty()||title.length()>300||!letter.matches("[SFfMmD]?")||!bg.matches("#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?")||!fg.matches("#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?"))return null;
        JSONObject st=q.optJSONObject("style");if(st==null)st=new JSONObject();
        String pill=st.optString("pill","none"),ink=st.optString("ink","auto");int alpha=st.optInt("alpha",100);
        if(!pill.matches("none|liturgical|neutral")||!ink.matches("auto|white|black")||alpha<0||alpha>100)return null;
        try{return new JSONObject().put("title",title).put("letter",letter).put("bg",bg).put("fg",fg)
            .put("style",new JSONObject().put("disc",st.optBoolean("disc",true)).put("pill",pill).put("alpha",alpha).put("ink",ink));}catch(Exception e){return null;}
    }
    // Measured on the S25 (One UI 9, UI Automator, 2340 px high): lock icon 117–189 px, clock from 326 px.
    // The caption stays between them, with margins: 201–316 px.
    static final float CAPTION_TOP=0.086f,CAPTION_BOTTOM=0.135f;
    private static int color(String v){if(v.length()==4)v="#"+v.charAt(1)+v.charAt(1)+v.charAt(2)+v.charAt(2)+v.charAt(3)+v.charAt(3);return Color.parseColor(v);}
    private static double luminance(int c){return (0.2126*Color.red(c)+0.7152*Color.green(c)+0.0722*Color.blue(c))/255.0;}
    /** Mean luminance of the wallpaper under a rectangle, after an optional pill (colour at alpha). */
    private static double meanLuminance(Bitmap b,RectF r,int pill,float alpha){
        double sum=0;int n=0;
        for(int i=0;i<12;i++)for(int j=0;j<6;j++){
            int x=Math.max(0,Math.min(b.getWidth()-1,(int)(r.left+(i+.5f)*r.width()/12))),y=Math.max(0,Math.min(b.getHeight()-1,(int)(r.top+(j+.5f)*r.height()/6)));
            int px=b.getPixel(x,y);
            int red=Math.round(Color.red(px)*(1-alpha)+Color.red(pill)*alpha),green=Math.round(Color.green(px)*(1-alpha)+Color.green(pill)*alpha),blue=Math.round(Color.blue(px)*(1-alpha)+Color.blue(pill)*alpha);
            sum+=luminance(Color.rgb(red,green,blue));n++;
        }
        return sum/n;
    }
    /** Day title (and rank disc) centred in the band above the clock: notifications never cover it. */
    void drawCaption(Canvas c,Bitmap out,JSONObject cap) throws Exception {
        JSONObject st=cap.getJSONObject("style");
        boolean withDisc=st.getBoolean("disc");String pill=st.getString("pill"),ink=st.getString("ink");float pillAlpha=st.getInt("alpha")/100f;
        int bg=color(cap.getString("bg")),fg=color(cap.getString("fg")),pillColor=pill.equals("liturgical")?bg:0xff161616;
        float top=screenH*CAPTION_TOP,bottom=screenH*CAPTION_BOTTOM,size=screenW*0.046f;
        android.text.TextPaint p=new android.text.TextPaint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(android.graphics.Typeface.create("sans-serif-medium",android.graphics.Typeface.NORMAL));
        String letter=cap.getString("letter");CharSequence title=LiturgicalText.styled(cap.getString("title"));
        boolean padded=!pill.equals("none")&&pillAlpha>0f;
        float disc,gap,padX,padY,maxW;android.text.StaticLayout layout;
        // Shrink the type until the whole caption (two lines, pill) fits between the lock icon and the clock.
        for(int attempt=0;;attempt++){
            p.setTextSize(size);
            disc=withDisc?size*1.25f:0;gap=withDisc?size*0.45f:0;padX=padded?size*0.8f:0;padY=padded?size*0.3f:0;
            maxW=screenW*0.88f-disc-gap-2*padX;
            layout=android.text.StaticLayout.Builder.obtain(title,0,title.length(),p,(int)maxW)
                .setAlignment(android.text.Layout.Alignment.ALIGN_CENTER).setMaxLines(2).setEllipsize(android.text.TextUtils.TruncateAt.END).build();
            if(Math.max(disc,layout.getHeight())+2*padY<=bottom-top||attempt>=8)break;
            size*=0.92f;
        }
        float textW=0;for(int i=0;i<layout.getLineCount();i++)textW=Math.max(textW,layout.getLineWidth(i));
        float contentH=Math.max(disc,layout.getHeight()),blockW=disc+gap+textW,cy=(top+bottom)/2f,left=(screenW-blockW)/2f;
        RectF box=new RectF(left-padX,cy-contentH/2f-padY,left+blockW+padX,cy+contentH/2f+padY);
        // Text colour: forced, or chosen from the real mean tone under the caption (pill included).
        boolean pillDrawn=!pill.equals("none")&&pillAlpha>0f;
        double lum=meanLuminance(out,box,pillColor,pillDrawn?pillAlpha:0f);
        int text=ink.equals("white")?Color.WHITE:ink.equals("black")?0xff1a1a1a:pill.equals("liturgical")&&pillAlpha==1f?fg:lum<0.55?Color.WHITE:0xff1a1a1a;
        boolean lightText=luminance(text)>0.5;
        if(pillDrawn){
            Paint pp=new Paint(Paint.ANTI_ALIAS_FLAG);pp.setColor(pillColor);pp.setAlpha(Math.round(255*pillAlpha));
            c.drawRoundRect(box,box.height()/2f,box.height()/2f,pp);
        }
        // Without an opaque pill, a soft contrasting shadow keeps the text readable over the photo.
        if(!(pillDrawn&&pillAlpha==1f))p.setShadowLayer(size*0.18f,0,size*0.04f,lightText?0xC0000000:0x80FFFFFF);
        p.setColor(text);
        if(withDisc){
            Paint d=new Paint(Paint.ANTI_ALIAS_FLAG);d.setColor(bg);
            if(!pillDrawn)d.setShadowLayer(size*0.18f,0,size*0.04f,0x80000000);
            c.drawCircle(left+disc/2f,cy,disc/2f,d);
            d.clearShadowLayer();d.setStyle(Paint.Style.STROKE);d.setStrokeWidth(Math.max(2f,disc*0.03f));d.setColor(0xff8a8a8a);c.drawCircle(left+disc/2f,cy,disc/2f,d);
            if(!letter.isEmpty()){
                Paint l=new Paint(Paint.ANTI_ALIAS_FLAG);l.setColor(fg);l.setTypeface(android.graphics.Typeface.create("sans-serif",android.graphics.Typeface.BOLD));l.setTextSize(disc*0.6f);
                android.graphics.Rect b=new android.graphics.Rect();l.getTextBounds(letter,0,letter.length(),b);
                c.drawText(letter,left+disc/2f-(b.left+b.right)/2f,cy-(b.top+b.bottom)/2f,l);
            }
        }
        c.save();c.translate(left+disc+gap+textW/2f-maxW/2f,cy-layout.getHeight()/2f);layout.draw(c);c.restore();
    }
    void setPip(WallpaperManager wm,int which,JSONObject caption) throws Exception {
        Bitmap out=Bitmap.createBitmap(screenW,screenH,Bitmap.Config.ARGB_8888);
        try{
            Canvas c=new Canvas(out);c.drawColor(Color.BLACK);
            float s=Math.min(screenW/145f,screenH/314f);
            c.save();c.translate((screenW-145*s)/2,(screenH-314*s)/2);c.scale(s,s);
            Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.WHITE);
            p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(7);p.setStrokeCap(Paint.Cap.ROUND);p.setStrokeJoin(Paint.Join.ROUND);
            android.graphics.Path path=new android.graphics.Path();
            path.moveTo(53,91);path.cubicTo(53,65,96,65,96,90);path.cubicTo(96,111,73,111,73,128);path.lineTo(73,225);
            c.drawPath(path,p);c.drawLine(43,133,103,133,p);
            p.setStyle(Paint.Style.FILL);c.drawCircle(73,246,4.5f,p);
            c.restore(); // the caption uses physical screen coordinates, not the question mark's scale
            if(caption!=null)drawCaption(c,out,caption);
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
            Canvas c=new Canvas(out);c.drawColor(Color.parseColor(q.getString("fillColor")));
            double scale=Math.max((double)screenW/input.getWidth(),(double)screenH/input.getHeight())*q.getDouble("z");
            double w=input.getWidth()*scale,h=input.getHeight()*scale,cx=screenW*(0.5+q.getDouble("x")),cy=screenH*(0.5+q.getDouble("y"));
            double left=cx-w/2,top=cy-h/2;JSONObject crop=q.getJSONObject("crop");
            c.save();
            if(crop.getDouble("left")!=0||crop.getDouble("top")!=0||crop.getDouble("right")!=1||crop.getDouble("bottom")!=1)
                c.clipRect((float)(left+w*crop.getDouble("left")),(float)(top+h*crop.getDouble("top")),(float)(left+w*crop.getDouble("right")),(float)(top+h*crop.getDouble("bottom")));
            c.drawBitmap(input,null,new RectF((float)left,(float)top,(float)(cx+w/2),(float)(cy+h/2)),new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG));
            c.restore();
            JSONObject caption=q.optJSONObject("caption");
            if(caption!=null)drawCaption(c,out,caption);
            wm.setBitmap(out,new android.graphics.Rect(0,0,screenW,screenH),false,which);
        }finally{if(input!=null)input.recycle();if(out!=null)out.recycle();}
    }
    // All callers hold the same process-wide lock, including the Activity.
    int apply(String json,Runnable onWrite) throws Exception {
        return apply(json,onWrite,false);
    }
    int apply(String json,Runnable onWrite,boolean trial) throws Exception {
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
                    boolean hasCaption=requested!=null&&requested.has("caption");
                    if(!WallpaperRulePolicy.valid(rule,restoring,pip,hasCaption,screen.equals("lock")))throw new IOException("Règle de fond invalide");
                    if(!restoring&&!pip){
                        FramingData.complete(requested);
                        String base=hasCaption?rule.substring(0,rule.indexOf(WallpaperRulePolicy.CAPTION)):rule;
                        org.json.JSONArray parts=new org.json.JSONArray(base);
                        JSONObject crop=requested.getJSONObject("crop");
                        boolean extended=crop.getDouble("left")!=0||crop.getDouble("top")!=0||crop.getDouble("right")!=1||crop.getDouble("bottom")!=1||!requested.getString("fillColor").equalsIgnoreCase("#000000");
                        if(parts.length()!=(extended?10:5)||!parts.getString(1).equals(requested.getString("id"))||
                            parts.getDouble(2)!=requested.getDouble("x")||parts.getDouble(3)!=requested.getDouble("y")||parts.getDouble(4)!=requested.getDouble("z"))throw new IOException("Règle de cadrage incohérente");
                        if(extended&&(parts.getDouble(5)!=crop.getDouble("left")||parts.getDouble(6)!=crop.getDouble("top")||parts.getDouble(7)!=crop.getDouble("right")||parts.getDouble(8)!=crop.getDouble("bottom")||!parts.getString(9).equalsIgnoreCase(requested.getString("fillColor"))))throw new IOException("Règle de rognage incohérente");
                    }
                    JSONObject caption=null;
                    if(hasCaption){
                        caption=checkedCaption(requested.optJSONObject("caption"));
                        JSONObject fromRule=checkedCaption(new JSONObject(WallpaperRulePolicy.captionJson(rule)));
                        // Compare canonical validated fields, not JS vs Java escaping or key ordering.
                        if(caption==null||fromRule==null||!caption.toString().equals(fromRule.toString()))throw new IOException("Intitulé liturgique invalide");
                    }
                    // Always compare actual IDs before a write or a no-op attribution.
                    int h=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM),l=wm.getWallpaperId(WallpaperManager.FLAG_LOCK);
                    for(String t:new String[]{"home","lock"})if(!token(h,l,t).equals(entry(s,t).optString("token")))throw new IOException("Fond modifié pendant la vérification ; actualiser.");
                    if(restoring&&!e.optBoolean("managed")){
                        e.put("rule",rule);storePersonal(s);continue;
                    }
                    if(!restoring&&rule.equals(e.optString("rule"))&&(!trial||e.optBoolean("managed"))){
                        // Same effective rule: preserve both an already applied image and a later manual override.
                        continue;
                    }
                    for(String t:new String[]{"home","lock"}){
                        JSONObject v=entry(s,t);
                        if(!v.optBoolean("safe")||!recordExists(v.optJSONObject("record")))throw new IOException("Sauvegarder d’abord les deux fonds personnels (accueil et verrouillage).");
                    }
                    JSONObject r=pip?null:checkedRecord(restoring?e.getJSONObject("record"):requested);if(!restoring&&!pip)r.put("raw",false);
                    if(caption!=null&&!pip)r.put("caption",caption);
                    // The personal references and the first image have passed validation.
                    // Refuse the first temporary write if Android cannot schedule the return.
                    if(trial&&writes==0)AutomationSchedule.startTrial(context,plan.optString("trialColor"));
                    s.put("pending",true);storePersonal(s);
                    if(writes==0)onWrite.run();
                    int which=screen.equals("home")?WallpaperManager.FLAG_SYSTEM:WallpaperManager.FLAG_LOCK;
                    if(pip)setPip(wm,which,caption);else setRendered(wm,r,which);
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
        // An identical rendering still starts the timer and applies the trial palette.
        if(trial&&writes==0)AutomationSchedule.startTrial(context,plan.optString("trialColor"));
        return writes;
    }
}
