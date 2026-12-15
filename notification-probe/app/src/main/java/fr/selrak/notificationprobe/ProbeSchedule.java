package fr.selrak.notificationprobe;
import android.app.job.*;
import android.content.*;
import android.os.PersistableBundle;
final class ProbeSchedule {
 static boolean change(Context c,long token){
  SharedPreferences p=Notice.prefs(c);PersistableBundle extras=new PersistableBundle();extras.putLong("token",token);
  p.edit().putBoolean("pending",true).putString("result","Test planifié.").commit();
  try{
   JobInfo job=new JobInfo.Builder(ProbeModel.JOB,new ComponentName(c,ProbeJob.class)).setMinimumLatency(ProbeModel.DELAY).setOverrideDeadline(ProbeModel.DEADLINE).setExtras(extras).build();
   if(c.getSystemService(JobScheduler.class).schedule(job)!=JobScheduler.RESULT_SUCCESS)throw new IllegalStateException();
   return true;
  }catch(RuntimeException e){p.edit().putBoolean("pending",false).putString("result","Planification refusée.").commit();return false;}
 }
}
