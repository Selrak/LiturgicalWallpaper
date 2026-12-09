package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.app.WallpaperManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ImageDecoder;
import android.graphics.Paint;
import android.graphics.RectF;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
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
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(22,25,30));
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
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
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                Uri u=r.getUrl();
                if (!"https".equals(u.getScheme()) || !"liturgical.local".equals(u.getHost()) || (u.getPort()!=-1 && u.getPort()!=443) || !"GET".equals(r.getMethod())) return denied();
                String p=u.getPath();
                try {
                    if ("/index.html".equals(p)) return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
                    if ("/app.js".equals(p) || "/engine.js".equals(p)) return new WebResourceResponse("application/javascript","UTF-8",getAssets().open(p.substring(1)));
                    if ("/style.css".equals(p)) return new WebResourceResponse("text/css","UTF-8",getAssets().open("style.css"));
                    if (p!=null && p.startsWith("/image/")) {
                        File f=imageFile(p.substring(7));
                        return new WebResourceResponse("application/octet-stream",null,new FileInputStream(f));
                    }
                } catch(Exception ignored) {}
                return denied();
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        web.loadUrl(ORIGIN+"/index.html");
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
    public final class Bridge {
        @JavascriptInterface public String screen() { return screenW+"x"+screenH; }
        @JavascriptInterface public String load() { return getSharedPreferences("library",MODE_PRIVATE).getString("v1","{}"); }
        @JavascriptInterface public void save(String json) {
            if(json!=null && json.length()<2000000) getSharedPreferences("library",MODE_PRIVATE).edit().putString("v1",json).apply();
        }
        @JavascriptInterface public void pick() {
            runOnUiThread(()->{
                if(picking) return;
                picking=true;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.setType("image/*"); i.addCategory(Intent.CATEGORY_OPENABLE);
                try {startActivityForResult(i,PICK);} catch(Exception e){picking=false;emit("onNativeError",e.toString());}
            });
        }
        @JavascriptInterface public void apply(String json) {
            worker.execute(()->{
                Bitmap input=null,out=null;
                try {
                    JSONObject q=new JSONObject(json);
                    String id=q.getString("id");
                    double z=q.getDouble("z"),x=q.getDouble("x"),y=q.getDouble("y");
                    if(!Double.isFinite(z)||!Double.isFinite(x)||!Double.isFinite(y)||z<0.1||z>12||Math.abs(x)>20||Math.abs(y)>20) throw new IOException("Cadrage invalide");
                    String target=q.getString("target");
                    int which;
                    switch(target){
                        case "home": which=WallpaperManager.FLAG_SYSTEM;break;
                        case "lock": which=WallpaperManager.FLAG_LOCK;break;
                        case "both": which=WallpaperManager.FLAG_SYSTEM|WallpaperManager.FLAG_LOCK;break;
                        default: throw new IOException("Écran inconnu");
                    }
                    input=decode(imageFile(id),8192);
                    out=Bitmap.createBitmap(screenW,screenH,Bitmap.Config.ARGB_8888);
                    Canvas c=new Canvas(out);c.drawColor(Color.BLACK);
                    double scale=Math.max((double)screenW/input.getWidth(),(double)screenH/input.getHeight())*z;
                    double w=input.getWidth()*scale,h=input.getHeight()*scale;
                    double cx=screenW*(0.5+x),cy=screenH*(0.5+y);
                    Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
                    c.drawBitmap(input,null,new RectF((float)(cx-w/2),(float)(cy-h/2),(float)(cx+w/2),(float)(cy+h/2)),p);
                    WallpaperManager wm=WallpaperManager.getInstance(MainActivity.this);
                    if(!wm.isWallpaperSupported()||!wm.isSetWallpaperAllowed())throw new IOException("Android interdit le changement du fond d’écran.");
                    wm.setBitmap(out,new android.graphics.Rect(0,0,screenW,screenH),false,which);
                    emit("onNativeApplied","Fond d’écran appliqué. Vérifier le cadrage sur l’écran réel.");
                } catch(Exception|OutOfMemoryError e){emit("onNativeError",e.toString());}
                finally {if(input!=null)input.recycle();if(out!=null)out.recycle();}
            });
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
