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
 LinearLayout root;Spinner sample,mode,channel;CheckBox ongoing;TextView status;SharedPreferences p;
 int dp(float v){return Math.round(v*getResources().getDisplayMetrics().density);}
 TextView text(String s,int sp){TextView t=new TextView(this);t.setText(s);t.setTextSize(sp);t.setTextColor(Color.rgb(33,33,33));t.setPadding(0,dp(6),0,dp(6));root.addView(t);return t;}
 Spinner choice(String title,String[] values,int sel){text(title,14);Spinner s=new Spinner(this);ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,values);a.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);s.setAdapter(a);s.setSelection(ProbeModel.bounded(sel,values.length));root.addView(s,new LinearLayout.LayoutParams(-1,dp(52)));return s;}
 void button(String title,View.OnClickListener action){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setOnClickListener(action);root.addView(b,new LinearLayout.LayoutParams(-1,-2));}
 @Override public void onCreate(Bundle b){
  super.onCreate(b);p=Notice.prefs(this);Notice.channels(this);
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(Color.rgb(250,248,245));
  root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(18),dp(16),dp(18),dp(16));scroll.addView(root);setContentView(scroll);
  if(Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets in=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(in.left,in.top,in.right,in.bottom);return i;});
  text("Test Notification liturgique · 0.1.0",23);
  text("Prototype indépendant : exemples fixes, pas de calcul liturgique ni changement de fond. La flèche de la notification développe les détails ; toucher le corps ouvre cette application. Le classement et le verrouillage dépendent de Samsung.",15);
  String[] names=new String[ProbeModel.SAMPLES.length];for(int i=0;i<names.length;i++)names[i]=ProbeModel.SAMPLES[i].title;
  sample=choice("Exemple",names,p.getInt("sample",0));mode=choice("Rendu du disque",ProbeModel.MODES,p.getInt("mode",0));channel=choice("Canal",ProbeModel.CHANNELS,p.getInt("channel",0));
  ongoing=new CheckBox(this);ongoing.setText("Notification persistante (ongoing)");ongoing.setChecked(p.getBoolean("ongoing",true));root.addView(ongoing);
  button("Publier / actualiser",v->publish(false));
  button("Test en veille : changement après 1 min",v->publish(true));
  button("Publier une notification concurrente",v->{if(!Notice.allowed(this)){permission();return;}Notice.competitor(this);show();});
  button("Retirer les notifications et annuler le test",v->{cancel();p.edit().putBoolean("enabled",false).putString("result","Notifications retirées.").commit();Notice.manager(this).cancelAll();show();});
  button("Paramètres de notification Android",v->startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName())));
  text("Comparer les trois rendus sur le verrouillage et dans le tiroir. Tester le tri Samsung avec de vraies notifications d’autres applications ; le concurrent de test peut être regroupé avec la liturgie. Pour la veille, verrouiller immédiatement et observer après 2 puis 5 minutes. Après le test, redémarrer pour vérifier la restauration. Le job en attente n’est pas persistant.",14);
  button("Copier le diagnostic",v->{show();getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Diagnostic notification",status.getText()));});
  status=text("",13);
 }
 void permission(){
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},1);}
  else Toast.makeText(this,"Autoriser les notifications dans les paramètres Android.",Toast.LENGTH_LONG).show();
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){super.onRequestPermissionsResult(code,permissions,grants);show();if(code==1&&grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)Toast.makeText(this,"Autorisé : appuyer de nouveau sur Publier.",Toast.LENGTH_LONG).show();}
 void cancel(){getSystemService(JobScheduler.class).cancel(ProbeModel.JOB);p.edit().putBoolean("pending",false).commit();}
 boolean active(){for(android.service.notification.StatusBarNotification n:Notice.manager(this).getActiveNotifications())if(n.getId()==ProbeModel.NOTICE)return true;return false;}
 void publish(boolean delayed){
  if(!Notice.allowed(this)){permission();return;}
  boolean wasActive=active();int oldChannel=p.getInt("channel",0),newChannel=channel.getSelectedItemPosition();
  cancel();if(wasActive&&oldChannel!=newChannel){Notice.manager(this).cancel(ProbeModel.NOTICE);wasActive=false;}
  long token=System.currentTimeMillis();
  p.edit().putInt("sample",sample.getSelectedItemPosition()).putInt("mode",mode.getSelectedItemPosition()).putInt("channel",newChannel)
   .putBoolean("ongoing",ongoing.isChecked()).putBoolean("enabled",true).putLong("when",wasActive?p.getLong("when",token):token)
   .putLong("token",token).putLong("ran",0).putBoolean("pending",false).putString("result","Publication demandée.").commit();
  if(!Notice.post(this)){p.edit().putBoolean("enabled",false).putString("result","Publication refusée (permission ou canal).").commit();show();return;}
  if(delayed){
   PersistableBundle extras=new PersistableBundle();extras.putLong("token",token);
   p.edit().putBoolean("pending",true).putString("result","Test planifié.").commit();
   try{
    JobInfo job=new JobInfo.Builder(ProbeModel.JOB,new ComponentName(this,ProbeJob.class)).setMinimumLatency(ProbeModel.DELAY).setOverrideDeadline(ProbeModel.DEADLINE).setExtras(extras).build();
    if(getSystemService(JobScheduler.class).schedule(job)!=JobScheduler.RESULT_SUCCESS)throw new IllegalStateException();
   }catch(RuntimeException e){p.edit().putBoolean("pending",false).putString("result","Planification refusée.").commit();}
  }else p.edit().putString("result","Publication envoyée.").commit();
  show();
 }
 @Override protected void onResume(){super.onResume();if(status!=null){sample.setSelection(ProbeModel.bounded(p.getInt("sample",0),ProbeModel.SAMPLES.length));show();}}
 void show(){
  if(status==null)return;NotificationManager m=Notice.manager(this);
  String s="Diagnostic\nAutorisation : "+Notice.allowed(this)+"\nLiturgie présente : "+active()+"\nCanal : "+Notice.channel(this)
   +"\nImportance réelle : "+m.getNotificationChannel(Notice.channel(this)).getImportance()+"\nPersistante demandée : "+p.getBoolean("ongoing",true)
   +"\n"+p.getString("result","Pas encore de test.");
  long ran=p.getLong("ran",0);if(ran>0)s+="\nExécution : "+DateFormat.getDateTimeInstance().format(new Date(ran))+"\nVerrouillé : "+p.getBoolean("locked",false)+" ; écran interactif : "+p.getBoolean("interactive",false);
  if(p.getBoolean("pending",false))s+="\nJob présent : "+(getSystemService(JobScheduler.class).getPendingJob(ProbeModel.JOB)!=null);
  for(android.service.notification.StatusBarNotification n:m.getActiveNotifications())s+="\nID "+n.getId()+" — flags 0x"+Integer.toHexString(n.getNotification().flags);
  status.setText(s);
 }
}
