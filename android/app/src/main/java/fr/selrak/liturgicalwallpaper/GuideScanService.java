package fr.selrak.liturgicalwallpaper;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.KeyguardManager;
import android.graphics.Rect;
import android.graphics.Point;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** User-triggered, bounded, position-only accessibility probe. Never requests screenshots. */
public final class GuideScanService extends AccessibilityService {
    private static final String HOME="com.sec.android.app.launcher", SYSTEM="com.android.systemui";
    private static volatile GuideScanService instance;
    private static final long LIMIT_MS=40000L;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private volatile String response="{\"status\":\"error\",\"message\":\"Aucune détection.\"}";
    private volatile int responseRequest=0;
    private int active=0, w,h,stable;
    private long started;
    private String screen, last="";
    private final Runnable tick=this::sample;
    public static boolean available(){return instance!=null;}
    public static boolean start(String screen,int request,int w,int h){
        GuideScanService s=instance;
        if(s==null||request<=0||w<=0||h<=0||(!"home".equals(screen)&&!"lock".equals(screen)))return false;
        s.begin(screen,request,w,h);return true;
    }
    public static String result(int request){
        GuideScanService s=instance;
        if(s==null)return "{\"status\":\"error\",\"message\":\"Service déconnecté.\"}";
        if(s.responseRequest!=request)return "{\"status\":\"pending\"}";
        return s.response;
    }
    public static void cancel(int request){GuideScanService s=instance;if(s!=null&&s.responseRequest==request)s.stop();}
    @Override protected void onServiceConnected(){
        super.onServiceConnected();instance=this;
        // Do not subscribe to screen activity while idle; polling is bounded by an explicit request.
        AccessibilityServiceInfo info=getServiceInfo();
        if(info!=null){info.eventTypes=0;setServiceInfo(info);}
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent event){} // intentionally no event inspection
    @Override public void onInterrupt(){stop();}
    @Override public boolean onUnbind(android.content.Intent intent){stop();if(instance==this)instance=null;return super.onUnbind(intent);}
    @Override public void onDestroy(){stop();if(instance==this)instance=null;super.onDestroy();}
    private void begin(String target,int request,int width,int height){
        stop();active=request;w=width;h=height;screen=target;started=SystemClock.elapsedRealtime();stable=0;last="";
        response="{\"status\":\"pending\"}";responseRequest=request;
        if("home".equals(screen)&&!performGlobalAction(GLOBAL_ACTION_HOME)){finish("error",null,"Impossible d’afficher l’accueil.");return;}
        handler.postDelayed(tick,1000);
    }
    private void stop(){handler.removeCallbacks(tick);active=0;last="";responseRequest=0;response="{\"status\":\"error\",\"message\":\"Détection arrêtée.\"}";}
    private void finish(String status,JSONArray regions,String message){
        handler.removeCallbacks(tick);active=0;last="";
        try{JSONObject out=new JSONObject().put("status",status).put("message",message);if(regions!=null)out.put("regions",regions);response=out.toString();}
        catch(Exception e){response="{\"status\":\"error\"}";}
    }
    @SuppressWarnings("deprecation") private boolean portraitMatches(){
        try{WindowManager wm=(WindowManager)getSystemService(WINDOW_SERVICE);Point p=new Point();wm.getDefaultDisplay().getRealSize(p);return p.x==w&&p.y==h;}catch(Exception e){return false;}
    }
    private void sample(){
        if(active==0)return;
        if(SystemClock.elapsedRealtime()-started>=LIMIT_MS){finish("error",null,"Aucune position exploitable exposée par Android. Conserver les repères existants ou utiliser une capture.");return;}
        try{
            PowerManager power=getSystemService(PowerManager.class);
            KeyguardManager keyguard=getSystemService(KeyguardManager.class);
            if(power!=null&&keyguard!=null&&power.isInteractive()&&portraitMatches()){
                boolean locked=keyguard.isKeyguardLocked();
                if(locked=="lock".equals(screen)){
                    JSONArray regions=readPositions(locked);
                    if(regions.length()>0){
                        String signature=regions.toString();
                        stable=signature.equals(last)?stable+1:1;last=signature;
                        if(stable>=2){finish("done",regions,"Positions accessibles détectées.");return;}
                    }else{last="";stable=0;}
                }else{last="";stable=0;}
            }
        }catch(Exception ignored){last="";stable=0;}
        if(active!=0)handler.postDelayed(tick,600);
    }
    @SuppressWarnings("deprecation") private JSONArray readPositions(boolean locked)throws Exception{
        ArrayList<Rect> rectangles=new ArrayList<>();
        AccessibilityNodeInfo root=getRootInActiveWindow();
        try{
            if(root==null)return new JSONArray();
            String pkg=String.valueOf(root.getPackageName());
            // Never descend into an unrelated app, Recents, or a credential view.
            if(!pkg.equals(locked?SYSTEM:HOME))return new JSONArray();
            Budget budget=new Budget();
            collect(root,locked,false,rectangles,budget,0);
            if(budget.sensitive||budget.wrongPage||rectangles.isEmpty())return new JSONArray();
        }finally{if(root!=null)root.recycle();}
        // On home only, supplement with the small visible SystemUI status-bar regions.
        if(!locked){
            List<AccessibilityWindowInfo> windows=getWindows();
            if(windows!=null)for(AccessibilityWindowInfo window:windows){
                try{
                    if(android.os.Build.VERSION.SDK_INT>=30&&window.getDisplayId()!=0)continue;
                    Rect bounds=new Rect();window.getBoundsInScreen(bounds);
                    if(bounds.top>h*.12||bounds.height()>h*.18)continue;
                    AccessibilityNodeInfo node=window.getRoot();
                    try{if(node!=null&&SYSTEM.equals(String.valueOf(node.getPackageName()))){
                        ArrayList<Rect> bar=new ArrayList<>();Budget budget=new Budget();collect(node,true,true,bar,budget,0);if(!budget.sensitive)for(Rect b:bar)add(rectangles,b);
                    }}finally{if(node!=null)node.recycle();}
                }finally{window.recycle();}
            }
        }
        rectangles.sort((a,b)->{int c=Integer.compare(a.top,b.top);if(c!=0)return c;c=Integer.compare(a.left,b.left);if(c!=0)return c;c=Integer.compare(a.bottom,b.bottom);return c!=0?c:Integer.compare(a.right,b.right);});
        JSONArray result=new JSONArray();
        for(Rect b:rectangles)result.put(new JSONObject().put("x",(double)b.left/w).put("y",(double)b.top/h).put("w",(double)b.width()/w).put("h",(double)b.height()/h));
        return result;
    }
    private static final class Budget {int nodes;boolean sensitive,wrongPage;}
    private static boolean has(String s,String... values){for(String value:values)if(s.contains(value))return true;return false;}
    @SuppressWarnings("deprecation") private void collect(AccessibilityNodeInfo node,boolean system,boolean statusOnly,ArrayList<Rect> out,Budget budget,int depth){
        if(node==null||depth>28||++budget.nodes>600||out.size()>=80||budget.sensitive||budget.wrongPage)return;
        if(!node.isVisibleToUser())return;
        String id=String.valueOf(node.getViewIdResourceName()).toLowerCase(Locale.ROOT);
        String cls=String.valueOf(node.getClassName()).toLowerCase(Locale.ROOT);
        // Only resource identifiers and class metadata, never text/content descriptions.
        if(system&&(node.isPassword()||has(id,"bouncer","password_entry","pin_entry","pattern_view","credential","keyguard_pin","sim_pin"))){budget.sensitive=true;return;}
        if(!system&&has(id,"apps_view","apps_recycler","all_apps","allapps","recents_view","overview_panel")){budget.wrongPage=true;return;}
        Rect b=new Rect();node.getBoundsInScreen(b);
        boolean candidate;
        if(system){
            candidate=statusOnly?has(id,"status_bar","clock","system_icons","notification_icon"):has(id,"keyguard_clock","lockscreen_clock","clock_view","clock_container","clock_text","keyguard_status","lockscreen_widget","keyguard_widget","face_widget","facewidget","notification_stack","notification_icons","notification_icon","keyguard_indication","shortcut","affordance","fingerprint","udfps","lock_icon","status_bar");
        }else{
            candidate=has(cls,"appwidgethostview","bubbletextview","foldericon")||has(id,"app_widget_host","appwidget_host","widget_host_view")||
                ((node.isClickable()||node.isLongClickable())&&node.getChildCount()==0&&has(cls,"textview","imageview","button"))||
                (node.getChildCount()==0&&has(id,"app_icon","shortcut_icon","folder_icon"));
        }
        // Keep meaningful parent bounds for widgets, but inspect credential state of other branches.
        if(candidate&&valid(b)){add(out,b);return;}
        for(int i=0;i<node.getChildCount()&&budget.nodes<600;i++){
            AccessibilityNodeInfo child=node.getChild(i);try{collect(child,system,statusOnly,out,budget,depth+1);}finally{if(child!=null)child.recycle();}
        }
    }
    private boolean valid(Rect b){
        if(!b.intersect(0,0,w,h))return false;
        return b.width()>=w*.008&&b.height()>=h*.008&&(long)b.width()*b.height()<=(long)w*h*.35;
    }
    private void add(ArrayList<Rect> out,Rect b){
        if(!valid(b)||out.size()>=80)return;
        for(Rect old:out){if(old.contains(b))return;}
        out.removeIf(b::contains);out.add(new Rect(b));
    }
}
