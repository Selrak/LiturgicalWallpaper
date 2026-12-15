package fr.selrak.notificationprobe;
import android.app.job.*;
import android.content.*;
final class Reminder {
 static void cancel(Context c){c.getSystemService(JobScheduler.class).cancel(ProbeModel.REMINDER);}
 static void schedule(Context c){
  cancel(c);SharedPreferences p=Notice.prefs(c);long ms=ProbeModel.reminderInterval(p.getInt("reminder",0));
  if(!p.getBoolean("enabled",false)||ms==0)return;
  JobInfo info=new JobInfo.Builder(ProbeModel.REMINDER,new ComponentName(c,ProbeJob.class)).setPeriodic(ms).build();
  if(c.getSystemService(JobScheduler.class).schedule(info)!=JobScheduler.RESULT_SUCCESS)p.edit().putString("result","Rappel périodique refusé.").apply();
 }
 static void fire(Context c){
  SharedPreferences p=Notice.prefs(c);if(!p.getBoolean("enabled",false)||ProbeModel.reminderInterval(p.getInt("reminder",0))==0)return;
  // Do not bump a notification already present; restore only when absent.
  if(Notice.active(c))return;
  p.edit().putLong("when",System.currentTimeMillis()).commit();
  boolean ok=Notice.post(c);
  if(ok)p.edit().putInt("reminded",p.getInt("reminded",0)+1).putString("result","Notification remise par rappel.").commit();
 }
}
