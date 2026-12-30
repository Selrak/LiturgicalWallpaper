package fr.selrak.liturgicalwallpaper;
import android.app.job.*;
import android.content.*;
import android.os.PersistableBundle;
import java.time.*;
import org.json.*;

public final class AutomationSchedule {
    static final int REAL=901, TEST=902, RESTORE=904;
    static volatile boolean foreground=false;
    static volatile boolean realRunning=false;
    private static final Object SCHEDULE_LOCK=new Object();
    private static int boot(Context c){
        return android.provider.Settings.Global.getInt(c.getContentResolver(),android.provider.Settings.Global.BOOT_COUNT,-1);
    }
    static long trialRemaining(Context c){
        SharedPreferences p=c.getSharedPreferences("automation",Context.MODE_PRIVATE);
        long until=p.getLong("trialUntil",0);
        if(until==0)return 0;
        return AutomationTiming.trialRemaining(until,p.getInt("trialBoot",-1),boot(c),android.os.SystemClock.elapsedRealtime());
    }
    static String trialColor(Context c){
        return c.getSharedPreferences("automation",Context.MODE_PRIVATE).getString("trialColor","");
    }
    // Under WallpaperStore.LOCK. Establish a durable return before writing either screen.
    static void startTrial(Context c,String color) throws java.io.IOException {
        if(trialRemaining(c)!=0)throw new java.io.IOException("Un essai est déjà en cours.");
        long duration=AutomationTiming.TRIAL_MS;
        SharedPreferences p=c.getSharedPreferences("automation",Context.MODE_PRIVATE);
        try{
            if(!p.edit().putLong("trialUntil",android.os.SystemClock.elapsedRealtime()+duration)
                .putInt("trialBoot",boot(c)).putString("trialColor",color).commit())throw new java.io.IOException("Échéance non enregistrée.");
            PersistableBundle b=new PersistableBundle();
            b.putLong("due",System.currentTimeMillis()+duration);
            b.putString("kind","fin d’essai");
            JobInfo job=new JobInfo.Builder(RESTORE,new ComponentName(c,AutomationJob.class))
                    .setPersisted(true).setMinimumLatency(duration).setOverrideDeadline(duration).setExtras(b).build();
            if(scheduler(c).schedule(job)!=JobScheduler.RESULT_SUCCESS)throw new java.io.IOException("Retour automatique refusé.");
        }catch(Exception e){
            clearTrial(c);
            throw new java.io.IOException("Essai impossible : retour automatique indisponible.",e);
        }
    }
    static void clearTrial(Context c){
        c.getSharedPreferences("automation",Context.MODE_PRIVATE).edit().remove("trialUntil").remove("trialBoot").remove("trialColor").apply();
    }

    static String library(Context c){
        android.content.SharedPreferences p=c.getSharedPreferences("library",Context.MODE_PRIVATE);
        return p.getString("v2",p.getString("v1","{}"));
    }
    // Real rotation state of the albums, outside the library: simulations never write it.
    static String rotation(Context c){return c.getSharedPreferences("rotation",Context.MODE_PRIVATE).getString("real","{}");}
    static long rotationDue(Context c){return c.getSharedPreferences("rotation",Context.MODE_PRIVATE).getLong("due",0L);}
    static boolean saveRotation(Context c,String json,String due){
        if(json==null||json.length()>500000||due==null)return false;
        try{
            new JSONObject(json);
            long at=0L;
            if(!due.isEmpty())at=LocalDateTime.parse(due).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
            return c.getSharedPreferences("rotation",Context.MODE_PRIVATE).edit().putString("real",json).putLong("due",at).commit();
        }catch(Exception e){return false;}
    }
    static JSONObject prefs(Context c){
        try{JSONObject ui=new JSONObject(library(c)).optJSONObject("ui");JSONObject p=ui==null?null:ui.optJSONObject("prefs");return p==null?new JSONObject():p;}catch(Exception e){return new JSONObject();}
    }
    static String time(Context c){String t=prefs(c).optString("vespersTime","18:00");return t.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]")?t:"18:00";}
    static boolean vespers(Context c){return prefs(c).optBoolean("vespers",true);}
    static long next(Context c){
        ZonedDateTime n=ZonedDateTime.now();
        ZonedDateTime midnight=n.toLocalDate().plusDays(1).atStartOfDay(n.getZone());
        long best=midnight.toInstant().toEpochMilli();
        if(vespers(c)){
            ZonedDateTime evening=n.toLocalDate().atTime(LocalTime.parse(time(c))).atZone(n.getZone());
            if(evening.isAfter(n)&&evening.isBefore(midnight))best=evening.toInstant().toEpochMilli();
        }
        // Albums rotating every N hours add their next boundary.
        long rotation=rotationDue(c);
        if(rotation>n.toInstant().toEpochMilli()&&rotation<best)best=rotation;
        return best;
    }
    static JobScheduler scheduler(Context c){return c.getSystemService(JobScheduler.class);}
    static boolean schedule(Context c,int id,long due,String kind,String date){
        PersistableBundle b=new PersistableBundle();b.putLong("due",due);b.putString("kind",kind);b.putString("date",date);
        long latency=AutomationTiming.latency(due,System.currentTimeMillis());
        long deadline=AutomationTiming.deadline(latency,id==TEST);
        b.putLong("deadline",due+AutomationTiming.margin(id==TEST));
        JobInfo j=new JobInfo.Builder(id,new ComponentName(c,AutomationJob.class))
            .setPersisted(true).setMinimumLatency(latency).setOverrideDeadline(deadline).setExtras(b).build();
        return scheduler(c).schedule(j)==JobScheduler.RESULT_SUCCESS;
    }
    static void ensure(Context c,boolean catchup){
        synchronized(SCHEDULE_LOCK){
            if(realRunning)return;
            try{
                long now=System.currentTimeMillis(),due=catchup?now:next(c);
                JobInfo old=scheduler(c).getPendingJob(REAL);
                // Keep an overdue job: Android may be deferring it until maintenance.
                if(!catchup&&old!=null){
                    long prior=old.getExtras().getLong("due");
                    if(prior<=now||prior==due)return;
                }
                if(!schedule(c,REAL,due,catchup?"rattrapage":reasonFor(c,due),""))log(c,due,"réel","Planification refusée");
            }catch(Exception e){log(c,System.currentTimeMillis(),"réel","Planification : "+e);}
        }
    }
    static String reasonFor(Context c,long due){
        if(due==rotationDue(c))return "rotation";
        return Instant.ofEpochMilli(due).atZone(ZoneId.systemDefault()).toLocalTime().equals(LocalTime.MIDNIGHT)?"minuit":"vêpres";
    }
    static void nextAfterRun(Context c){
        synchronized(SCHEDULE_LOCK){try{long due=next(c);if(!schedule(c,REAL,due,reasonFor(c,due),""))log(c,due,"réel","Planification suivante refusée");}
        catch(Exception e){log(c,System.currentTimeMillis(),"réel","Planification suivante : "+e);}}
    }
    static boolean test(Context c,String date,String kind,int minutes){
        LocalDate.parse(date);
        if(!kind.equals("midnight")&&!kind.equals("vespers"))return false;
        if(kind.equals("vespers")&&!vespers(c))return false;
        if(minutes!=1&&minutes!=5&&minutes!=15)return false;
        long due=System.currentTimeMillis()+minutes*60000L;
        synchronized(SCHEDULE_LOCK){
            boolean ok=schedule(c,TEST,due,kind,date);
            if(ok)log(c,due,"test "+kind,"Programmé : "+date+" "+(kind.equals("midnight")?"00:00":time(c))+" ; échéance "+format(due+AutomationTiming.margin(true)));
            return ok;
        }
    }
    static void cancelTest(Context c){synchronized(SCHEDULE_LOCK){scheduler(c).cancel(TEST);log(c,System.currentTimeMillis(),"test","Annulé");}}
    static String format(long time){return java.time.Instant.ofEpochMilli(time).atZone(ZoneId.systemDefault()).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM HH:mm:ss"));}
    static void log(Context c,long due,String reason,String message){
        synchronized(SCHEDULE_LOCK){
            android.content.SharedPreferences p=c.getSharedPreferences("automation",Context.MODE_PRIVATE);
            String line=format(System.currentTimeMillis())+" | prévu "+format(due)+" | "+reason+" | "+message;
            String value=line+"\n"+p.getString("log","");
            if(value.length()>8000)value=value.substring(0,8000);
            p.edit().putString("log",value).commit();
        }
    }
    @android.annotation.TargetApi(34)
    static String pendingReason(Context c,int id){
        try{
            int reason=scheduler(c).getPendingJobReason(id);
            switch(reason){
                case JobScheduler.PENDING_JOB_REASON_EXECUTING:return "en cours";
                case JobScheduler.PENDING_JOB_REASON_INVALID_JOB_ID:return "aucun job";
                case JobScheduler.PENDING_JOB_REASON_APP:return "état de l’application";
                case JobScheduler.PENDING_JOB_REASON_APP_STANDBY:return "veille de l’application";
                case JobScheduler.PENDING_JOB_REASON_BACKGROUND_RESTRICTION:return "restriction d’arrière-plan";
                case JobScheduler.PENDING_JOB_REASON_CONSTRAINT_MINIMUM_LATENCY:return "heure prévue non atteinte";
                case JobScheduler.PENDING_JOB_REASON_CONSTRAINT_DEADLINE:return "échéance non atteinte";
                case JobScheduler.PENDING_JOB_REASON_DEVICE_STATE:return "état de l’appareil (veille, batterie ou autre)";
                case JobScheduler.PENDING_JOB_REASON_JOB_SCHEDULER_OPTIMIZATION:return "optimisation Android";
                case JobScheduler.PENDING_JOB_REASON_QUOTA:return "quota Android";
                case JobScheduler.PENDING_JOB_REASON_USER:return "action utilisateur";
                default:return "motif Android "+reason;
            }
        }catch(Exception e){return "motif indisponible";}
    }
    static String status(Context c){
        synchronized(SCHEDULE_LOCK){
            try{
                StringBuilder s=new StringBuilder();
                for(int id:new int[]{REAL,TEST}){
                    JobInfo j=scheduler(c).getPendingJob(id);
                    s.append(id==REAL?"Prochain changement : ":"Test : ").append(j==null?"aucun":format(j.getExtras().getLong("due"))).append("\n");
                    if(j!=null){
                        long due=j.getExtras().getLong("due"),deadline=j.getExtras().getLong("deadline",due+15*60*1000L);
                        s.append("  Échéance : ").append(format(deadline));
                        if(System.currentTimeMillis()>deadline)s.append(" (dépassée)");
                        s.append("\n");
                        if(android.os.Build.VERSION.SDK_INT>=34)s.append("  État Android : ").append(pendingReason(c,id)).append("\n");
                    }
                }
                s.append("\n").append(c.getSharedPreferences("automation",Context.MODE_PRIVATE).getString("log","Aucune exécution enregistrée."));
                return new JSONObject().put("text",s.toString()).toString();
            }catch(Exception e){return "{}";}
        }
    }
    public static final class Receiver extends BroadcastReceiver{
        @Override public void onReceive(Context c,Intent i){if(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()))LiturgicalNotification.onBoot(c);else LiturgicalNotification.ensureReminder(c);ensure(c,true);}
    }
}
