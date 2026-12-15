package fr.selrak.lockstarprobe;
import android.app.Activity;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.PersistableBundle;
import android.graphics.Color;
import android.view.View;
import android.view.WindowInsets;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;
import java.text.DateFormat;
import java.util.Date;

public final class ProbeActivity extends Activity {
 private LinearLayout content;
 private Spinner sample,size,font;
 private CheckBox black;
 private TextView status;
 private SharedPreferences p;
 private int dp(float v){return Math.round(v*getResources().getDisplayMetrics().density);}
 private TextView text(String value,int sp){
  TextView t=new TextView(this);t.setText(value);t.setTextSize(sp);t.setTextColor(Color.rgb(33,33,33));t.setPadding(0,dp(6),0,dp(6));content.addView(t);return t;
 }
 private Spinner choice(String title,String[] labels,int selected){
  text(title,14);
  Spinner s=new Spinner(this);
  ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_item,labels);
  a.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);s.setAdapter(a);
  s.setSelection(selected);content.addView(s,new LinearLayout.LayoutParams(-1,dp(48)));return s;
 }
 private void button(String title,View.OnClickListener action){
  Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setOnClickListener(action);content.addView(b,new LinearLayout.LayoutParams(-1,-2));
 }
 @Override public void onCreate(Bundle b){
  super.onCreate(b);p=ProbeWidget.prefs(this);
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(Color.rgb(250,248,245));
  content=new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);content.setPadding(dp(18),dp(16),dp(18),dp(16));
  if(android.os.Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,i)->{
   android.graphics.Insets in=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
   v.setPadding(in.left,in.top,in.right,in.bottom);return i;
  });
  scroll.addView(content);setContentView(scroll);
  text("Test LockStar · 0.4.0",23);
  text("Dans le catalogue Samsung natif sous l’horloge, photographier les variantes A à I proposées. Le 2×1 d’origine et les variantes 0.3.0 sont conservés. Comparer un widget à la fois avec le titre long à 14 sp ; essayer le redimensionnement horizontal pour F, H et I. Le fond applicatif reste transparent. Aucun changement du fond d’écran ou du calendrier.",15);
  sample=choice("Texte de référence",ProbeModel.SAMPLES,ProbeModel.bounded(p.getInt("sample",0),ProbeModel.SAMPLES.length,0));
  String[] sizes=new String[ProbeModel.SIZES.length];for(int i=0;i<sizes.length;i++)sizes[i]=ProbeModel.SIZES[i]+" sp";
  size=choice("Taille",sizes,ProbeModel.bounded(p.getInt("size",3),sizes.length,3));
  font=choice("Graisse",ProbeModel.FONTS,ProbeModel.bounded(p.getInt("font",1),3,1));
  black=new CheckBox(this);black.setText("Texte noir (sinon blanc)");black.setChecked(p.getBoolean("black",false));content.addView(black);
  button("Appliquer au widget",v->apply(0));
  button("Test en veille — changement après 1 min",v->apply(ProbeModel.DELAY_MS));
  button("Test en veille prolongée — changement après 30 min",v->apply(ProbeModel.LONG_DELAY_MS));
  text("Verrouiller immédiatement. Pour le test court, observer après 2 puis 5 minutes ; pour le test long, laisser l’écran éteint 35 minutes. Réveiller sans déverrouiller, observer le texte, puis consulter le diagnostic. Android peut reporter le travail. Ne pas modifier l’optimisation de batterie. Après ces tests, redémarrer et vérifier que le widget et le dernier texte sont toujours présents (le travail en attente n’est pas persistant).",14);
  button("Annuler le test",v->{getSystemService(JobScheduler.class).cancel(ProbeModel.JOB_ID);p.edit().putBoolean("pending",false).putString("result","Test annulé.").commit();showStatus();});
  button("Copier le diagnostic",v->{showStatus();getSystemService(android.content.ClipboardManager.class).setPrimaryClip(android.content.ClipData.newPlainText("Test LockStar",status.getText()));});
  status=text("",13);
 }
 private void apply(long delay){
  boolean schedule=delay>0;
  int count=ProbeWidget.ids(this).length;
  if(schedule&&count==0){Toast.makeText(this,"Ajouter d’abord un des widgets de test.",Toast.LENGTH_LONG).show();showStatus();return;}
  JobScheduler js=getSystemService(JobScheduler.class);js.cancel(ProbeModel.JOB_ID);
  int selected=sample.getSelectedItemPosition();
  long token=System.currentTimeMillis();
  boolean ok=p.edit().putInt("sample",selected).putInt("size",size.getSelectedItemPosition()).putInt("font",font.getSelectedItemPosition()).putBoolean("black",black.isChecked()).putBoolean("pending",schedule).putLong("token",token).putInt("next",ProbeModel.nextSample(selected)).putLong("ran",0).putLong("requested",schedule?token:0).putString("result",schedule?"Planification demandée.":"Texte appliqué.").commit();
  if(!ok){Toast.makeText(this,"Sauvegarde impossible.",Toast.LENGTH_LONG).show();return;}
  ProbeWidget.updateAll(this);
  if(schedule){
   PersistableBundle extras=new PersistableBundle();extras.putLong("token",token);
   try{
    JobInfo job=new JobInfo.Builder(ProbeModel.JOB_ID,new ComponentName(this,ProbeJob.class)).setMinimumLatency(delay).setOverrideDeadline(ProbeModel.deadline(delay)).setExtras(extras).build();
    if(js.schedule(job)!=JobScheduler.RESULT_SUCCESS)throw new IllegalStateException("Planification refusée");
   }catch(RuntimeException e){p.edit().putBoolean("pending",false).putString("result","Planification impossible : "+e.getClass().getSimpleName()).commit();}
  }
  showStatus();
 }
 @Override protected void onResume(){
  super.onResume();if(status!=null){sample.setSelection(ProbeModel.bounded(p.getInt("sample",0),ProbeModel.SAMPLES.length,0));showStatus();}
 }
 private String time(long millis){return millis==0?"—":DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.MEDIUM).format(new Date(millis));}
 private void showStatus(){
  AppWidgetManager m=AppWidgetManager.getInstance(this);
  int[] ids=ProbeWidget.ids(this);
  StringBuilder s=new StringBuilder("Diagnostic\nWidgets actifs : "+ids.length);
  for(int id:ids){
   Bundle o=m.getAppWidgetOptions(id);
   android.appwidget.AppWidgetProviderInfo info=m.getAppWidgetInfo(id);
   s.append("\nType : ").append(info!=null?ProbeWidget.type(this,info.provider):"inconnu");
   if(android.os.Build.VERSION.SDK_INT>=31)s.append(" ; tailles : ").append(o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES));
   if(info!=null)s.append(" ; catégorie 0x").append(Integer.toHexString(info.widgetCategory)).append(" ; cellules ").append(android.os.Build.VERSION.SDK_INT>=31?info.targetCellWidth:0).append("×").append(android.os.Build.VERSION.SDK_INT>=31?info.targetCellHeight:0).append(" ; resize ").append(info.resizeMode);
   s.append("\n#").append(id).append(" : ").append(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)).append("–").append(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH)).append(" × ").append(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)).append("–").append(o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)).append(" dp ; hôte ").append(o.getInt(AppWidgetManager.OPTION_APPWIDGET_HOST_CATEGORY,0));
  }
  s.append("\n").append(p.getString("result","Pas encore de test.")).append("\nLancé : ").append(time(p.getLong("requested",0))).append("\nExécution : ").append(time(p.getLong("ran",0)));
  if(p.getLong("ran",0)>0)s.append("\nVerrouillé lors de l’exécution : ").append(p.getBoolean("locked",false)?"oui":"non").append(" ; écran interactif : ").append(p.getBoolean("interactive",false)?"oui":"non");
  if(p.getBoolean("pending",false))s.append("\nTest en attente ; job présent : ").append(getSystemService(JobScheduler.class).getPendingJob(ProbeModel.JOB_ID)!=null?"oui":"non");
  status.setText(s);
 }
}
