package fr.selrak.liturgicalwallpaper;

import android.Manifest;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.Icon;
import android.os.Build;
import org.json.JSONObject;

/** Independent, opt-in notification. No service, polling or access to other apps' notifications. */
final class LiturgicalNotification {
    static final int ID=910;
    static final int REMINDER=903;
    private static final String LOW="liturgical_low", NORMAL="liturgical_normal";
    private static final Object LOCK=new Object();
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("liturgical_notification",Context.MODE_PRIVATE);}
    private static NotificationManager manager(Context c){return c.getSystemService(NotificationManager.class);}
    static boolean enabled(Context c){return prefs(c).getBoolean("enabled",false);}
    static int importance(Context c){return prefs(c).getInt("importance",2)==3?3:2;}
    static int reminder(Context c){int h=prefs(c).getInt("reminder",0);return h==1||h==8?h:0;}
    // Changing icon outside One UI: automatically back to the disc (the stored choice is kept for a later return).
    static String iconMode(Context c){String m=NotificationPolicy.iconMode(prefs(c).getString("iconMode",null));return NotificationPolicy.DYNAMIC.equals(m)&&!LauncherIcon.supported(c)?NotificationPolicy.DISC:m;}
    static boolean emptyCross(Context c){return prefs(c).getBoolean("emptyCross",false);}
    static boolean allowed(Context c){return (Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)&&manager(c).areNotificationsEnabled();}
    private static String channel(Context c){return importance(c)==3?NORMAL:LOW;}
    static boolean active(Context c){for(android.service.notification.StatusBarNotification n:manager(c).getActiveNotifications())if(n.getId()==ID)return true;return false;}
    private static void channel(Context c,String id,String name,int importance){
        NotificationChannel ch=new NotificationChannel(id,name,importance);
        ch.setSound(null,null);ch.enableVibration(false);ch.enableLights(false);ch.setShowBadge(false);ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager(c).createNotificationChannel(ch);
    }
    private static void channels(Context c){channel(c,LOW,"Liturgie — faible (silencieuse)",NotificationManager.IMPORTANCE_LOW);channel(c,NORMAL,"Liturgie — normale (silencieuse)",NotificationManager.IMPORTANCE_DEFAULT);}
    static String status(Context c){synchronized(LOCK){try{
        NotificationManager nm=manager(c);
        NotificationChannel ch=nm.getNotificationChannel(channel(c));
        int filter=nm.getCurrentInterruptionFilter();
        boolean dndActive=filter!=NotificationManager.INTERRUPTION_FILTER_ALL&&filter!=NotificationManager.INTERRUPTION_FILTER_UNKNOWN;
        return new JSONObject().put("enabled",enabled(c)).put("importance",importance(c)).put("reminder",reminder(c)).put("iconMode",iconMode(c)).put("emptyCross",emptyCross(c)).put("allowed",allowed(c)).put("active",active(c))
            .put("channelEnabled",ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE)
            .put("actualImportance",ch==null?importance(c):ch.getImportance()).put("silent",ch==null||(ch.getSound()==null&&!ch.shouldVibrate()))
            .put("dndActive",dndActive).put("dndChannelAllowed",filter==NotificationManager.INTERRUPTION_FILTER_PRIORITY&&ch!=null&&ch.canBypassDnd())
            .put("reminderScheduled",AutomationSchedule.scheduler(c).getPendingJob(REMINDER)!=null).toString();
    }catch(Exception e){return "{}";}}}
    static boolean configure(Context c,String raw){synchronized(LOCK){try{
        JSONObject q=new JSONObject(raw);boolean on=q.getBoolean("enabled");int level=q.getInt("importance"),hours=q.getInt("reminder");
        String mode=q.optString("iconMode",iconMode(c));boolean cross=q.optBoolean("emptyCross",emptyCross(c));
        if((level!=2&&level!=3)||(hours!=0&&hours!=1&&hours!=8)||!NotificationPolicy.validIconMode(mode))return false;
        boolean changed=!enabled(c)||importance(c)!=level;
        SharedPreferences.Editor edit=prefs(c).edit().putBoolean("enabled",on).putInt("importance",level).putInt("reminder",hours).putString("iconMode",mode).putBoolean("emptyCross",cross).remove("promoted").remove("neutralMode").remove("neutralDisc").remove("neutralBand").remove("disc");
        if(!on||changed)edit.remove("last");
        if(!edit.commit())return false;
        if(!on||changed)manager(c).cancel(ID);
        if(on)channels(c);
        syncLauncher(c,prefs(c).getString("payload",null));
        ensureReminder(c);return true;
    }catch(Exception e){return false;}}}
    static void ensureReminder(Context c){synchronized(LOCK){try{
        JobScheduler js=AutomationSchedule.scheduler(c);int h=reminder(c);JobInfo old=js.getPendingJob(REMINDER);
        if(!enabled(c)||h==0){if(old!=null)js.cancel(REMINDER);return;}
        long interval=h*3600000L;
        if(old!=null&&old.isPeriodic()&&old.getIntervalMillis()==interval)return;
        if(old!=null)js.cancel(REMINDER);
        JobInfo job=new JobInfo.Builder(REMINDER,new ComponentName(c,AutomationJob.class)).setPersisted(true).setPeriodic(interval).build();
        if(js.schedule(job)!=JobScheduler.RESULT_SUCCESS)AutomationSchedule.log(c,System.currentTimeMillis(),"notification","Rappel non planifié");
    }catch(Exception e){AutomationSchedule.log(c,System.currentTimeMillis(),"notification","Planification du rappel : "+e);}}}
    static boolean needsReminder(Context c){synchronized(LOCK){return enabled(c)&&reminder(c)>0&&allowed(c)&&!active(c);}}
    static void remind(Context c){synchronized(LOCK){if(needsReminder(c)){String cached=prefs(c).getString("payload",null);if(cached!=null)publish(c,cached,"reminder");}}}
    static void onBoot(Context c){synchronized(LOCK){if(enabled(c))prefs(c).edit().remove("last").commit();ensureReminder(c);}}
    /** Monochrome mask required by Android for the status bar: rank letter, nothing or a cross. */
    private static Icon smallIcon(String letter,boolean cross){
        Bitmap b=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888);
        Canvas cv=new Canvas(b);Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);p.setColor(Color.WHITE);
        if(letter.isEmpty()){if(cross){cv.drawRect(44,13,52,83,p);cv.drawRect(23,33,73,41,p);}}
        else{
            p.setTypeface(Typeface.create("sans-serif",Typeface.BOLD));p.setTextSize(68);
            Rect bounds=new Rect();p.getTextBounds(letter,0,letter.length(),bounds);
            cv.drawText(letter,48-(bounds.left+bounds.right)/2f,48-(bounds.top+bounds.bottom)/2f,p);
        }
        return Icon.createWithBitmap(b);
    }
    /** Same convention as the in-app rank discs: exact color, rank letter, nothing or an optional cross. */
    static Bitmap disc(String letter,int background,int ink,boolean cross){
        Bitmap b=Bitmap.createBitmap(192,192,Bitmap.Config.ARGB_8888);
        Canvas cv=new Canvas(b);Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(background);cv.drawCircle(96,96,90,p);
        // A neutral outline keeps black visible on dark cards and white on light cards.
        p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(4);p.setColor(0xff8a8a8a);cv.drawCircle(96,96,90,p);
        p.setStyle(Paint.Style.FILL);p.setColor(ink);
        if(letter.isEmpty()){
            if(cross){cv.drawRect(88,40,104,152,p);cv.drawRect(56,68,136,84,p);}
        }else{
            p.setTypeface(Typeface.create("sans-serif",Typeface.BOLD));p.setTextSize(118);
            Rect bounds=new Rect();p.getTextBounds(letter,0,letter.length(),bounds);
            cv.drawText(letter,96-(bounds.left+bounds.right)/2f,96-(bounds.top+bounds.bottom)/2f,p);
        }
        return b;
    }
    /** Fixed icon unless the notification is enabled in changing-icon mode with a known presentation. */
    static boolean syncLauncher(Context c,String raw){
        String bg=null,letter="";
        try{if(raw!=null){JSONObject d=new JSONObject(raw);bg=d.getString("bg");letter=d.getString("letter");}}catch(Exception ignored){}
        return LauncherIcon.apply(c,NotificationPolicy.launcherAlias(iconMode(c),enabled(c),bg,letter,emptyCross(c)));
    }
    /** After a deferred icon change: replace a present notification with a fresh row, so SystemUI shows the new icon. */
    static void repostAfterIconChange(Context c){synchronized(LOCK){
        String raw=prefs(c).getString("payload",null);
        if(!enabled(c)||raw==null||!active(c))return;
        manager(c).cancel(ID);publish(c,raw,"manual");
    }}
    // reason: real = changed liturgical content; manual = explicit user publication; reminder = absent only.
    static boolean publish(Context c,String raw,String reason){synchronized(LOCK){try{
        if(!enabled(c)||!allowed(c))return false;
        if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false;
        channels(c);NotificationChannel ch=manager(c).getNotificationChannel(channel(c));
        if(ch.getImportance()==NotificationManager.IMPORTANCE_NONE)return false;
        boolean present=active(c);
        if("reminder".equals(reason)&&(!needsReminder(c)||present))return true;
        JSONObject d=new JSONObject(raw);String date=d.getString("date"),id=d.getString("id"),title=d.getString("title"),rank=d.getString("rank"),letter=d.getString("letter"),bg=d.getString("bg"),fg=d.getString("fg");
        if(!date.matches("\\d{4}-\\d{2}-\\d{2}")||id.length()>200||title.isEmpty()||title.length()>500||rank.length()>300||!letter.matches("[SFfMmD]?")||!bg.matches("#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?")||!fg.matches("#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?"))return false;
        String signature=new org.json.JSONArray().put(date).put(id).put(title).put(rank).put(letter).put(bg).put(fg).put(channel(c)).toString();
        int background=parse(bg);
        String mode=iconMode(c);boolean cross=emptyCross(c),withDisc=NotificationPolicy.DISC.equals(mode);
        // SystemUI caches the app icon of a notification row: after an icon change, post a fresh row.
        boolean iconChanged=!"reminder".equals(reason)&&syncLauncher(c,raw);
        String visual=NotificationPolicy.appearanceKey(mode,letter,cross);
        boolean sameAppearance=visual.equals(prefs(c).getString("visual",""));
        if(!(iconChanged&&present)&&!NotificationPolicy.shouldPost(reason,present,signature.equals(prefs(c).getString("last","")),sameAppearance))return true;
        Intent intent=new Intent(c,AppActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=PendingIntent.getActivity(c,910,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b=new Notification.Builder(c,channel(c)).setSmallIcon(smallIcon(letter,cross))
            .setColor(background)
            .setContentTitle(LiturgicalText.styled(title)).setContentText(rank).setStyle(new Notification.BigTextStyle().bigText(rank)).setCategory(Notification.CATEGORY_EVENT)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setOnlyAlertOnce(true).setAutoCancel(false).setShowWhen(false).setContentIntent(open).setWhen(System.currentTimeMillis());
        if(withDisc)b.setLargeIcon(disc(letter,background,parse(fg),cross));
        // Channel changes were cancelled in configure. A content change updates the single notification;
        // unchanged content is never raised by a UI refresh, except a present icon requiring a visual migration.
        if(iconChanged&&present)manager(c).cancel(ID);
        manager(c).notify(ID,b.build());prefs(c).edit().putString("last",signature).putString("payload",raw).putInt("appearance",NotificationPolicy.APPEARANCE_VERSION).putString("visual",visual).commit();return true;
    }catch(Exception|OutOfMemoryError e){return false;}}}
    private static int parse(String value){if(value.length()==4)value="#"+value.charAt(1)+value.charAt(1)+value.charAt(2)+value.charAt(2)+value.charAt(3)+value.charAt(3);return Color.parseColor(value);}
}
