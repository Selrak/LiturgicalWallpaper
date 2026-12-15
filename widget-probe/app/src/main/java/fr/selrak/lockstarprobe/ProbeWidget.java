package fr.selrak.lockstarprobe;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import android.util.TypedValue;
import android.widget.RemoteViews;

public class ProbeWidget extends AppWidgetProvider {
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("probe",Context.MODE_PRIVATE);}
 static ComponentName component(Context c){return new ComponentName(c,ProbeWidget.class);}
 private static final Class<?>[] NATIVE={NativeProbeWidget.class,NativeWideProbeWidget.class,NativeMediumProbeWidget.class,NativeColorProbeWidget.class,NativeProbeA.class,NativeProbeB.class,NativeProbeC.class,NativeProbeD.class,NativeProbeE.class,NativeProbeF.class,NativeProbeG.class,NativeProbeH.class,NativeProbeI.class};
 static boolean isNative(Context c,ComponentName name){
  for(Class<?> type:NATIVE)if(new ComponentName(c,type).equals(name))return true;
  return false;
 }
 static String type(Context c,ComponentName name){
  String[] labels={"natif 2×1 monotone","natif 3×1 monotone","natif 4×1 monotone","natif 2×1 Colorful","A — Catégorie 0x2000 · 2×1","B — Monotone info · 2×1","C — Blur demo · small|medium","D — Monotone info · 4×1","E — Monotone info · 3×1","F — 2×1 redimensionnable","G — Keyguard · small","H — Keyguard · small|medium","I — Monotone multi · 2/3/4"};
  for(int i=0;i<NATIVE.length;i++)if(new ComponentName(c,NATIVE[i]).equals(name))return labels[i];
  return component(c).equals(name)?"flottant":"inconnu";
 }
 static int[] ids(Context c){
  AppWidgetManager m=AppWidgetManager.getInstance(c);
  java.util.LinkedHashSet<Integer> all=new java.util.LinkedHashSet<>();
  for(int id:m.getAppWidgetIds(component(c)))all.add(id);
  for(Class<?> type:NATIVE)for(int id:m.getAppWidgetIds(new ComponentName(c,type)))all.add(id);
  int[] result=new int[all.size()];int i=0;for(int id:all)result[i++]=id;return result;
 }
 static CharSequence styled(String s){
  int i=s.indexOf(" - O ");int start=i>=0?i+3:s.startsWith("O ")?0:-1;
  if(start<0)return s;
  SpannableString span=new SpannableString(s);span.setSpan(new StyleSpan(Typeface.ITALIC),start,s.length(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);return span;
 }
 static RemoteViews views(Context c){
  SharedPreferences p=prefs(c);
  int font=ProbeModel.bounded(p.getInt("font",1),3,1);
  int layout=font==0?R.layout.widget_normal:font==2?R.layout.widget_bold:R.layout.widget_medium;
  RemoteViews v=new RemoteViews(c.getPackageName(),layout);
  v.setTextViewText(R.id.title,styled(ProbeModel.sample(p.getInt("sample",0))));
  v.setTextViewTextSize(R.id.title,TypedValue.COMPLEX_UNIT_SP,ProbeModel.size(p.getInt("size",3)));
  v.setTextColor(R.id.title,p.getBoolean("black",false)?Color.BLACK:Color.WHITE);
  return v;
 }
 static void updateAll(Context c){
  AppWidgetManager manager=AppWidgetManager.getInstance(c);
  for(int id:ids(c))manager.updateAppWidget(id,views(c));
 }
 @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){
  for(int id:ids)m.updateAppWidget(id,views(c));
 }
 @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle options){m.updateAppWidget(id,views(c));}
 @Override public void onDisabled(Context c){
  if(ids(c).length>0)return;
  c.getSystemService(JobScheduler.class).cancel(ProbeModel.JOB_ID);
  prefs(c).edit().putBoolean("pending",false).putString("result","Widget retiré ; test annulé.").apply();
 }
}
