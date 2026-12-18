package fr.selrak.liturgicalwallpaper;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** Home and lock widgets showing the same effective celebration as the notification and the wallpapers. */
public abstract class LiturgicalWidget extends AppWidgetProvider {
    private static final Class<?>[] ALL={Home.class,Band.class,LockA.class,LockB.class};
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("widget",Context.MODE_PRIVATE);}

    /** Stores the presentation computed by the app or the background job, then redraws every placed widget. */
    static void update(Context c,String raw){
        try{
            JSONObject d=new JSONObject(raw);
            if(d.getString("title").isEmpty()||!d.getString("bg").matches("#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?")||!d.getString("fg").matches("#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?"))return;
            if(raw.equals(prefs(c).getString("payload",null)))return;
            prefs(c).edit().putString("payload",raw).apply();
        }catch(Exception e){return;}
        refresh(c);
    }
    static void refresh(Context c){
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        for(Class<?> type:ALL){
            for(int id:m.getAppWidgetIds(new ComponentName(c,type))){
                try{m.updateAppWidget(id,views(c,type,id));}catch(Exception ignored){}
            }
        }
    }
    private static int color(String value){
        if(value.length()==4)value="#"+value.charAt(1)+value.charAt(1)+value.charAt(2)+value.charAt(2)+value.charAt(3)+value.charAt(3);
        return Color.parseColor(value);
    }
    /** Per-widget look: disc, background opacity (0, 50, 100 %) and tint (liturgical or neutral). */
    static final class Style {
        final boolean disc;final int alpha;final boolean liturgical;
        Style(boolean disc,int alpha,boolean liturgical){this.disc=disc;this.alpha=Math.max(0,Math.min(100,alpha));this.liturgical=liturgical;}
        static Style defaults(Class<?> type){return type==Band.class?new Style(false,100,true):new Style(true,0,false);}
        static Style load(Context c,Class<?> type,int id){
            String raw=prefs(c).getString("style:"+id,null);Style d=defaults(type);
            if(raw==null)return d;
            try{JSONObject o=new JSONObject(raw);return new Style(o.optBoolean("disc",d.disc),o.optInt("alpha",d.alpha),o.optBoolean("liturgical",d.liturgical));}catch(Exception e){return d;}
        }
        void save(Context c,int id){try{prefs(c).edit().putString("style:"+id,new JSONObject().put("disc",disc).put("alpha",alpha).put("liturgical",liturgical).toString()).apply();}catch(Exception ignored){}}
    }
    static RemoteViews views(Context c,Class<?> type,int id){
        boolean lock=type==LockA.class||type==LockB.class;
        Style style=lock?null:Style.load(c,type,id);
        // A transparent background keeps the shadowed white text; any background drops the shadow.
        int layout=lock?R.layout.widget_lock:style.alpha==0?R.layout.widget_home:R.layout.widget_band;
        RemoteViews v=new RemoteViews(c.getPackageName(),layout);
        PendingIntent open=PendingIntent.getActivity(c,920,new Intent(c,AppActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        v.setOnClickPendingIntent(lock?R.id.widget_title:R.id.widget_root,open);
        if(!lock)v.setViewVisibility(R.id.widget_disc,style.disc?android.view.View.VISIBLE:android.view.View.GONE);
        String raw=prefs(c).getString("payload",null);
        if(raw==null)return v;
        try{
            JSONObject d=new JSONObject(raw);
            String title=d.getString("title"),rank=d.optString("rank",""),letter=d.optString("letter","");
            int bg=color(d.getString("bg")),fg=color(d.getString("fg"));
            v.setTextViewText(R.id.widget_title,LiturgicalText.styled(title));
            if(lock)return v;
            v.setTextViewText(R.id.widget_rank,rank);
            if(style.disc){
                boolean cross=c.getSharedPreferences("liturgical_notification",Context.MODE_PRIVATE).getBoolean("emptyCross",false);
                v.setImageViewBitmap(R.id.widget_disc,LiturgicalNotification.disc(letter,bg,fg,cross));
            }
            if(style.alpha>0){
                int a=Math.round(style.alpha*255/100f);
                int base=style.liturgical?bg:0xFF161616;
                v.setImageViewBitmap(R.id.widget_bg,band(c,id,(a<<24)|(base&0xFFFFFF)));
                int ink=style.liturgical?fg:Color.WHITE;
                v.setTextColor(R.id.widget_title,ink);v.setTextColor(R.id.widget_rank,ink);
            }
        }catch(Exception ignored){}
        return v;
    }
    /** Rounded band at the size granted by the launcher (portrait: min width, max height), drawn once per update. */
    static android.graphics.Bitmap band(Context c,int id,int argb){
        Bundle o=AppWidgetManager.getInstance(c).getAppWidgetOptions(id);
        float d=c.getResources().getDisplayMetrics().density;
        int w=o==null?0:o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH),h=o==null?0:o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        if(w<=0)w=380;if(h<=0)h=87;
        int pw=Math.min(2000,Math.round(w*d)),ph=Math.min(1000,Math.round(h*d));
        android.graphics.Bitmap b=android.graphics.Bitmap.createBitmap(pw,ph,android.graphics.Bitmap.Config.ARGB_8888);
        android.graphics.Paint p=new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);p.setColor(argb);
        float r=Math.min(24*d,ph/2f);
        new android.graphics.Canvas(b).drawRoundRect(0,0,pw,ph,r,r,p);
        return b;
    }
    @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){for(int id:ids)m.updateAppWidget(id,views(c,getClass(),id));}
    @Override public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,Bundle options){
        m.updateAppWidget(id,views(c,getClass(),id));
        // Test diagnostic: the size actually granted by the host (Samsung lock screen or launcher).
        prefs(c).edit().putString("options:"+getClass().getSimpleName()+":"+id,String.valueOf(options)).apply();
    }
    @Override public void onDeleted(Context c,int[] ids){SharedPreferences.Editor e=prefs(c).edit();for(int id:ids)e.remove("style:"+id);e.apply();}
    static Class<?> typeOf(Context c,int id){
        android.appwidget.AppWidgetProviderInfo info=AppWidgetManager.getInstance(c).getAppWidgetInfo(id);
        if(info!=null)for(Class<?> type:ALL)if(new ComponentName(c,type).equals(info.provider))return type;
        return null;
    }
    public static final class Home extends LiturgicalWidget {}
    public static final class Band extends LiturgicalWidget {}
    public static final class LockA extends LiturgicalWidget {}
    public static final class LockB extends LiturgicalWidget {}
}
