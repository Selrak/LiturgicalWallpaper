package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.app.WallpaperManager;
import android.content.ActivityNotFoundException;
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

public class AppActivity extends Activity {
    private static final String ORIGIN = "https://liturgical.local";
    private static final int PICK = 42, PICK_GUIDE = 43, NOTIFY_PERMISSION = 44, BACKUP_EXPORT = 45, BACKUP_RESTORE = 46;
    private static final class GuideReference {final String token;final byte[] bytes;GuideReference(String token,byte[] bytes){this.token=token;this.bytes=bytes;}}
    private volatile GuideReference guideReference;
    private volatile int activeGuideRequest;
    private int pickedGuideRequest;
    private static final long MAX_BYTES = 60L * 1024 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ExecutorService edgeWorker = Executors.newSingleThreadExecutor();
    private final java.util.LinkedHashMap<String,String> edgeCache = new java.util.LinkedHashMap<>(8,.75f,true);
    private volatile int edgeRequest;
    private void imageEdges(String id,int request){
        edgeRequest=request;
        edgeWorker.execute(()->{
            if(request!=edgeRequest)return;
            org.json.JSONArray lines=new org.json.JSONArray();
            try{
                String key;Bitmap b=null;int[] pixels;int w,h;
                synchronized(personalLock){
                    File file=storage.preview(id);
                    key=id+":"+file.length()+":"+file.lastModified();
                    String cached=edgeCache.get(key);
                    if(cached!=null){if(request==edgeRequest)emit("onImageEdges",new JSONObject().put("request",request).put("id",id).put("lines",new org.json.JSONArray(cached)).toString());return;}
                    try{b=store.decode(file,FramingEdges.MAX_SIDE);w=b.getWidth();h=b.getHeight();pixels=new int[w*h];b.getPixels(pixels,0,w,0,0,w,h);}finally{if(b!=null)b.recycle();}
                }
                if(request!=edgeRequest)return;
                for(FramingEdges.Edge e:FramingEdges.detect(pixels,w,h))lines.put(new JSONObject().put("axis",e.axis).put("pos",e.pos).put("start",e.start).put("end",e.end));
                edgeCache.put(key,lines.toString());while(edgeCache.size()>8)edgeCache.remove(edgeCache.keySet().iterator().next());
            }catch(Exception|OutOfMemoryError e){lines=new org.json.JSONArray();}
            if(request==edgeRequest)try{emit("onImageEdges",new JSONObject().put("request",request).put("id",id).put("lines",lines).toString());}catch(Exception ignored){}
        });
    }
    private WebView web;
    private File images;
    private int screenW, screenH;
    private boolean picking = false;
    private boolean fullEditor = false;
    private int editorBottomPx;
    private boolean editorEdgeSequence;
    private final int[] editorRootLocation=new int[2];
    private FrameLayout root;
    private FrameLayout applyOverlay;
    private ProgressBar applySpinner;
    private boolean applyPending;
    private boolean lightPalette;
    private final Object personalLock = WallpaperStore.LOCK;
    // A restore replaces the library under a page that still holds the previous one. Until it reloads,
    // that page must not save: its automatic refresh would erase the restored albums. Under LOCK.
    private static int libraryGeneration=0;
    private int pageGeneration=0;
    private WallpaperStore store;
    private ImageStorage storage;
    private final OriginalTrash originals=new OriginalTrash(this,worker);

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
        store=new WallpaperStore(this,screenW,screenH);
        storage=new ImageStorage(this,store,screenW,screenH);
        getSharedPreferences("automation",MODE_PRIVATE).edit().putInt("screenW",screenW).putInt("screenH",screenH).apply();
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(22,25,30));
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                updateEditorEdge(insets);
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
        GuideExperiment.attach(this, web);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                Uri u=r.getUrl();
                if (!"https".equals(u.getScheme()) || !"liturgical.local".equals(u.getHost()) || (u.getPort()!=-1 && u.getPort()!=443) || !"GET".equals(r.getMethod())) return denied();
                String p=u.getPath();
                try {
                    if ("/index.html".equals(p)) return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
                    if ("/web-import.js".equals(p) || "/app.js".equals(p) || "/engine.js".equals(p) || "/model.js".equals(p) || "/flatpickr.js".equals(p) || "/flatpickr-fr.js".equals(p) || "/calendar-model.js".equals(p) || "/guide-model.js".equals(p) || "/guide-suggestions.js".equals(p) || "/framing-model.js".equals(p) || "/fill-model.js".equals(p)) return new WebResourceResponse("application/javascript","UTF-8",getAssets().open(p.substring(1)));
                    if ("/style.css".equals(p) || "/flatpickr.css".equals(p)) return new WebResourceResponse("text/css","UTF-8",getAssets().open(p.substring(1)));
                    if ("/gold-theme.webp".equals(p)) return new WebResourceResponse("image/webp",null,getAssets().open("gold-theme.webp"));
                    GuideReference guide=guideReference;
                    if(guide!=null && ("/guide-reference/"+guide.token).equals(p)) {
                        java.util.Map<String,String> headers=java.util.Collections.singletonMap("Cache-Control","no-store");
                        return new WebResourceResponse("image/jpeg",null,200,"OK",headers,new ByteArrayInputStream(guide.bytes));
                    }
                    if ("/saved-guide-reference/home".equals(p)||"/saved-guide-reference/lock".equals(p)) {
                        android.util.AtomicFile saved=guideReferenceFile(p.endsWith("/home")?"home":"lock");
                        return new WebResourceResponse("image/jpeg",null,200,"OK",java.util.Collections.singletonMap("Cache-Control","no-store"),saved.openRead());
                    }
                    if (p!=null && (p.startsWith("/image/")||p.startsWith("/thumb/"))) {
                        boolean small=p.startsWith("/thumb/");
                        File f=storage.preview(p.substring(7));
                        Bitmap preview; synchronized(personalLock){preview=decode(f,small?720:2048);}
                        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                        // Preserve the oriented source colours for the editor tools. Thumbnails keep their normal encoding.
                        boolean lossless=preview.hasAlpha()||(!small&&"1".equals(u.getQueryParameter("pixels")));
                        try {preview.compress(lossless?Bitmap.CompressFormat.PNG:Bitmap.CompressFormat.JPEG,94,bytes);} finally {preview.recycle();}
                        return new WebResourceResponse(lossless?"image/png":"image/jpeg",null,200,"OK",java.util.Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(bytes.toByteArray()));
                    }
                } catch(Exception ignored) {}
                return denied();
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        createApplyOverlay();
        setContentView(root);
        if(android.os.Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::handleBack);
        if(!getSharedPreferences("app",MODE_PRIVATE).getBoolean("storage_cache_v1",false)){
            web.clearCache(true);getSharedPreferences("app",MODE_PRIVATE).edit().putBoolean("storage_cache_v1",true).apply();
        }
        if(state==null)receiveShare(getIntent());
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
    private File imageFile(String id) throws IOException {return store.imageFile(id);}
    private void emit(String method, String value) {
        runOnUiThread(() -> { if (!isFinishing() && !isDestroyed() && web!=null) web.evaluateJavascript("window."+method+"("+JSONObject.quote(value)+")",null); });
    }
    private android.util.AtomicFile guideReferenceFile(String screen){
        if(!"home".equals(screen)&&!"lock".equals(screen))throw new IllegalArgumentException("Invalid screen");
        return new android.util.AtomicFile(new File(getFilesDir(),"guide-reference-"+screen+".jpg"));
    }
    private void emitGuide(String method,int request,String key,String value){
        try{emit(method,new JSONObject().put("request",request).put(key,value).toString());}catch(Exception ignored){}
    }
    private Bitmap decode(File f,int limit) throws IOException {return store.decode(f,limit);}
    private void updateSystemBarAppearance(){
        if(android.os.Build.VERSION.SDK_INT>=30){
            WindowInsetsController c=getWindow().getInsetsController();
            if(c!=null){int mask=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(lightPalette&&!fullEditor?mask:0,mask);}
        }
    }
    // Do not exclude system gestures. Ignore only app touch sequences starting in the
    // bottom system-gesture area while editing; the system still receives the swipe.
    private void updateEditorEdge(WindowInsets insets){
        float density=getResources().getDisplayMetrics().density;
        int px=Math.round(24*density);
        if(insets!=null&&android.os.Build.VERSION.SDK_INT>=30){
            px=Math.max(px,insets.getInsetsIgnoringVisibility(WindowInsets.Type.navigationBars()).bottom);
            px=Math.max(px,insets.getInsets(WindowInsets.Type.mandatorySystemGestures()).bottom);
        }else if(insets!=null&&android.os.Build.VERSION.SDK_INT>=29){
            px=Math.max(px,insets.getMandatorySystemGestureInsets().bottom);
        }
        editorBottomPx=px;
        if(fullEditor&&web!=null)web.evaluateJavascript("window.onEditorEdge && window.onEditorEdge("+Math.ceil(px/density)+")",null);
    }
    @Override public boolean dispatchTouchEvent(android.view.MotionEvent event){
        int action=event.getActionMasked();
        if(action==android.view.MotionEvent.ACTION_DOWN){
            editorEdgeSequence=false;
            if(fullEditor&&root!=null&&root.getHeight()>0){
                root.getLocationOnScreen(editorRootLocation);
                float bottom=editorRootLocation[1]+root.getHeight();
                editorEdgeSequence=event.getRawY()>=bottom-editorBottomPx;
            }
        }
        if(editorEdgeSequence){
            if(action==android.view.MotionEvent.ACTION_UP||action==android.view.MotionEvent.ACTION_CANCEL)editorEdgeSequence=false;
            return true;
        }
        return super.dispatchTouchEvent(event);
    }
    private void fullscreen(boolean full) {
        fullEditor=full;
        if(root!=null)updateEditorEdge(root.getRootWindowInsets());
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
    private boolean canReadWallpaper(){return store.canReadWallpaper();}
    private JSONObject personalState(){return store.personalState();}
    private void storePersonal(JSONObject s) throws IOException {store.storePersonal(s);}
    private static String token(int h,int l,String screen){return WallpaperStore.token(h,l,screen);}
    private JSONObject entry(JSONObject s,String screen) throws Exception {return store.entry(s,screen);}
    private JSONObject reconcile() throws Exception {return store.reconcile();}
    private JSONObject checkedRecord(JSONObject q) throws Exception {return store.checkedRecord(q);}
    private static final int WEB_PICK=47;
    private volatile Intent incoming;
    private boolean libraryReady;

    private void receiveShare(Intent intent){
        if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction()))return;
        if(incoming!=null){android.widget.Toast.makeText(this,"Un partage est déjà en attente.",android.widget.Toast.LENGTH_LONG).show();return;}
        incoming=intent;
        if(libraryReady)emit("showSharedImport","");
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        receiveShare(intent);
    }
    private void webResult(InputStream stream,String page,String url,boolean keep)throws Exception{
        String id;
        synchronized(personalLock){id=storage.stage(stream);}
        try{
            if(isDestroyed()||isFinishing()){storage.discard(id);return;}
            emit("onWebImage",new JSONObject().put("id",id)
                .put("keep",keep).put("page",WebSource.url(page)).put("image",WebSource.url(url)).toString());
        }catch(Exception e){storage.discard(id);throw e;}
    }
    public final class Bridge {
        @JavascriptInterface public void shareReady(){runOnUiThread(()->{
            libraryReady=true;
            if(incoming!=null)emit("showSharedImport","");
        });}
        @JavascriptInterface public String shareInfo(){
            Intent i=incoming;
            if(i==null)return "";
            return i.getData()==null?i.getStringExtra("link"):"image";
        }
        @JavascriptInterface public String shareLink(){
            Intent i=incoming;
            return i==null?"":WebSource.url(i.getStringExtra("link"));
        }
        @JavascriptInterface public void dismissShare(){incoming=null;}
        @JavascriptInterface public void acceptShare(){
            Intent i=incoming;incoming=null;
            if(i==null||i.getData()==null){emit("onWebError","Partage expiré.");return;}
            worker.execute(()->{
                try(InputStream in=getContentResolver().openInputStream(i.getData())){
                    if(in==null)throw new IOException();
                    webResult(in,i.getStringExtra("link"),"",true);
                }catch(Exception|OutOfMemoryError e){emit("onWebError","Image partagée inaccessible ou trop grande.");}
            });
        }
        @JavascriptInterface public void browse(String link,String query){
            runOnUiThread(()->{
                try{
                    startActivityForResult(new Intent(AppActivity.this,WebImportActivity.class)
                        .putExtra("link",WebSource.url(link)).putExtra("query",query).putExtra("shared",!WebSource.url(link).isEmpty()),WEB_PICK);
                }catch(Exception e){emit("onWebError","Navigateur indisponible.");}
            });
        }
        @JavascriptInterface public void browsePhoto(String id,boolean tineye,String title){
            if(id==null||!id.matches(BackupFormat.UUID)){emit("onWebError","Image invalide.");return;}
            worker.execute(()->{
                try{
                    Bitmap copy;
                    synchronized(WallpaperStore.LOCK){copy=store.decode(store.imageFile(id),1600);}
                    File file;
                    try{file=LookupProvider.copy(AppActivity.this,copy);}
                    finally{copy.recycle();}
                    runOnUiThread(()->{
                        if(isDestroyed()||isFinishing()){file.delete();return;}
                        try{
                            startActivityForResult(new Intent(AppActivity.this,WebImportActivity.class)
                                .putExtra("visual",file.getName()).putExtra("tineye",tineye).putExtra("query",title),WEB_PICK);
                        }catch(RuntimeException e){file.delete();emit("onWebError","Recherche indisponible.");}
                    });
                }catch(Exception|OutOfMemoryError ex){emit("onWebError","Copie de recherche inaccessible.");}
            });
        }
        @JavascriptInterface public boolean hasLens(){return LookupProvider.hasLens(AppActivity.this);}
        @JavascriptInterface public void searchCopy(String id,boolean lens){
            if(id==null||!id.matches(BackupFormat.UUID))return;
            worker.execute(()->{
                try{LookupProvider.send(AppActivity.this,id,store,lens);}
                catch(Exception|OutOfMemoryError e){runOnUiThread(()->android.widget.Toast.makeText(AppActivity.this,
                    "Préparation de la copie impossible.",android.widget.Toast.LENGTH_LONG).show());}
            });
        }
        @JavascriptInterface public void sourceLink(String link,boolean copy){
            String url=WebSource.url(link);if(url.isEmpty())return;
            runOnUiThread(()->{
                if(copy)getSystemService(android.content.ClipboardManager.class).setPrimaryClip(android.content.ClipData.newPlainText("Source",url));
                else try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));}
                catch(ActivityNotFoundException e){android.widget.Toast.makeText(AppActivity.this,"Aucun navigateur.",android.widget.Toast.LENGTH_SHORT).show();}
            });
        }
        /** Screen to reopen after an icon restart, read once. */
        @JavascriptInterface public String reopenScreen(){String s=getIntent().getStringExtra("reopen");getIntent().removeExtra("reopen");return s==null?"":s;}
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
        // Separate editor-only state: no library write and no rescheduling.
        @JavascriptInterface public String loadGuideTools(){
            android.content.SharedPreferences prefs=getSharedPreferences("framing_guides",MODE_PRIVATE);
            String current=prefs.getString("tool_positions_v2",null);
            if(current!=null)return current;
            try{
                JSONObject old=new JSONObject(prefs.getString("tool_positions","{}")),next=new JSONObject();
                for(String id:new String[]{"guideImport","guideUndo","guideRedo","guideDelete","guideClear","guideCancel","guideSave"}){
                    int n=old.optInt(id,-1);
                    if(n>=0&&n<=20&&(n<3||n>=18||n%3!=1))next.put(id,Math.round((n/3)*10f/6f)*3+n%3);
                }
                return next.toString();
            }catch(Exception e){return "{}";}
        }
        @JavascriptInterface public boolean saveGuideTools(String json){
            if(json==null||json.length()>2000)return false;
            try{JSONObject q=new JSONObject(json);java.util.HashSet<Integer> used=new java.util.HashSet<>();
                for(String id:new String[]{"guideImport","guideUndo","guideRedo","guideDelete","guideClear","guideCancel","guideSave","guideSuggest"}){
                    int n=q.getInt(id);if(n<0||n>32||(n>=3&&n<30&&n%3==1)||!used.add(n))return false;
                }
                return getSharedPreferences("framing_guides",MODE_PRIVATE).edit().putString("tool_positions_v2",json).commit();
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public String loadGuides(){return getSharedPreferences("framing_guides",MODE_PRIVATE).getString("v1","{}");}
        @JavascriptInterface public boolean saveGuides(String json){
            if(json==null||json.length()>40000)return false;
            try{JSONObject q=new JSONObject(json);for(String screen:new String[]{"home","lock"}){
                JSONObject profile=q.getJSONObject(screen);org.json.JSONArray regions=profile.getJSONArray("regions");
                if(regions.length()>80)return false;
                for(int i=0;i<regions.length();i++){JSONObject r=regions.getJSONObject(i);
                    double x=r.getDouble("x"),y=r.getDouble("y"),w=r.getDouble("w"),h=r.getDouble("h");
                    if(!Double.isFinite(x)||!Double.isFinite(y)||!Double.isFinite(w)||!Double.isFinite(h)||x<0||y<0||w<=0||h<=0||x+w>1.000001||y+h>1.000001)return false;
                }
            }}catch(Exception e){return false;}
            return getSharedPreferences("framing_guides",MODE_PRIVATE).edit().putString("v1",json).commit();
        }
        @JavascriptInterface public boolean hasSavedGuideReference(String screen){
            try{return guideReferenceFile(screen).getBaseFile().exists();}catch(Exception e){return false;}
        }
        @JavascriptInterface public boolean saveGuideReference(String screen,String token){
            GuideReference ref=guideReference;
            if(ref==null||!ref.token.equals(token))return false;
            android.util.AtomicFile file;
            try{file=guideReferenceFile(screen);}catch(Exception e){return false;}
            FileOutputStream out=null;
            try{out=file.startWrite();out.write(ref.bytes);file.finishWrite(out);return true;}
            catch(Exception e){if(out!=null)file.failWrite(out);return false;}
        }
        private File guideVersion(String id){return new File(new File(getCacheDir(),"guide-history"),id+".jpg");}
        private void copy(InputStream from,OutputStream to) throws IOException{byte[] block=new byte[65536];for(int n;(n=from.read(block))>0;)to.write(block,0,n);}
        /** Copies the current capture for Undo. Returns its id, "" when there is none, null when the copy failed. */
        @JavascriptInterface public String keepGuideReference(String screen){
            try{
                File current=guideReferenceFile(screen).getBaseFile();
                if(!current.exists())return "";
                String id=UUID.randomUUID().toString();File kept=guideVersion(id);kept.getParentFile().mkdirs();
                try(InputStream in=guideReferenceFile(screen).openRead();OutputStream out=new FileOutputStream(kept)){copy(in,out);}
                return id;
            }catch(Exception e){return null;}
        }
        /** Puts back a kept capture; "" removes the capture of this screen. */
        @JavascriptInterface public boolean restoreGuideReference(String screen,String id){
            android.util.AtomicFile file;
            try{file=guideReferenceFile(screen);}catch(Exception e){return false;}
            if("".equals(id)){file.delete();return !file.getBaseFile().exists();}
            if(id==null||!id.matches(BackupFormat.UUID))return false;
            FileOutputStream out=null;
            try(InputStream in=new FileInputStream(guideVersion(id))){out=file.startWrite();copy(in,out);file.finishWrite(out);return true;}
            catch(Exception e){if(out!=null)file.failWrite(out);return false;}
        }
        @JavascriptInterface public void clearGuideHistory(){Backup.deleteTree(new File(getCacheDir(),"guide-history"));}
        @JavascriptInterface public void clearGuideReference(){activeGuideRequest=0;guideReference=null;}
        @JavascriptInterface public void pickGuideReference(int request){
            runOnUiThread(()->{
                if(request<=0)return;
                if(picking){emitGuide("onGuideReferenceError",request,"message","Sélecteur déjà ouvert.");return;}
                activeGuideRequest=request;pickedGuideRequest=request;picking=true;
                try{
                    Intent i=android.os.Build.VERSION.SDK_INT>=33?new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*"):new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
                    startActivityForResult(i,PICK_GUIDE);
                }catch(Exception e){
                    try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE),PICK_GUIDE);}
                    catch(Exception ex){picking=false;activeGuideRequest=0;emitGuide("onGuideReferenceError",request,"message","Sélecteur indisponible.");}
                }
            });
        }
        @JavascriptInterface public String load(){
            try{synchronized(personalLock){pageGeneration=libraryGeneration;return FramingData.migrateStored(AppActivity.this);}}catch(Exception e){throw new IllegalStateException("Migration des cadrages refusée ; données conservées",e);}
        }
        @JavascriptInterface public boolean save(String json){
            if(json==null||json.length()>8000000)return false;
            try{JSONObject q=new JSONObject(json);if(q.optInt("version")!=4||q.optJSONObject("associations")==null)return false;json=FramingData.library(json);}catch(Exception e){return false;}
            synchronized(personalLock){
                if(pageGeneration!=libraryGeneration)return false;
                try{
                    java.util.Set<String> old=ImageStorage.refs(ImageStorage.library(AppActivity.this));
                    for(String id:ImageStorage.refs(json))if(storage.isStaged(id))return false;
                    boolean ok=getSharedPreferences("library",MODE_PRIVATE).edit().putString("v2",json).commit();
                    if(ok){old.removeAll(ImageStorage.refs(json));ImageStorage.removeReleased(AppActivity.this,old);AutomationSchedule.ensure(AppActivity.this,false);}return ok;
                }catch(Exception e){return false;}
            }
        }
        @JavascriptInterface public void detectImageEdges(String id,int request){if(id!=null&&id.matches(BackupFormat.UUID))imageEdges(id,request);}
        @JavascriptInterface public void cancelImageEdges(int request){edgeRequest=request;}
        @JavascriptInterface public boolean magnetEnabled(){return getSharedPreferences("framing_guides",MODE_PRIVATE).getBoolean("magnet_enabled",true);}
        @JavascriptInterface public boolean setMagnetEnabled(boolean value){return getSharedPreferences("framing_guides",MODE_PRIVATE).edit().putBoolean("magnet_enabled",value).commit();}
        @JavascriptInterface public boolean stagedImage(String id){synchronized(personalLock){return storage.isStaged(id);}}
        @JavascriptInterface public void discardImage(String id){worker.execute(()->{synchronized(personalLock){originals.forget(id);storage.discard(id);}});}
        @JavascriptInterface public void saveImport(String json,boolean full){
            worker.execute(()->{
                try{synchronized(personalLock){
                    if(json==null||json.length()>2000000||new JSONObject(json).optInt("version")!=4)throw new IOException("Bibliothèque invalide");
                    java.util.Set<String> ids=ImageStorage.refs(json);
                    var candidates=originals.prepare(ids,storage);
                    String result=storage.saveImport(json,full);
                    for(String id:ids)originals.forget(id);
                    try{AutomationSchedule.ensure(AppActivity.this,false);}catch(Exception ignored){}
                    emit("onImportSaved",result);
                    originals.offer(candidates,full);
                }}catch(Exception|OutOfMemoryError e){emit("onImportFailed",e.toString());}
            });
        }
        @JavascriptInterface public boolean optimizeNew(){return storage.optimizeNew();}
        @JavascriptInterface public boolean setOptimizeNew(boolean on){return storage.setOptimizeNew(on);}
        @JavascriptInterface public void storageAction(String action,String id){
            if("clearCache".equals(action)){
                runOnUiThread(()->{
                    if(web!=null)web.clearCache(true);
                    worker.execute(()->{try{synchronized(personalLock){Backup.deleteTree(new File(getCacheDir(),"restore"));emit("onStorageStats",storage.stats().toString());}}catch(Exception|OutOfMemoryError e){emit("onStorageError",e.toString());}});
                });return;
            }
            worker.execute(()->{
                try{synchronized(personalLock){
                    switch(action){
                        case "stats":break;
                        case "orphans":storage.cleanOrphans();break;
                        case "dedup":emit("onStorageLibrary",storage.deduplicate());break;
                        case "plan":emit("onStoragePlan",storage.plan(id==null?"":id).toString());return;
                        case "cancel":storage.cancelPlan();break;
                        case "optimize":emit("onStorageNotice",Long.toString(storage.applyPlan()));break;
                        default:throw new IOException("Action inconnue");
                    }
                    emit("onStorageStats",storage.stats().toString());
                }}catch(Exception|OutOfMemoryError e){emit("onStorageError",e.toString());}
            });
        }
        @JavascriptInterface public String loadRotation(){return AutomationSchedule.rotation(AppActivity.this);}
        /** Real rotation only (Aujourd’hui); also reschedules for an hourly album deadline. */
        @JavascriptInterface public boolean saveRotation(String json,String due){
            synchronized(personalLock){if(pageGeneration!=libraryGeneration)return false;boolean ok=AutomationSchedule.saveRotation(AppActivity.this,json,due);if(ok)AutomationSchedule.ensure(AppActivity.this,false);return ok;}
        }
        @JavascriptInterface public void pickMany(String method){pickImages(method,true);}
        @JavascriptInterface public void fullscreen(boolean full){runOnUiThread(()->AppActivity.this.fullscreen(full));}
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
            worker.execute(()->{try{synchronized(personalLock){JSONObject s=personalState();s.put("pending",false);for(String t:new String[]{"home","lock"}){JSONObject e=entry(s,t);e.put("managed",false).put("safe",false);e.remove("token");}storePersonal(s);emit("onPersonal",reconcile().toString());}}catch(Exception e){emit("onNativeError",e.toString());}});
        }
        @JavascriptInterface public boolean setPersonal(String screen,String json){
            synchronized(personalLock){try{return storage.savePersonalImport(json,value->savePersonalRecord(screen,value));}catch(Exception|OutOfMemoryError e){return false;}}
        }
        private boolean savePersonalRecord(String screen,String json){
            try{
                if(!screen.equals("home")&&!screen.equals("lock"))return false;
                JSONObject r=checkedRecord(new JSONObject(json));r.put("raw",false);
                WallpaperManager wm=WallpaperManager.getInstance(AppActivity.this);
                JSONObject s=personalState();if(s.optBoolean("pending"))return false;
                int h=wm.getWallpaperId(WallpaperManager.FLAG_SYSTEM),l=wm.getWallpaperId(WallpaperManager.FLAG_LOCK);
                JSONObject e=entry(s,screen);
                if(e.optBoolean("managed")&&token(h,l,screen).equals(e.optString("token")))return false;
                e.put("record",r).put("token",token(h,l,screen)).put("managed",false).put("safe",true).put("capturedAt",System.currentTimeMillis()).put("status","Référence personnelle importée manuellement");
                storePersonal(s);return true;
            }catch(Exception e){return false;}
        }
        @JavascriptInterface public void pick(String method){pickImages(method,false);}
        @JavascriptInterface public long trialRemaining(){return AutomationSchedule.trialRemaining(AppActivity.this);}
        @JavascriptInterface public String trialColor(){return AutomationSchedule.trialColor(AppActivity.this);}
        @JavascriptInterface public void tryPlan(String json){submitPlan(json,true,false);}
        @JavascriptInterface public void stopTrial(String json){submitPlan(json,false,true);}
        @JavascriptInterface public void applyPlan(String json){submitPlan(json,false,false);}

        private void submitPlan(String json,boolean trial,boolean stop){
            runOnUiThread(() -> {
                if (web == null || isDestroyed() || isFinishing() || applyPending) return;
                applyPending=true;
                worker.execute(() -> applyWallpapers(json,trial,stop));
            });
        }

        private void applyWallpapers(String json,boolean trial,boolean stop) {
            try { synchronized(personalLock) {
                long left=AutomationSchedule.trialRemaining(AppActivity.this);
                if(!trial&&!stop&&left>0){
                    finishApply("onNativeApplied","Essai en cours.");
                    return;
                }
                int writes=store.apply(json,()->runOnUiThread(()->{
                    if(web!=null&&!isFinishing()&&!isDestroyed()&&applyPending)setApplying(true);
                }),trial);
                if(!trial&&left!=0)AutomationSchedule.clearTrial(AppActivity.this);
                emit("onPersonal",personalState().toString());
                String text=trial?"Essai en cours sur les deux écrans.":left!=0?"Fonds du jour rétablis.":
                        writes==0?"Fonds déjà à jour ; aucun écrasement.":"Fonds actualisés ("+writes+" écran"+(writes>1?"s":"")+").";
                finishApply("onNativeApplied",text);
            }}catch(Exception|OutOfMemoryError e){
                emit("onPersonal",personalState().toString());
                finishApply("onNativeError",e.toString());
            }
        }
        @JavascriptInterface public String notificationStatus(){return LiturgicalNotification.status(AppActivity.this);}
        @JavascriptInterface public boolean notificationConfigure(String json){return json!=null&&json.length()<1024&&LiturgicalNotification.configure(AppActivity.this,json);}
        @JavascriptInterface public boolean notificationUpdate(String json,boolean manual){return json!=null&&json.length()<4096&&LiturgicalNotification.publish(AppActivity.this,json,manual?"manual":"real");}
        @JavascriptInterface public void notificationPermission(){runOnUiThread(()->{
            if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED)
                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},NOTIFY_PERMISSION);
            else notificationSettings();
        });}
        @JavascriptInterface public void notificationSettings(){runOnUiThread(()->{try{startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));}catch(Exception ignored){}});}
        @JavascriptInterface public void notificationDndSettings(){runOnUiThread(()->{
            try{startActivity(new Intent(Settings.ACTION_ZEN_MODE_PRIORITY_SETTINGS));}
            catch(ActivityNotFoundException|SecurityException e){
                try{startActivity(new Intent(Settings.ACTION_SOUND_SETTINGS));}
                catch(ActivityNotFoundException|SecurityException unavailable){notificationSettings();}
            }
        });}
        /** Same presentation as the notification, independent of its activation. */
        @JavascriptInterface public void widgetUpdate(String json){if(json!=null&&json.length()<4096)LiturgicalWidget.update(AppActivity.this,json);}
        // Backup: export to a file the user chooses; restore replaces everything after a safety backup.
        @JavascriptInterface public void backupExport(){runOnUiThread(()->{
            String name="fond-liturgique-"+new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.FRANCE).format(new java.util.Date())+".zip";
            try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/zip").putExtra(Intent.EXTRA_TITLE,name),BACKUP_EXPORT);}
            catch(Exception e){emit("onBackupResult","Erreur : "+e.getMessage());}
        });}
        @JavascriptInterface public void backupRestore(){runOnUiThread(()->{
            try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/zip","application/x-zip-compressed","application/octet-stream"}),BACKUP_RESTORE);}
            catch(Exception e){emit("onBackupResult","Erreur : "+e.getMessage());}
        });}
        @JavascriptInterface public void backupUndo(){
            File f=Backup.safetyFile(AppActivity.this);
            if(!f.isFile()){emit("onBackupResult","Aucune sauvegarde de sécurité.");return;}
            worker.execute(()->{try(InputStream in=new FileInputStream(f)){restoreFrom(in);}catch(Exception e){emit("onBackupResult","Erreur : "+e.getMessage());}});
        }
        /** Date of the safety backup made before the last restore, or "". */
        @JavascriptInterface public String backupSafety(){File f=Backup.safetyFile(AppActivity.this);return f.isFile()?new java.text.SimpleDateFormat("d MMMM yyyy 'à' HH:mm",java.util.Locale.FRANCE).format(new java.util.Date(f.lastModified())):"";}
        @JavascriptInterface public String appVersion(){return versionName();}
        /** Opens only the project's own pages (issues, privacy) in the browser. */
        @JavascriptInterface public void openLink(String url){
            if(url==null||!url.startsWith("https://github.com/Selrak/LiturgicalWallpaper"))return;
            runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception ignored){}});
        }
        // Developer mode: diagnostics in the app and the test lock widgets in the widget list.
        @JavascriptInterface public boolean developer(){return getSharedPreferences("app",MODE_PRIVATE).getBoolean("developer",false);}
        @JavascriptInterface public boolean setDeveloper(boolean on){
            boolean ok=getSharedPreferences("app",MODE_PRIVATE).edit().putBoolean("developer",on).commit();
            for(Class<?> t:new Class<?>[]{LiturgicalWidget.LockA.class,LiturgicalWidget.LockB.class})
                getPackageManager().setComponentEnabledSetting(new android.content.ComponentName(AppActivity.this,t),on?android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED:android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED,android.content.pm.PackageManager.DONT_KILL_APP);
            return ok;
        }
        /** The changing app icon is a One UI behaviour: only offered when Samsung's launcher is the home app. */
        @JavascriptInterface public boolean dynamicIconSupported(){return LauncherIcon.supported(AppActivity.this);}
        @JavascriptInterface public String automationStatus(){return AutomationSchedule.status(AppActivity.this);}
        @JavascriptInterface public boolean automationTest(String date,String kind,int minutes){
            try{return AutomationSchedule.test(AppActivity.this,date,kind,minutes);}catch(Exception e){return false;}
        }
        @JavascriptInterface public void automationCancel(){AutomationSchedule.cancelTest(AppActivity.this);}
    }

    private Intent multiple(Intent i,boolean many){
        if(!many)return i;
        if(MediaStore.ACTION_PICK_IMAGES.equals(i.getAction()))return i.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX,100);
        return i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
    }
    private void pickImages(String method,boolean many){
        runOnUiThread(()->{
            if(picking)return;picking=true;
            Intent i;
            if("gallery".equals(method))i=new Intent(Intent.ACTION_PICK).setType("image/*").setPackage("com.sec.android.gallery3d");
            else if("photo".equals(method)&&android.os.Build.VERSION.SDK_INT>=33)i=new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
            else i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
            try{startActivityForResult(multiple(i,many),PICK);}
            catch(Exception e){
                try{Intent fallback=android.os.Build.VERSION.SDK_INT>=33&&"gallery".equals(method)?new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*"):new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(multiple(fallback,many),PICK);}
                catch(Exception ex){picking=false;emit("onNativeError",ex.toString());}
            }
        });
    }
    private String versionName(){try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}catch(Exception e){return "";}}
    private void restoreFrom(InputStream in) throws Exception {
        File staged=new File(getCacheDir(),"restore");
        try{synchronized(personalLock){staged=Backup.stage(this,in);Backup.writeSafety(this,versionName());Backup.apply(this,staged);libraryGeneration++;}}
        finally{Backup.deleteTree(staged);}
        runOnUiThread(()->{
            AutomationSchedule.ensure(this,false);
            android.widget.Toast.makeText(this,"Sauvegarde restaurée. L’état précédent est gardé comme sauvegarde de sécurité.",android.widget.Toast.LENGTH_LONG).show();
            if(web!=null)web.reload();
        });
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request==WEB_PICK){
            if(result!=RESULT_OK||data==null){emit("onWebCancelled","");return;}
            String token=data.getStringExtra("file");
            if(token==null||!token.matches("web-[0-9a-f-]{36}")){emit("onWebError","Résultat invalide.");return;}
            File f=new File(getCacheDir(),token);
            worker.execute(()->{
                try(InputStream in=new FileInputStream(f)){
                    webResult(in,data.getStringExtra("page"),data.getStringExtra("image"),data.getBooleanExtra("keep",false));
                }catch(Exception|OutOfMemoryError e){emit("onWebError","Impossible de préparer cette image.");}
                finally{f.delete();}
            });
            return;
        }
        if(request==BACKUP_EXPORT||request==BACKUP_RESTORE){
            if(result!=RESULT_OK||data==null||data.getData()==null){emit("onBackupResult","Annulé.");return;}
            Uri uri=data.getData();
            worker.execute(()->{
                try{
                    if(request==BACKUP_EXPORT){
                        try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException("Fichier inaccessible");synchronized(personalLock){Backup.write(this,out,versionName());}}
                        emit("onBackupResult","Sauvegarde enregistrée.");
                    }else try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IOException("Fichier inaccessible");restoreFrom(in);}
                }catch(Exception|OutOfMemoryError e){emit("onBackupResult","Erreur : "+e.getMessage());}
            });
            return;
        }
        if(request==PICK_GUIDE){
            picking=false;final int requestId=pickedGuideRequest;
            if(activeGuideRequest!=requestId||requestId<=0)return;
            if(result!=RESULT_OK||data==null||data.getData()==null){activeGuideRequest=0;emitGuide("onGuideReferenceError",requestId,"message","Import annulé.");return;}
            Uri uri=data.getData();
            worker.execute(()->{
                try{
                    Bitmap bitmap=ImageDecoder.decodeBitmap(ImageDecoder.createSource(getContentResolver(),uri),(decoder,info,source)->{
                        int w=info.getSize().getWidth(),h=info.getSize().getHeight();
                        double scale=Math.min(1.0,4096.0/Math.max(w,h));
                        decoder.setTargetSize(Math.max(1,(int)Math.round(w*scale)),Math.max(1,(int)Math.round(h*scale)));
                        decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                    });
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                    try{if(!bitmap.compress(Bitmap.CompressFormat.JPEG,90,bytes))throw new IOException("Capture illisible");}finally{bitmap.recycle();}
                    String token=UUID.randomUUID().toString();
                    if(isDestroyed()||isFinishing()||activeGuideRequest!=requestId)return;
                    guideReference=new GuideReference(token,bytes.toByteArray());
                    emitGuide("onGuideReference",requestId,"token",token);
                }catch(Exception|OutOfMemoryError e){if(activeGuideRequest==requestId){guideReference=null;activeGuideRequest=0;emitGuide("onGuideReferenceError",requestId,"message","Capture inaccessible ou non décodable.");}}
            });
            return;
        }
        if(request!=PICK)return;
        picking=false;
        java.util.ArrayList<Uri> uris=new java.util.ArrayList<>();
        if(result==RESULT_OK&&data!=null){
            android.content.ClipData clip=data.getClipData();
            if(clip!=null)for(int k=0;k<clip.getItemCount();k++){Uri u=clip.getItemAt(k).getUri();if(u!=null&&!uris.contains(u))uris.add(u);}
            else if(data.getData()!=null)uris.add(data.getData());
        }
        if(uris.isEmpty()){emit("onNativeCancelled","");return;}
        worker.execute(()->{
            // Stage each original privately; a picked list is all-or-nothing.
            java.util.ArrayList<String> ids=new java.util.ArrayList<>();
            try {synchronized(personalLock){
                for(Uri uri:uris){
                    try(InputStream in=getContentResolver().openInputStream(uri)){
                        if(in==null)throw new IOException("Image inaccessible");
                        String id=storage.stage(in);
                        ids.add(id);
                        originals.remember(id,uri);
                    }
                }
                if(isDestroyed()||isFinishing()){for(String id:ids)storage.discard(id);return;}
                emit("onNativePicked",new org.json.JSONArray(ids).toString());
            }} catch(Exception|OutOfMemoryError e){
                synchronized(personalLock){for(String id:ids)storage.discard(id);}
                emit("onNativeError",e.toString());
            }
        });
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){super.onRequestPermissionsResult(request,permissions,grants);if(request==NOTIFY_PERMISSION&&web!=null)web.evaluateJavascript("window.refreshNotification && window.refreshNotification("+(grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)+")",null);}
    @Override protected void onResume(){super.onResume();AutomationSchedule.foreground=true;LiturgicalNotification.ensureReminder(this);AutomationSchedule.ensure(this,false);if(web!=null)web.evaluateJavascript("window.refreshReal && window.refreshReal()",null);}
    @Override protected void onPause(){AutomationSchedule.foreground=false;super.onPause();}
    // The launcher icon changes only while the screen is not visible, otherwise Android would close it.
    @Override protected void onStart(){super.onStart();LauncherIcon.uiVisible=true;LauncherIcon.onDeferred=this::requestIconRestart;}
    /** Changing the launcher alias closes this screen: if the UI is idle, restart it on the same screen right away. */
    private void requestIconRestart(){runOnUiThread(()->tryIconRestart(0));}
    // Busy (wallpapers being applied after a date change) is transient: retry, up to 30 s, while the icon still waits.
    private void tryIconRestart(int attempt){
        if(web==null||isFinishing()||!LauncherIcon.uiVisible||!LauncherIcon.hasPending(this))return;
        web.evaluateJavascript("window.iconRestartScreen ? window.iconRestartScreen() : ''",value->{
            String screen=value==null?"":value.replace("\"","");
            if(screen.isEmpty()||screen.equals("null")){
                if(attempt<40)new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->tryIconRestart(attempt+1),750);
                return; // still editing after 30 s: the icon waits until the app is left
            }
            final android.content.Context app=getApplicationContext();
            if(!LauncherIcon.applyPendingNow(app))return;
            reopenWhenClosed(app,screen,0);
        });
    }
    /** Android closes the task launched from the old icon: reopen only once it is gone, in a fresh task, without animation. */
    private static void reopenWhenClosed(android.content.Context app,String screen,int attempt){
        android.app.ActivityManager am=app.getSystemService(android.app.ActivityManager.class);
        boolean gone=am==null||am.getAppTasks().isEmpty();
        android.os.Handler h=new android.os.Handler(android.os.Looper.getMainLooper());
        if(!gone&&attempt<30){h.postDelayed(()->reopenWhenClosed(app,screen,attempt+1),100);return;}
        Intent i=new Intent(app,AppActivity.class).putExtra("reopen",screen).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try{app.startActivity(i,android.app.ActivityOptions.makeCustomAnimation(app,0,0).toBundle());}
        catch(Exception e){AutomationSchedule.log(app,System.currentTimeMillis(),"icône","Réouverture : "+e);}
        AutomationSchedule.log(app,System.currentTimeMillis(),"icône","Réouverture après "+(attempt*100)+" ms"+(gone?"":" (ancienne tâche encore présente)"));
        h.postDelayed(()->LiturgicalNotification.repostAfterIconChange(app),500);
    }
    @Override protected void onStop(){
        LauncherIcon.uiVisible=false;LauncherIcon.onDeferred=null;super.onStop();
        if(LauncherIcon.applyPending(this)){
            // Let LauncherApps see the new alias before SystemUI reloads the notification icon.
            final android.content.Context app=getApplicationContext();
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(()->LiturgicalNotification.repostAfterIconChange(app),500);
        }
    }
    @Override protected void onDestroy(){edgeRequest=-1;edgeWorker.shutdownNow();activeGuideRequest=0;guideReference=null;if(storage!=null)worker.execute(storage::close);worker.shutdown();if(web!=null){web.removeJavascriptInterface("Native");web.destroy();web=null;}super.onDestroy();}
}
