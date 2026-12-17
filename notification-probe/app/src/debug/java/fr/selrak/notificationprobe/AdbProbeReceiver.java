package fr.selrak.notificationprobe;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.os.*;
import android.service.notification.StatusBarNotification;
import android.util.Base64;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

// Only in the debug source set of the independent probe. Manifest requires DUMP (shell/system).
// No receiver in the production wallpaper app, no access to other apps' notifications.
public final class AdbProbeReceiver extends BroadcastReceiver {
 private static final String ACTION="fr.selrak.notificationprobe.ADB_TEST";
 private static int val(Intent i,String k,int size,int fallback){
  int n=i.getIntExtra(k,fallback);if(n<0||n>=size)throw new IllegalArgumentException(k);return n;
 }
 private static void stop(Context c){
  Notice.prefs(c).edit().putBoolean("enabled",false).putBoolean("pending",false).putBoolean("restore",false).putInt("reminder",0).commit();
  c.getSystemService(JobScheduler.class).cancel(ProbeModel.JOB);Reminder.cancel(c);Notice.manager(c).cancelAll();
 }
 private static JSONObject state(Context c)throws Exception{
  SharedPreferences p=Notice.prefs(c);Notice.channels(c);
  NotificationChannel channel=Notice.manager(c).getNotificationChannel(Notice.channel(c));
  JobScheduler js=c.getSystemService(JobScheduler.class);
  JSONObject o=new JSONObject();
  o.put("protocol",1).put("allowed",Notice.allowed(c)).put("sample",p.getInt("sample",0)).put("mode",p.getInt("mode",0))
   .put("iconTrial",p.getInt("iconTrial",0)).put("expectedTitle",ProbeModel.title(p.getInt("sample",0),p.getInt("iconTrial",0))).put("letter",ProbeModel.letter(p.getInt("sample",0)))
   .put("expectedColor",String.format("%08x",ProbeModel.trialColor(p.getInt("sample",0),p.getInt("iconTrial",0))))
   .put("enabled",p.getBoolean("enabled",false)).put("when",p.getLong("when",0))
   .put("restored",p.getInt("restored",0)).put("reminded",p.getInt("reminded",0))
   .put("ran",p.getLong("ran",0)).put("ranLocked",p.getBoolean("locked",false)).put("ranInteractive",p.getBoolean("interactive",true))
   .put("locked",c.getSystemService(KeyguardManager.class).isDeviceLocked()).put("interactive",c.getSystemService(PowerManager.class).isInteractive())
   .put("importance",channel.getImportance()).put("sound",channel.getSound()!=null).put("vibration",channel.shouldVibrate())
   .put("changeScheduled",js.getPendingJob(ProbeModel.JOB)!=null).put("reminderScheduled",js.getPendingJob(ProbeModel.REMINDER)!=null)
   .put("active",false);
  JobInfo reminder=js.getPendingJob(ProbeModel.REMINDER);if(reminder!=null)o.put("intervalMs",reminder.getIntervalMillis());
  for(StatusBarNotification sb:Notice.manager(c).getActiveNotifications()){
   if(sb.getId()!=ProbeModel.NOTICE)continue;
   Notification n=sb.getNotification();Icon small=n.getSmallIcon(),large=n.getLargeIcon();
   o.put("active",true).put("title",String.valueOf(n.extras.getCharSequence(Notification.EXTRA_TITLE)))
    .put("notificationWhen",n.when).put("postTime",sb.getPostTime()).put("channel",n.getChannelId())
    .put("category",n.category==null?"":n.category).put("priority",n.priority).put("ongoing",(n.flags&Notification.FLAG_ONGOING_EVENT)!=0)
    .put("smallType",small==null?-1:small.getType()).put("largeType",large==null?-1:large.getType())
    .put("actualStandardSmall",n.extras.getBoolean(ProbeModel.PREFER_SMALL))
    .put("actualSamsungSmall",n.extras.getBoolean(ProbeModel.SAMSUNG_SMALL))
    .put("actualAccent",String.format("%08x",n.color)).put("customContent",n.contentView!=null).put("customExpanded",n.bigContentView!=null);
   if(small!=null&&small.getType()==Icon.TYPE_BITMAP){
    Bitmap b=render(c,small);o.put("smallDigest",digest(b)).put("smallColor",String.format("%08x",b.getPixel(b.getWidth()/6,b.getHeight()/2)));
   }
   if(large!=null&&large.getType()==Icon.TYPE_BITMAP){
    Bitmap b=render(c,large);o.put("largeColor",String.format("%08x",b.getPixel(b.getWidth()/6,b.getHeight()/2)));
   }
  }return o;
 }
 private static Bitmap render(Context c,Icon icon){
  Bitmap b=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888);
  android.graphics.drawable.Drawable d=icon.loadDrawable(c);if(d==null)throw new IllegalStateException("icon missing");
  d.setBounds(0,0,96,96);d.draw(new android.graphics.Canvas(b));return b;
 }
 private static String digest(Bitmap b)throws Exception{
  MessageDigest md=MessageDigest.getInstance("SHA-256");
  for(int y=0;y<b.getHeight();y++)for(int x=0;x<b.getWidth();x++){int v=b.getPixel(x,y);md.update((byte)(v>>>24));md.update((byte)(v>>>16));md.update((byte)(v>>>8));md.update((byte)v);}
  return Base64.encodeToString(md.digest(),Base64.NO_WRAP);
 }
 @Override public void onReceive(Context c,Intent i){
  if(!ACTION.equals(i.getAction())||!isOrderedBroadcast())return;
  try{
   SharedPreferences p=Notice.prefs(c);String op=i.getStringExtra("op");
   if("configure".equals(op)){
    int sample=val(i,"sample",ProbeModel.SAMPLES.length,0),mode=val(i,"mode",3,0),channel=val(i,"channel",3,1),cat=val(i,"category",4,1),rem=val(i,"reminder",3,0),change=val(i,"change",3,1);
    int trial=val(i,"iconTrial",ProbeModel.ICON_TRIALS.length,0);
    stop(c);p.edit().putInt("iconTrial",trial).putInt("sample",sample).putInt("mode",mode).putInt("channel",channel).putInt("category",cat)
     .putBoolean("ongoing",i.getBooleanExtra("ongoing",false)).putBoolean("restore",i.getBooleanExtra("restore",false))
     .putBoolean("dynamicSmall",true).putBoolean("legacyMax",i.getBooleanExtra("legacy",false)).putInt("reminder",rem).putInt("changeMode",change)
     .putBoolean("enabled",true).putLong("when",System.currentTimeMillis()).putLong("ran",0).putInt("restored",0).putInt("reminded",0).commit();
    if(!Notice.post(c)){stop(c);throw new IllegalStateException("post refused");}Reminder.schedule(c);
   }else if("publish".equals(op)){
    if(!p.getBoolean("enabled",false))throw new IllegalStateException("disabled");
    int action=val(i,"change",3,1);boolean active=Notice.active(c);
    if(active&&action==ProbeModel.FRESH){Notice.manager(c).cancel(ProbeModel.NOTICE);active=false;}
    p.edit().putInt("sample",val(i,"sample",ProbeModel.SAMPLES.length,p.getInt("sample",0)))
     .putLong("when",ProbeModel.timestamp(active,action,p.getLong("when",0),System.currentTimeMillis())).commit();
    if(!Notice.post(c))throw new IllegalStateException("post refused");
   }else if("schedule".equals(op)){
    if(!p.getBoolean("enabled",false))throw new IllegalStateException("disabled");
    long token=System.currentTimeMillis();p.edit().putLong("token",token).putLong("ran",0).commit();
    if(!ProbeSchedule.change(c,token))throw new IllegalStateException("schedule refused");
   }else if("remove_for_test".equals(op)){
    // Simulates absence only; NOT a physical swipe or deleteIntent test.
    Notice.manager(c).cancel(ProbeModel.NOTICE);
   }else if("stop".equals(op)){stop(c);}
   else if(!"state".equals(op))throw new IllegalArgumentException("operation");
   setResultCode(1);setResultData("PROBE64:"+Base64.encodeToString(state(c).toString().getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP));
  }catch(Exception e){setResultCode(2);setResultData("PROBE_ERROR:"+e.getClass().getSimpleName()+":"+e.getMessage());}
 }
}
