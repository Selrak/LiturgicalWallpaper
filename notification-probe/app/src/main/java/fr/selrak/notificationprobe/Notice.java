package fr.selrak.notificationprobe;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.os.Build;
import android.os.Bundle;
import android.widget.RemoteViews;

final class Notice {
 static final String LOW="liturgical_low", NORMAL="liturgical_normal", HIGH="liturgical_high", OTHER="competitor";
 static android.content.SharedPreferences prefs(Context c){return c.getSharedPreferences("probe",Context.MODE_PRIVATE);}
 static NotificationManager manager(Context c){return c.getSystemService(NotificationManager.class);}
 static boolean allowed(Context c){return (Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)&&manager(c).areNotificationsEnabled();}
 static void channels(Context c){
  make(c,LOW,"Liturgie — silencieuse",NotificationManager.IMPORTANCE_LOW);
  make(c,NORMAL,"Liturgie — importance normale, sans son",NotificationManager.IMPORTANCE_DEFAULT);
  make(c,HIGH,"Liturgie — importance élevée, sans son",NotificationManager.IMPORTANCE_HIGH);
  make(c,OTHER,"Autre notification de test",NotificationManager.IMPORTANCE_DEFAULT);
 }
 private static void make(Context c,String id,String name,int importance){
  NotificationChannel ch=new NotificationChannel(id,name,importance);
  ch.setSound(null,null);ch.enableVibration(false);ch.enableLights(false);ch.setShowBadge(false);ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
  manager(c).createNotificationChannel(ch);
 }
 static String channel(Context c){int i=prefs(c).getInt("channel",0);return i==2?HIGH:i==1?NORMAL:LOW;}
 static Bitmap disk(int sample,boolean glyph){
  Bitmap b=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888);
  Canvas cv=new Canvas(b);Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
  p.setColor(glyph?Color.WHITE:ProbeModel.diskColor(sample));cv.drawCircle(48,48,41,p);
  if(!glyph){p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(3);p.setColor(0xff888888);cv.drawCircle(48,48,41,p);p.setStyle(Paint.Style.FILL);}
  if(ProbeModel.letter(sample).isEmpty())return b;
  p.setTypeface(Typeface.create("sans-serif",Typeface.BOLD));p.setTextSize(60);p.setTextAlign(Paint.Align.CENTER);
  float baseline=48-(p.ascent()+p.descent())/2;
  if(glyph)p.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.CLEAR));else p.setColor(ProbeModel.ink(sample));
  cv.drawText(ProbeModel.letter(sample),48,baseline,p);return b;
 }
 private static PendingIntent open(Context c){return PendingIntent.getActivity(c,0,new Intent(c,ProbeActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
 private static PendingIntent deleted(Context c){return PendingIntent.getBroadcast(c,1,new Intent(c,ProbeReceiver.class).setAction("fr.selrak.notificationprobe.DISMISSED"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);}
 private static RemoteViews band(Context c,int sample,ProbeModel.Sample s){
  Bitmap stripe=Bitmap.createBitmap(12,72,Bitmap.Config.ARGB_8888);
  stripe.eraseColor(0xff808080);
  Paint paint=new Paint();paint.setColor(ProbeModel.trialColor(sample,ProbeModel.BAND));
  new Canvas(stripe).drawRect(1,1,11,71,paint);
  RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.notice_band);
  view.setImageViewBitmap(R.id.liturgical_band,stripe);
  view.setContentDescription(R.id.liturgical_band,"Couleur liturgique : "+s.color);
  view.setTextViewText(R.id.title,ProbeModel.title(sample,ProbeModel.BAND));
  view.setTextViewText(R.id.subtitle,s.shortText);
  return view;
 }
 static boolean active(Context c){for(android.service.notification.StatusBarNotification n:manager(c).getActiveNotifications())if(n.getId()==ProbeModel.NOTICE)return true;return false;}
 static boolean post(Context c){
  channels(c);
  if(!allowed(c)||manager(c).getNotificationChannel(channel(c)).getImportance()==NotificationManager.IMPORTANCE_NONE)return false;
  if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false;
  SharedPreferences p=prefs(c);ProbeModel.Sample s=ProbeModel.sample(p.getInt("sample",0));
  int mode=ProbeModel.bounded(p.getInt("mode",0),ProbeModel.MODES.length);
  int trial=ProbeModel.bounded(p.getInt("iconTrial",0),ProbeModel.ICON_TRIALS.length);
  int sample=p.getInt("sample",0);
  Notification.Builder b=new Notification.Builder(c,channel(c)).setSmallIcon(R.drawable.ic_cross)
   .setContentTitle(ProbeModel.title(sample,trial)).setContentText(trial==0||ProbeModel.pureTrial(trial)?s.shortText:s.title).setStyle(new Notification.BigTextStyle().bigText(s.expanded()))
   .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(p.getBoolean("ongoing",true)).setOnlyAlertOnce(true)
   .setAutoCancel(false).setShowWhen(false).setContentIntent(open(c)).setDeleteIntent(deleted(c));
  if(trial!=0){
   // Public Bundle API; standard AndroidX key and compatibility key observed on One UI 9.
   Bundle extras=new Bundle();
   if(ProbeModel.standardSmall(trial))extras.putBoolean(ProbeModel.PREFER_SMALL,true);
   if(ProbeModel.samsungSmall(trial))extras.putBoolean(ProbeModel.SAMSUNG_SMALL,true);
   b.addExtras(extras).setColor(ProbeModel.trialColor(sample,trial));
   if(ProbeModel.fullTrial(trial)){
    int icon=c.getResources().getIdentifier(ProbeModel.fullIcon(sample,trial),"drawable",c.getPackageName());
    if(icon==0)return false;
    b.setSmallIcon(icon);
   }else if(!ProbeModel.bandTrial(trial))b.setSmallIcon(android.graphics.drawable.Icon.createWithBitmap(disk(sample,!ProbeModel.coloredSmall(trial))));
   if(trial==ProbeModel.BAND){
    b.setStyle(new Notification.DecoratedCustomViewStyle())
     .setCustomContentView(band(c,sample,s)).setCustomBigContentView(band(c,sample,s));
   }
  }else if(p.getBoolean("dynamicSmall",true))b.setSmallIcon(android.graphics.drawable.Icon.createWithBitmap(disk(sample,true)));
  String category=ProbeModel.category(p.getInt("category",0));if(category!=null)b.setCategory(category);
  if(p.getBoolean("legacyMax",false))b.setPriority(Notification.PRIORITY_MAX);
  if(trial==0&&mode==0)b.setLargeIcon(disk(sample,false));
  if(trial==0&&mode==1)b.setColor(ProbeModel.diskColor(sample));
  if(trial==0&&mode==2){
   RemoteViews small=new RemoteViews(c.getPackageName(),R.layout.notice_small);
   small.setImageViewBitmap(R.id.disk,disk(sample,false));small.setTextViewText(R.id.title,s.title);small.setTextViewText(R.id.subtitle,s.shortText);
   RemoteViews big=new RemoteViews(c.getPackageName(),R.layout.notice_big);
   big.setImageViewBitmap(R.id.disk,disk(sample,false));big.setTextViewText(R.id.title,s.title);big.setTextViewText(R.id.details,s.expanded());
   b.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(small).setCustomBigContentView(big);
  }
  // Timestamp chosen explicitly by the experiment; no future dates or periodic bump.
  b.setWhen(p.getLong("when",System.currentTimeMillis()));
  manager(c).notify(ProbeModel.NOTICE,b.build());return true;
 }
 static boolean competitor(Context c){
  channels(c);if(!allowed(c))return false;
  if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false;
  if(manager(c).getNotificationChannel(OTHER).getImportance()==NotificationManager.IMPORTANCE_NONE)return false;
  manager(c).notify(ProbeModel.COMPETITOR,new Notification.Builder(c,OTHER).setSmallIcon(R.drawable.ic_cross)
   .setContentTitle("Notification concurrente de test").setContentText("Nouvelle notification ordinaire — comparer sa position.")
   .setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(true).setAutoCancel(true).setContentIntent(open(c)).build());return true;
 }
}
