package fr.selrak.lockstarprobe;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
public final class NativeConfig extends Activity {
 @Override public void onCreate(Bundle b){
  super.onCreate(b);setResult(RESULT_CANCELED);
  int id=getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,AppWidgetManager.INVALID_APPWIDGET_ID);
  AppWidgetManager m=AppWidgetManager.getInstance(this);
  AppWidgetProviderInfo info=m.getAppWidgetInfo(id);
  if(info==null||!ProbeWidget.isNative(this,info.provider)){finish();return;}
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(24,48,24,24);
  TextView t=new TextView(this);t.setText("Ajouter le widget expérimental : "+ProbeWidget.type(this,info.provider)+". Aucun accès aux notifications.");root.addView(t);
  Button ok=new Button(this);ok.setText("Ajouter");root.addView(ok);setContentView(root);
  ok.setOnClickListener(v->{m.updateAppWidget(id,ProbeWidget.views(this));setResult(RESULT_OK,new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));finish();});
 }
}
