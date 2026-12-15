package fr.selrak.lockstarprobe;
import android.app.KeyguardManager;
import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;
import android.os.PowerManager;

public final class ProbeJob extends JobService {
 @Override public boolean onStartJob(JobParameters params){
  SharedPreferences p=ProbeWidget.prefs(this);
  long token=params.getExtras().getLong("token",-1);
  if(!p.getBoolean("pending",false)||token!=p.getLong("token",0))return false;
  boolean locked=getSystemService(KeyguardManager.class).isDeviceLocked();
  boolean interactive=getSystemService(PowerManager.class).isInteractive();
  int count=ProbeWidget.ids(this).length;
  long now=System.currentTimeMillis();
  int next=ProbeModel.bounded(p.getInt("next",1),ProbeModel.SAMPLES.length,1);
  if(!p.edit().putInt("sample",next).putBoolean("pending",false).putLong("ran",now).putBoolean("locked",locked).putBoolean("interactive",interactive).commit())return false;
  try{
   ProbeWidget.updateAll(this);
   p.edit().putString("result","Actualisation envoyée à "+count+" widget(s).").commit();
  }catch(RuntimeException e){p.edit().putString("result","Échec de l’actualisation : "+e.getClass().getSimpleName()).commit();}
  return false;
 }
 @Override public boolean onStopJob(JobParameters params){return false;}
}
