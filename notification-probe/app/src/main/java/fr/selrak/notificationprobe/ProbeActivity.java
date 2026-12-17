package fr.selrak.notificationprobe;
import android.Manifest;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.text.DateFormat;
import java.util.Date;
public final class ProbeActivity extends Activity {
 LinearLayout root;Spinner sample,mode,channel,category,changeMode,reminder,iconTrial;CheckBox ongoing,legacyMax,restore,dynamicSmall;TextView status;SharedPreferences p;
 int dp(float v){return Math.round(v*getResources().getDisplayMetrics().density);}
 TextView text(String s,int sp){TextView t=new TextView(this);t.setText(s);t.setTextSize(sp);t.setTextColor(Color.rgb(33,33,33));t.setPadding(0,dp(6),0,dp(6));root.addView(t);return t;}
 Spinner choice(String title,String[] values,int sel){text(title,14);Spinner s=new Spinner(this);ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,values);a.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);s.setAdapter(a);s.setSelection(ProbeModel.bounded(sel,values.length));root.addView(s,new LinearLayout.LayoutParams(-1,dp(52)));return s;}
 void button(String title,View.OnClickListener action){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setOnClickListener(action);root.addView(b,new LinearLayout.LayoutParams(-1,-2));}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);p=Notice.prefs(this);Notice.channels(this);
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(Color.rgb(250,248,245));
  root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(18),dp(16),dp(18),dp(16));scroll.addView(root);setContentView(scroll);
  if(Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets in=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(in.left,in.top,in.right,in.bottom);return i;});
  text("Test Notification liturgique · 0.4.0",23);
  text("Prototype indépendant : exemples fixes, pas de calcul liturgique ni changement de fond. La flèche de la notification développe les détails ; toucher le corps ouvre cette application. Le classement et le verrouillage dépendent de Samsung.",15);
  String[] names=new String[ProbeModel.SAMPLES.length];for(int i=0;i<names.length;i++)names[i]=ProbeModel.SAMPLES[i].title;
  sample=choice("Exemple",names,p.getInt("sample",0));mode=choice("Rendu du disque",ProbeModel.MODES,p.getInt("mode",0));channel=choice("Canal",ProbeModel.CHANNELS,p.getInt("channel",0));
  iconTrial=choice("Essai de l’icône à gauche de la carte",ProbeModel.ICON_TRIALS,p.getInt("iconTrial",0));
  text("R/A/B/C/D : même carte native, petite icône dynamique, accent liturgique, pas de grande icône. D envoie un bitmap coloré. Les autres options de rendu ne s’appliquent qu’au mode historique. Ne pas modifier le réglage global Samsung.",14);
  ongoing=new CheckBox(this);ongoing.setText("Notification persistante (ongoing)");ongoing.setChecked(p.getBoolean("ongoing",true));root.addView(ongoing);
  category=choice("Catégorie Android",ProbeModel.CATEGORIES,p.getInt("category",0));
  legacyMax=new CheckBox(this);legacyMax.setText("Ancienne priorité PRIORITY_MAX (expérimental)");legacyMax.setChecked(p.getBoolean("legacyMax",false));root.addView(legacyMax);
  restore=new CheckBox(this);restore.setText("Restaurer après balayage individuel (si persistante)");restore.setChecked(p.getBoolean("restore",false));root.addView(restore);
  dynamicSmall=new CheckBox(this);dynamicSmall.setText("Petite icône dynamique (rang monochrome)");dynamicSmall.setChecked(p.getBoolean("dynamicSmall",true));root.addView(dynamicSmall);
  reminder=choice("Rappel périodique (approximatif)",ProbeModel.REMINDERS,p.getInt("reminder",0));
  text("Les options sont enregistrées lors de la publication. Le canal élevé peut provoquer un pop-up malgré l’absence de son : le signaler. La restauration peut être arrêtée avec le bouton Retirer.",14);
  button("Publier / actualiser — horodatage conservé",v->publish(false,ProbeModel.KEEP));
  button("Actualiser l’horodatage — même notification",v->publish(false,ProbeModel.REFRESH));
  button("Retirer et republier — nouvelle notification",v->publish(false,ProbeModel.FRESH));
  changeMode=choice("Lors du changement simulé de célébration",ProbeModel.CHANGE_MODES,p.getInt("changeMode",0));
  button("Test en veille : changement après 1 min",v->publish(true,ProbeModel.KEEP));
  button("Publier une notification concurrente",v->{if(!Notice.allowed(this)){permission();return;}Notice.competitor(this);show();});
  button("Retirer seulement la notification concurrente",v->{Notice.manager(this).cancel(ProbeModel.COMPETITOR);show();});
  button("Retirer les notifications et annuler le test",v->{p.edit().putBoolean("enabled",false).putBoolean("restore",false).putInt("reminder",0).putString("result","Notifications retirées.").commit();reminder.setSelection(0);Reminder.cancel(this);cancel();restore.setChecked(false);Notice.manager(this).cancelAll();show();});
  button("Paramètres de notification Android",v->startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName())));
  text("Retirer le concurrent avant les essais de classement : Samsung peut regrouper les notifications d’une même appli. Recevoir une vraie notification externe. Comparer les catégories et importances une à une. Pour la veille, verrouiller immédiatement puis observer après 2 et 5 minutes. Le travail en attente n’est pas persistant après redémarrage.",14);
  button("Copier le diagnostic",v->{show();getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Diagnostic notification",status.getText()));});
  status=text("",13);
 }
 void permission(){
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},1);}
  else Toast.makeText(this,"Autoriser les notifications dans les paramètres Android.",Toast.LENGTH_LONG).show();
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){super.onRequestPermissionsResult(code,permissions,grants);show();if(code==1&&grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)Toast.makeText(this,"Autorisé : appuyer de nouveau sur Publier.",Toast.LENGTH_LONG).show();}
 void cancel(){getSystemService(JobScheduler.class).cancel(ProbeModel.JOB);p.edit().putBoolean("pending",false).commit();}
 boolean active(){return Notice.active(this);}
 void publish(boolean delayed,int action){
  if(!Notice.allowed(this)){permission();return;}
  boolean wasActive=active();int oldChannel=p.getInt("channel",0),newChannel=channel.getSelectedItemPosition(),newTrial=iconTrial.getSelectedItemPosition();
  cancel();if(wasActive&&(oldChannel!=newChannel||p.getInt("iconTrial",0)!=newTrial||action==ProbeModel.FRESH)){Notice.manager(this).cancel(ProbeModel.NOTICE);wasActive=false;}
  long token=System.currentTimeMillis();
  p.edit().putInt("sample",sample.getSelectedItemPosition()).putInt("mode",mode.getSelectedItemPosition()).putInt("channel",newChannel).putInt("iconTrial",newTrial)
   .putBoolean("ongoing",ongoing.isChecked()).putBoolean("enabled",true)
   .putInt("category",category.getSelectedItemPosition()).putBoolean("legacyMax",legacyMax.isChecked()).putBoolean("restore",restore.isChecked())
   .putBoolean("dynamicSmall",dynamicSmall.isChecked()).putInt("reminder",reminder.getSelectedItemPosition()).putInt("changeMode",changeMode.getSelectedItemPosition()).putLong("when",ProbeModel.timestamp(wasActive,action,p.getLong("when",0),token))
   .putLong("token",token).putLong("ran",0).putBoolean("pending",false).putString("result","Publication demandée.").commit();
  if(!Notice.post(this)){p.edit().putBoolean("enabled",false).putString("result","Publication refusée (permission ou canal).").commit();Reminder.cancel(this);show();return;}
  Reminder.schedule(this);
  if(delayed){
   ProbeSchedule.change(this,token);
  }else p.edit().putString("result","Publication envoyée — "+ProbeModel.CHANGE_MODES[action]).commit();
  show();
 }
 @Override protected void onResume(){super.onResume();if(status!=null){sample.setSelection(ProbeModel.bounded(p.getInt("sample",0),ProbeModel.SAMPLES.length));iconTrial.setSelection(ProbeModel.bounded(p.getInt("iconTrial",0),ProbeModel.ICON_TRIALS.length));show();}}
 void show(){
  if(status==null)return;NotificationManager m=Notice.manager(this);
  String s="Diagnostic\nAutorisation : "+Notice.allowed(this)+"\nLiturgie présente : "+active()+"\nCanal : "+Notice.channel(this)
   +"\nImportance réelle : "+m.getNotificationChannel(Notice.channel(this)).getImportance()+"\nPersistante demandée : "+p.getBoolean("ongoing",true)
   +"\nCatégorie : "+ProbeModel.CATEGORIES[ProbeModel.bounded(p.getInt("category",0),ProbeModel.CATEGORIES.length)]+"\nPRIORITY_MAX demandé : "+p.getBoolean("legacyMax",false)+"\nRestauration : "+p.getBoolean("restore",false)+" ; nombre : "+p.getInt("restored",0)+"\nRappels : "+ProbeModel.REMINDERS[ProbeModel.bounded(p.getInt("reminder",0),ProbeModel.REMINDERS.length)]+" ; nombre : "+p.getInt("reminded",0)+"\nEssai de carte : "+ProbeModel.ICON_TRIALS[ProbeModel.bounded(p.getInt("iconTrial",0),ProbeModel.ICON_TRIALS.length)]+"\nPetite icône dynamique : "+p.getBoolean("dynamicSmall",true)+"\nHorodatage : "+DateFormat.getDateTimeInstance().format(new Date(p.getLong("when",0)))+"\n"+p.getString("result","Pas encore de test.");
  long ran=p.getLong("ran",0);if(ran>0)s+="\nExécution : "+DateFormat.getDateTimeInstance().format(new Date(ran))+"\nVerrouillé : "+p.getBoolean("locked",false)+" ; écran interactif : "+p.getBoolean("interactive",false);
  if(p.getBoolean("pending",false))s+="\nJob présent : "+(getSystemService(JobScheduler.class).getPendingJob(ProbeModel.JOB)!=null);
  for(android.service.notification.StatusBarNotification n:m.getActiveNotifications())s+="\nID "+n.getId()+" — flags 0x"+Integer.toHexString(n.getNotification().flags)+" ; catégorie "+n.getNotification().category+" ; priority "+n.getNotification().priority+" ; postTime "+DateFormat.getDateTimeInstance().format(new Date(n.getPostTime()))+" ; group "+n.getGroupKey();
  status.setText(s);
 }
}
