package fr.selrak.notificationprobe;
import android.app.job.JobScheduler;
import android.content.*;
public final class ProbeReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){
  SharedPreferences p=Notice.prefs(c);
  if("fr.selrak.notificationprobe.DISMISSED".equals(i.getAction())){
   if(Notice.active(c)||!p.getBoolean("enabled",false))return;
   if(ProbeModel.shouldRestore(p.getBoolean("enabled",false),p.getBoolean("ongoing",true),p.getBoolean("restore",false))){
    boolean ok=Notice.post(c);
    if(ok){p.edit().putInt("restored",p.getInt("restored",0)+1).putString("result","Notification restaurée après balayage.").commit();return;}
   }
   if(ProbeModel.reminderInterval(p.getInt("reminder",0))>0){
    p.edit().putString("result","Notification retirée ; prochain rappel maintenu.").commit();return;
   }
   p.edit().putBoolean("enabled",false).putBoolean("pending",false).putString("result","Notification retirée manuellement (restauration inactive ou refusée).").commit();
   c.getSystemService(JobScheduler.class).cancel(ProbeModel.JOB);return;
  }
  if(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())){
   p.edit().putBoolean("pending",false).putString("result","Redémarrage détecté.").commit();
   if(p.getBoolean("enabled",false)){
    Reminder.schedule(c);
    boolean ok=Notice.post(c);
    p.edit().putString("result",ok?"Notification restaurée après démarrage.":"Restauration refusée (permission ou canal).").commit();
   }
  }
 }
}
