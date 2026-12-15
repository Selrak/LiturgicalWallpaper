package fr.selrak.notificationprobe;
import android.app.KeyguardManager;
import android.app.job.*;
import android.content.SharedPreferences;
import android.os.PowerManager;
public final class ProbeJob extends JobService {
 @Override public boolean onStartJob(JobParameters args){
  SharedPreferences p=Notice.prefs(this);
  if(!p.getBoolean("enabled",false)||!p.getBoolean("pending",false)||args.getExtras().getLong("token",-1)!=p.getLong("token",0))return false;
  boolean locked=getSystemService(KeyguardManager.class).isDeviceLocked();
  boolean interactive=getSystemService(PowerManager.class).isInteractive();
  p.edit().putInt("sample",ProbeModel.next(p.getInt("sample",0))).putBoolean("pending",false)
   .putLong("ran",System.currentTimeMillis()).putBoolean("locked",locked).putBoolean("interactive",interactive).commit();
  boolean ok=Notice.post(this);p.edit().putString("result",ok?"Actualisation envoyée.":"Actualisation refusée.").commit();return false;
 }
 @Override public boolean onStopJob(JobParameters p){return false;}
}
