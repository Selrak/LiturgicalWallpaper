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

public class MainActivity extends Activity {
    private static final String ORIGIN = "https://liturgical.local";
    private static final int PICK = 42;
    private static final long MAX_BYTES = 60L * 1024 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web;
    private File images;
    private int screenW, screenH;
    private boolean picking = false;
    private boolean fullEditor = false;
    private FrameLayout root;
    private FrameLayout applyOverlay;
    private ProgressBar applySpinner;
    private boolean applyPending;
    private boolean lightPalette;
    private final Object personalLock = new Object();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            android.graphics.Rect b = getWindowManager().getMaximumWindowMetrics().getBounds();
            screenW = b.width(); screenH = b.height();
        } else {
            android.util.DisplayMetrics m = new android.util.DisplayMetrics();
            getWindowManager().getDefaultDisplay().getRealMetrics(m);
            screenW = m.widthPixels; screenH = m.heightPixels;
        }
        images = new File(getFilesDir(), "images");
        images.mkdirs();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(22,25,30));
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                if(fullEditor) v.setPadding(0,0,0,0); else v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return insets;
            });
        }
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(22,25,30));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setDomStorageEnabled(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new android.webkit.WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                Uri u=r.getUrl();
                if (!"https".equals(u.getScheme()) || !"liturgical.local".equals(u.getHost()) || (u.getPort()!=-1 && u.getPort()!=443) || !"GET".equals(r.getMethod())) return denied();
                String p=u.getPath();
                try {
                    if ("/index.html".equals(p)) return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
                    if ("/app.js".equals(p) || "/engine.js".equals(p) || "/model.js".equals(p)) return new WebResourceResponse("application/javascript","UTF-8",getAssets().open(p.substring(1)));
                    if ("/style.css".equals(p)) return new WebResourceResponse("text/css","UTF-8",getAssets().open("style.css"));
                    if ("/gold-theme.webp".equals(p)) return new WebResourceResponse("image/webp",null,getAssets().open("gold-theme.webp"));
                    if (p!=null && p.startsWith("/image/")) {
                        File f=imageFile(p.substring(7));
                        Bitmap preview=decode(f,2048);
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                        try {preview.compress(Bitmap.CompressFormat.JPEG,94,bytes);} finally {preview.recycle();}
                        return new WebResourceResponse("image/jpeg",null,new ByteArrayInputStream(bytes.toByteArray()));
                    }
                } catch(Exception ignored) {}
                return denied();
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        createApplyOverlay();
        setContentView(root);
        if(android.os.Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::handleBack);
        web.loadUrl(ORIGIN+"/index.html");
    }
    private void createApplyOverlay() {
        applyOverlay = new FrameLayout(this);
        applyOverlay.setBackgroundColor(0x80000000);
        applyOverlay.setClickable(true);
        applyOverlay.setAccessibilityPaneTitle("Application du fond d’écran");

        LinearLayout progress = new LinearLayout(this);
        progress.setOrientation(LinearLayout.VERTICAL);
        progress.setGravity(Gravity.CENTER_HORIZONTAL);
        applySpinner = new ProgressBar(this);
        applySpinner.setIndeterminate(true);
        progress.addView(applySpinner);
        TextView message = new TextView(this);
        message.setText("Application en cours…");
        message.setTextColor(Color.WHITE);
        progress.addView(message);
        applyOverlay.addView(progress, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));

        applyOverlay.setVisibility(View.GONE);
        root.addView(applyOverlay, new FrameLayout.LayoutParams(-1, -1));
    }

    private void setApplying(boolean active) {
        web.setImportantForAccessibility(active ? View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
                                               : View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        applyOverlay.setVisibility(active ? View.VISIBLE : View.GONE);
    }

    private void finishApply(String callback, String message) {
        runOnUiThread(() -> {
            if (web == null || isDestroyed() || isFinishing()) return;
            applyPending=false;
            setApplying(false);
            emit(callback, message);
        });
    }

    private WebResourceResponse denied() {
        return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private File imageFile(String id) throws IOException {
        if(id==null || !id.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")) throw new IOException("Identifiant image invalide");
        return new File(images,id);
    }
    private void emit(String method, String value) {
        runOnUiThread(() -> { if (!isFinishing() && !isDestroyed() && web!=null) web.evaluateJavascript("window."+method+"("+JSONObject.quote(value)+")",null); });
    }
    private Bitmap decode(File f,int limit) throws IOException {
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(f),(decoder,info,source)->{
            int w=info.getSize().getWidth(), h=info.getSize().getHeight();
            double s=Math.min(1.0,(double)limit/Math.max(w,h));
            decoder.setTargetSize(Math.max(1,(int)Math.round(w*s)),Math.max(1,(int)Math.round(h*s)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        });
    }

    private void updateSystemBarAppearance(){
        if(android.os.Build.VERSION.SDK_INT>=30){
            WindowInsetsController c=getWindow().getInsetsController();
            if(c!=null){int mask=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(lightPalette&&!fullEditor?mask:0,mask);}
        }
    }
    private void fullscreen(boolean full) {
        fullEditor=full;
        if(android.os.Build.VERSION.SDK_INT>=30){
            WindowInsetsController c=getWindow().getInsetsController();
            if(c!=null){if(full){c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);c.hide(WindowInsets.Type.systemBars());}else c.show(WindowInsets.Type.systemBars());}
        }else getWindow().getDecorView().setSystemUiVisibility(full?5894:0);
        updateSystemBarAppearance();
        if(root!=null){if(full)root.setPadding(0,0,0,0);root.requestApplyInsets();}
    }
    private void handleBack(){
        if(applyPending)return;
        if(web==null){finish();return;}
        web.evaluateJavascript("window.onSystemBack && window.onSystemBack()",value->{if(!"true".equals(value))finish();});
    }
    // Legacy callback only; API 33+ uses the registered OnBackInvokedCallback above.
    @android.annotation.SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation") @Override public void onBackPressed(){handleBack();}
    private boolean canReadWallpaper(){return android.os.Build.VERSION.SDK_INT<30||Environment.isExternalStorageManager();}
    private JSONObject personalState(){
        try{return new JSONObject(getSharedPreferences("wallpaper",MODE_PRIVATE).getString("state","{}"));}catch(Exception e){return new JSONObject();}
    }
    private void storePersonal(JSONObject s) throws IOException {
        if(!getSharedPreferences("wallpaper",MODE_PRIVATE).edit().putString("state",s.toString()).commit())throw new IOException("Impossible de sauvegarder les références personnelles");
    }
    private static String token(int home,int lock,String screen){return screen.equals("home")?("home:"+home):(lock>0?"lock:"+lock:"shared:"+home);}
    private JSONObject entry(JSONObject s,String screen) throws Exception {JSONObject e=s.optJSONObject(screen);if(e==null){e=new JSONObject();s.put(screen,e);}return e;}
    private String copyImage(InputStream in) throws IOException {
        String id=UUID.randomUUID().toString();File f=imageFile(id);
        try(OutputStream out=new FileOutputStream(f)){
            byte[] buf=new byte[32768];int n;long size=0;
            while((n=in.read(buf))!=-1){size+=n;if(size>MAX_BYTES)throw new IOException("Image supérieure à 60 Mo");out.write(buf,0,n);}
        }catch(Exception e){f.delete();throw e;}
        try{Bitmap check=decode(f,512);check.recycle();}catch(Exception|OutOfMemoryError e){f.delete();throw e;}
        return id;
    }
    private JSONObject captured(WallpaperManager wm,int which) throws Exception {
        if(!canReadWallpaper())throw new IOException("Autorisation de lecture non accordée");
        ParcelFileDescriptor fd=wm.getWallpaperFile(which);
        if(fd==null)throw new IOException("Fond non lisible (dynamique, animé ou intégré)");
        try(InputStream in=new ParcelFileDescriptor.AutoCloseInputStream(fd)){
            String id=copyImage(in);
            return new JSONObject().put("id",id).put("x",0).put("y",0).put("z",1).put("raw",true);
        }
    }
    private boolean recordExists(JSONObject r){try{return r!=null&&imageFile(r.getString("id")).isFile();}catch(Exception e){return false;}}
    // Called only under personalLock. IDs detect change but do not identify its author.
    private JSONObject reconcile() throws Exception {
        WallpaperManager wm=WallpaperManager.getInstance(this);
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
    private JSONObject checkedRecord(JSONObject q) throws Exception {
        String id=q.getString("id");if(!imageFile(id).isFile())throw new IOException("Image absente");
        double z=q.getDouble("z"),x=q.getDouble("x"),y=q.getDouble("y");
        if(!Double.isFinite(z)||!Double.isFinite(x)||!Double.isFinite(y)||z<0.000001||z>4||Math.abs(x)>10||Math.abs(y)>10)throw new IOException("Cadrage invalide");
        return new JSONObject().put("id",id).put("x",x).put("y",y).put("z",z).put("raw",q.optBoolean("raw"));
    }
    private void setPip(WallpaperManager wm,int which) throws Exception {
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
    private void setRendered(WallpaperManager wm,JSONObject q,int which) throws Exception {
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
    public final class Bridge {
        @JavascriptInterface public void theme(String background,String accent,boolean light){
            if(background==null||accent==null||!background.matches("#[0-9a-fA-F]{6}")||!accent.matches("#[0-9a-fA-F]{6}"))return;
            runOnUiThread(()->{
                if(web==null||isFinishing()||isDestroyed())return;
                int bg=Color.parseColor(background),fg=Color.parseColor(accent);
                root.setBackgroundColor(bg);web.setBackgroundColor(bg);lightPalette=light;
                updateSystemBarAppearance();
                applySpinner.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(fg));
            });
        }
        @JavascriptInterface public String screen(){return screenW+"x"+screenH;}
        @JavascriptInterface public String load(){
            android.content.SharedPreferences p=getSharedPreferences("library",MODE_PRIVATE);
            return p.getString("v2",p.getString("v1","{}"));
        }
        @JavascriptInterface public boolean save(String json){
            if(json==null||json.length()>2000000)return false;
            try{JSONObject q=new JSONObject(json);if(q.optInt("version")!=2||q.optJSONObject("associations")==null)return false;}catch(Exception e){return false;}
            return getSharedPreferences("library",MODE_PRIVATE).edit().putString("v2",json).commit();
        }
        @JavascriptInterface public void fullscreen(boolean full){runOnUiThread(()->MainActivity.this.fullscreen(full));}
        @JavascriptInterface public String personal(){synchronized(personalLock){return personalState().toString();}}
        @JavascriptInterface public void permission(){
            runOnUiThread(()->{
                if(android.os.Build.VERSION.SDK_INT<30||canReadWallpaper()){syncPersonal();return;}
                try{startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,Uri.parse("package:"+getPackageName())));}
                catch(Exception e){try{startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));}catch(Exception ex){emit("onNativeError",ex.toString());}}
            });
        }
        @JavascriptInterface public void syncPersonal(){
            worker.execute(()->{try{synchronized(personalLock){emit("onPersonal",reconcile().toString());}}catch(Exception|OutOfMemoryError e){emit("onPersonal",personalState().toString());}});
        }
        @JavascriptInterface public void adopt(){
            worker.execute(()->{try{synchronized(personalLock){JSONObject s=personalState();s.put("pending",false);s.remove("home");s.remove("lock");storePersonal(s);emit("onPersonal",reconcile().toString());}}catch(Exception e){emit("onNativeError",e.toString());}});
        }
        @JavascriptInterface public boolean setPersonal(String screen,String json){
            synchronized(personalLock){try{
                if(!screen.equals("home")&&!screen.equals("lock"))return false;
                JSONObject r=checkedRecord(new JSONObject(json));r.put("raw",false);
                WallpaperManager wm=WallpaperManager.getInstance(MainActivity.this);
                JSONObject s=personalState();if(s.optBoolean("pending"))return false;
                int h=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM),l=wm.getWallpaperId(WallpaperManager.FLAG_LOCK);
                JSONObject e=entry(s,screen);
                if(e.optBoolean("managed")&&token(h,l,screen).equals(e.optString("token")))return false;
                e.put("record",r).put("token",token(h,l,screen)).put("managed",false).put("safe",true).put("capturedAt",System.currentTimeMillis()).put("status","Référence personnelle importée manuellement");
                storePersonal(s);return true;
            }catch(Exception e){return false;}}
        }
        @JavascriptInterface public void pick(String method){
            runOnUiThread(()->{
                if(picking)return;picking=true;
                Intent i;
                if("gallery".equals(method))i=new Intent(Intent.ACTION_PICK).setType("image/*").setPackage("com.sec.android.gallery3d");
                else if("photo".equals(method)&&android.os.Build.VERSION.SDK_INT>=33)i=new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
                else i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
                try{startActivityForResult(i,PICK);}
                catch(Exception e){
                    try{Intent fallback=android.os.Build.VERSION.SDK_INT>=33&&"gallery".equals(method)?new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*"):new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(fallback,PICK);}
                    catch(Exception ex){picking=false;emit("onNativeError",ex.toString());}
                }
            });
        }
        @JavascriptInterface public void applyPlan(String json){
            runOnUiThread(() -> {
                if (web == null || isDestroyed() || isFinishing() || applyPending) return;
                applyPending=true;
                worker.execute(() -> applyWallpapers(json));
            });
        }

        private void applyWallpapers(String json) {
            try { synchronized(personalLock) {
                JSONObject plan=new JSONObject(json);
                WallpaperManager wm=WallpaperManager.getInstance(MainActivity.this);
                if(!wm.isWallpaperSupported()||!wm.isSetWallpaperAllowed())throw new IOException("Android interdit le changement du fond d’écran.");
                JSONObject s=reconcile();emit("onPersonal",s.toString());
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
                    if(writes==0)runOnUiThread(()->{if(web!=null&&!isFinishing()&&!isDestroyed()&&applyPending)setApplying(true);});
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
                emit("onPersonal",s.toString());
                finishApply("onNativeApplied",writes==0?"Fonds déjà à jour ; aucun écrasement.":"Fonds actualisés ("+writes+" écran"+(writes>1?"s":"")+").");
            }}catch(Exception|OutOfMemoryError e){finishApply("onNativeError",e.toString());}
        }
    }

    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=PICK)return;
        picking=false;
        if(result!=RESULT_OK||data==null||data.getData()==null){emit("onNativeCancelled","");return;}
        Uri uri=data.getData();
        worker.execute(()->{
            String id=UUID.randomUUID().toString(); File f=null;
            try {
                f=imageFile(id);
                try(InputStream in=getContentResolver().openInputStream(uri); OutputStream out=new FileOutputStream(f)){
                    if(in==null)throw new IOException("Image inaccessible");
                    byte[] buf=new byte[32768]; int n;long size=0;
                    while((n=in.read(buf))!=-1){size+=n;if(size>MAX_BYTES)throw new IOException("Image supérieure à 60 Mo");out.write(buf,0,n);}
                }
                // Validate decoder support; keep original bytes unchanged.
                Bitmap check=decode(f,512);check.recycle();
                emit("onNativePicked",id);
            } catch(Exception|OutOfMemoryError e){if(f!=null)f.delete();emit("onNativeError",e.toString());}
        });
    }
    @Override protected void onResume(){super.onResume();if(web!=null)web.evaluateJavascript("window.refreshReal && window.refreshReal()",null);}
    @Override protected void onDestroy(){worker.shutdown();if(web!=null){web.removeJavascriptInterface("Native");web.destroy();web=null;}super.onDestroy();}
}
