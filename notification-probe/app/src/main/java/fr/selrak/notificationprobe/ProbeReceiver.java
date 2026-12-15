package fr.selrak.notificationprobe;
import android.app.job.JobScheduler;
import android.content.*;
public final class ProbeReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){
  SharedPreferences p=Notice.prefs(c);
  if("fr.selrak.notificationprobe.DISMISSED".equals(i.getAction())){
   p.edit().putBoolean("enabled",false).putBoolean("pending",false).putString("result","Notification retirée manuellement.").commit();
   c.getSystemService(JobScheduler.class).cancel(ProbeModel.JOB);return;
  }
  if(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())){
   p.edit().putBoolean("pending",false).putString("result","Redémarrage détecté.").commit();
   if(p.getBoolean("enabled",false)){
    boolean ok=Notice.post(c);
    p.edit().putString("result",ok?"Notification restaurée après démarrage.":"Restauration refusée (permission ou canal).").commit();
   }
  }
 }
}
