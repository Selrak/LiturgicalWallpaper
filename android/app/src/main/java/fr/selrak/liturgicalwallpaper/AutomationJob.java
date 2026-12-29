package fr.selrak.liturgicalwallpaper;
import android.app.job.*;
import android.os.*;
import android.webkit.*;
import android.net.Uri;
import java.io.*;
import java.util.concurrent.*;
import java.time.*;
import org.json.*;

// Short-lived headless local WebView: same Romcal bundle and model as the UI.
public final class AutomationJob extends JobService {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final java.util.Map<Integer,Run> runs=new java.util.HashMap<>();
    private static final String ORIGIN="https://liturgical.local";
    final class Run {
        final JobParameters p; final long due; final String kind,date; final boolean test,restore;
        final String snapshot,rotation,nowDate,nowTime; final Runnable timeout;
        WebView web; volatile boolean stopped=false; boolean submitted=false;
        Run(JobParameters p){
            this.p=p;due=p.getExtras().getLong("due");kind=p.getExtras().getString("kind","réel");date=p.getExtras().getString("date","");
            test=p.getJobId()==AutomationSchedule.TEST;restore=p.getJobId()==AutomationSchedule.RESTORE;
            try{snapshot=FramingData.migrateStored(AutomationJob.this);}catch(Exception e){throw new IllegalStateException("Migration des cadrages refusée",e);}
            rotation=AutomationSchedule.rotation(AutomationJob.this);
            LocalDateTime now=LocalDateTime.now();
            nowDate=test?date:now.toLocalDate().toString();
            nowTime=test?(kind.equals("midnight")?"00:00":AutomationSchedule.time(AutomationJob.this)):now.toLocalTime().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm"));
            timeout=()->{if(!submitted)finish(this,"Délai de calcul dépassé",true);};
        }
        void close(){handler.removeCallbacks(timeout);if(web!=null){web.removeJavascriptInterface("Native");web.destroy();web=null;}}
    }
    @Override public boolean onStartJob(JobParameters p){
        if(p.getJobId()==LiturgicalNotification.REMINDER){try{LiturgicalNotification.remind(this);}catch(Exception e){AutomationSchedule.log(this,System.currentTimeMillis(),"notification","Rappel : "+e);}return false;}
        if(p.getJobId()==AutomationSchedule.RESTORE&&AutomationSchedule.trialRemaining(this)==0)return false;
        if(p.getJobId()==AutomationSchedule.REAL)AutomationSchedule.realRunning=true;
        Run r;try{r=new Run(p);}catch(Exception e){if(p.getJobId()==AutomationSchedule.REAL)AutomationSchedule.realRunning=false;AutomationSchedule.log(this,System.currentTimeMillis(),"migration",e.toString());if(p.getJobId()==AutomationSchedule.REAL)AutomationSchedule.nextAfterRun(this);return p.getJobId()==AutomationSchedule.RESTORE;}runs.put(p.getJobId(),r);
        AutomationSchedule.log(this,r.due,r.test?"test "+r.kind:"réel "+r.kind,"Démarrage du job Android ; "+r.nowDate+" "+r.nowTime);
        if(!r.test&&!r.restore&&AutomationSchedule.foreground){
            // The UI refreshes the actual day. Trial expiry must also work over an open editor.
            handler.post(()->finish(r,"Interface active ; actualisation laissée à l’interface",false));return true;
        }
        try{
            r.web=new WebView(this);
            WebSettings settings=r.web.getSettings();settings.setJavaScriptEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setBlockNetworkLoads(true);settings.setDomStorageEnabled(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            r.web.addJavascriptInterface(new Bridge(r),"Native");
            r.web.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest q){return true;}
                @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest q){
                    Uri u=q.getUrl();String path=u.getPath();
                    if("https".equals(u.getScheme())&&"liturgical.local".equals(u.getHost())&&"GET".equals(q.getMethod())&&(u.getPort()==-1||u.getPort()==443)){
                        try{
                            if("/automation.html".equals(path))return new WebResourceResponse("text/html","UTF-8",getAssets().open("automation.html"));
                            if("/engine.js".equals(path)||"/model.js".equals(path)||"/calendar-model.js".equals(path)||"/automation.js".equals(path))return new WebResourceResponse("application/javascript","UTF-8",getAssets().open(path.substring(1)));
                        }catch(IOException ignored){}
                    }
                    return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
                }
            });
            handler.postDelayed(r.timeout,30000);r.web.loadUrl(ORIGIN+"/automation.html");return true;
        }catch(Exception e){handler.post(()->finish(r,"Initialisation : "+e,true));return true;}
    }
    public final class Bridge {
        final Run r; Bridge(Run r){this.r=r;}
        @JavascriptInterface public String input(){try{return new JSONObject().put("library",r.snapshot).put("rotation",r.rotation).put("date",r.nowDate).put("time",r.nowTime).put("test",r.test).toString();}catch(Exception e){return "{}";}}
        @JavascriptInterface public void failure(String message){handler.post(()->finish(r,"Calcul : "+message,false));}
        @JavascriptInterface public void complete(String json,String notification,String detail,String rotation,String due){
            handler.post(()->{
                if(r.stopped||r.submitted||runs.get(r.p.getJobId())!=r)return;
                r.submitted=true;r.close();
                AutomationSchedule.log(AutomationJob.this,r.due,r.test?"test "+r.kind:"réel "+r.kind,"Plan calculé ; "+detail);
                worker.execute(()->{
                    String message;boolean retry=false;
                    try{synchronized(WallpaperStore.LOCK){
                        if(r.stopped)return;
                        long left=AutomationSchedule.trialRemaining(AutomationJob.this);
                        if(r.restore&&left==0){message="Retour déjà effectué";}
                        else if(r.restore&&left>0){message="Essai encore actif";retry=true;}
                        else if(!r.test&&!r.restore&&AutomationSchedule.foreground){message="Interface redevenue active ; aucun écrasement";}
                        else if(!r.snapshot.equals(AutomationSchedule.library(AutomationJob.this))||!r.rotation.equals(AutomationSchedule.rotation(AutomationJob.this))){message="Bibliothèque modifiée pendant le calcul ; nouvelle tentative";retry=true;}
                        else{
                            // Real runs only: a test simulates a date and must not move the real rotation.
                            if(!r.test&&!AutomationSchedule.saveRotation(AutomationJob.this,rotation,due))AutomationSchedule.log(AutomationJob.this,r.due,"rotation","État de rotation non enregistré");
                            // Independently of personal wallpaper safety/availability, the same
                            // resolved celebration drives the opt-in notification, including explicit tests.
                            if(notification!=null&&!"null".equals(notification))LiturgicalWidget.update(AutomationJob.this,notification);
                            if(LiturgicalNotification.enabled(AutomationJob.this)&&notification!=null&&!"null".equals(notification)){
                                boolean notified=LiturgicalNotification.publish(AutomationJob.this,notification,"real");
                                AutomationSchedule.log(AutomationJob.this,r.due,r.test?"notification test":"notification réelle",notified?"Présentation traitée":"Publication non autorisée ou échouée");
                            }
                            if(left>0||(r.test&&left<0)){message="Essai en cours, fonds préservés";}
                            else{
                                int count=WallpaperStore.forBackground(AutomationJob.this).apply(json,()->{});
                                if(left<0)AutomationSchedule.clearTrial(AutomationJob.this);
                                message=detail+" ; "+count+" écran(s) actualisé(s)";
                            }
                        }
                    }}catch(Exception|OutOfMemoryError e){message="Application refusée ou échouée : "+e;}
                    final String result=message;final boolean again=retry;handler.post(()->finish(r,result,again));
                });
            });
        }
    }
    void finish(Run r,String message,boolean retry){
        if(runs.get(r.p.getJobId())!=r||r.stopped)return;
        runs.remove(r.p.getJobId());r.close();
        AutomationSchedule.log(this,r.due,r.test?"test "+r.kind:"réel "+r.kind,message);
        if(!r.test&&!r.restore)AutomationSchedule.realRunning=false;
        if(r.restore&&AutomationSchedule.trialRemaining(this)<0)retry=true;
        jobFinished(r.p,retry);
        if(!r.test&&!retry)handler.post(()->AutomationSchedule.nextAfterRun(this));
    }
    @Override public boolean onStopJob(JobParameters p){
        Run r=runs.remove(p.getJobId());if(r!=null){r.stopped=true;r.close();AutomationSchedule.log(this,r.due,r.test?"test "+r.kind:"réel "+r.kind,"Interrompu par Android"+(Build.VERSION.SDK_INT>=31?" ; motif "+p.getStopReason():""));}
        if(p.getJobId()==AutomationSchedule.REAL)AutomationSchedule.realRunning=false;
        return true;
    }
    @Override public void onDestroy(){for(Run r:runs.values()){r.stopped=true;r.close();}runs.clear();AutomationSchedule.realRunning=false;worker.shutdown();super.onDestroy();}
}
