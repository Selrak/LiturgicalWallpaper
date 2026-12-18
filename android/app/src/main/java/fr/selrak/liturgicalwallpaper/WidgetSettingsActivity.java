package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.TextView;

/** Native settings of one home widget (launcher: long press, then Settings). */
public final class WidgetSettingsActivity extends Activity {
    private int id;
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        id=getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,AppWidgetManager.INVALID_APPWIDGET_ID);
        setResult(RESULT_CANCELED,new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));
        Class<?> type=LiturgicalWidget.typeOf(this,id);
        if(type==null||type==LiturgicalWidget.LockA.class||type==LiturgicalWidget.LockB.class){finish();return;}
        LiturgicalWidget.Style s=LiturgicalWidget.Style.load(this,type,id);
        int pad=dp(20);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(pad,pad,pad,pad);
        TextView title=new TextView(this);title.setText("Widget Fond liturgique");title.setTextSize(TypedValue.COMPLEX_UNIT_SP,22);root.addView(title);
        CheckBox disc=new CheckBox(this);disc.setText("Disque de rang");disc.setChecked(s.disc);disc.setPadding(0,dp(16),0,dp(8));root.addView(disc);
        TextView alphaLabel=label("");root.addView(alphaLabel);
        android.widget.SeekBar alpha=new android.widget.SeekBar(this);alpha.setMax(100);alpha.setProgress(s.alpha);root.addView(alpha);
        root.addView(label("Couleur du fond"));
        RadioGroup tint=new RadioGroup(this);
        RadioButton lit=new RadioButton(this);lit.setId(android.view.View.generateViewId());lit.setText("Couleur liturgique");tint.addView(lit);
        RadioButton neutral=new RadioButton(this);neutral.setId(android.view.View.generateViewId());neutral.setText("Neutre (voile sombre)");tint.addView(neutral);
        tint.check(s.liturgical?lit.getId():neutral.getId());root.addView(tint);
        Runnable sync=()->{int v=alpha.getProgress();alphaLabel.setText("Opacité du fond : "+v+" %"+(v==0?" (transparent)":v==100?" (opaque)":""));lit.setEnabled(v>0);neutral.setEnabled(v>0);};
        alpha.setOnSeekBarChangeListener(new android.widget.SeekBar.OnSeekBarChangeListener(){
            @Override public void onProgressChanged(android.widget.SeekBar b,int v,boolean user){sync.run();}
            @Override public void onStartTrackingTouch(android.widget.SeekBar b){}
            @Override public void onStopTrackingTouch(android.widget.SeekBar b){}
        });sync.run();
        Button save=new Button(this);save.setText("Enregistrer");
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(24);root.addView(save,lp);
        save.setOnClickListener(v->{
            new LiturgicalWidget.Style(disc.isChecked(),alpha.getProgress(),lit.isChecked()).save(this,id);
            AppWidgetManager.getInstance(this).updateAppWidget(id,LiturgicalWidget.views(this,type,id));
            setResult(RESULT_OK,new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));finish();
        });
        ScrollView scroll=new ScrollView(this);scroll.addView(root);
        // Edge-to-edge (target 36): keep the content clear of the system bars.
        if(android.os.Build.VERSION.SDK_INT>=30)scroll.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets b=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(b.left,b.top,b.right,b.bottom);return insets;});
        else scroll.setFitsSystemWindows(true);
        setContentView(scroll);
    }
    private TextView label(String text){TextView t=new TextView(this);t.setText(text);t.setTextSize(TypedValue.COMPLEX_UNIT_SP,16);t.setPadding(0,dp(16),0,dp(4));return t;}
    private int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
}
