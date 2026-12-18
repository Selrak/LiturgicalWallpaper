package fr.selrak.liturgicalwallpaper;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;

/** Enables exactly one launcher alias (fixed icon or one of the generated liturgical icons). */
final class LauncherIcon {
    private static final Object LOCK=new Object();
    /** Visible activity: disabling the alias it was launched from makes Android finish it. */
    static volatile boolean uiVisible=false;
    /** Set by the visible activity: asked to restart itself so the icon can change at once. */
    static volatile Runnable onDeferred;
    /** True when Samsung's One UI launcher is the default home app: the only host where the changing icon was validated. */
    static boolean supported(Context c){
        try{
            android.content.pm.ResolveInfo r=c.getPackageManager().resolveActivity(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME),android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
            return r!=null&&r.activityInfo!=null&&"com.sec.android.app.launcher".equals(r.activityInfo.packageName);
        }catch(Exception e){return false;}
    }
    private static android.content.SharedPreferences prefs(Context c){return c.getSharedPreferences("launcher_icon",Context.MODE_PRIVATE);}
    /** @return true if the launcher icon changed now (not deferred, not already active). */
    static boolean apply(Context c,String alias){synchronized(LOCK){
        if(uiVisible){
            boolean fresh=!alias.equals(prefs(c).getString("pending",null))&&!active(c,alias);
            prefs(c).edit().putString("pending",alias).commit();
            Runnable restart=onDeferred;if(fresh&&restart!=null)restart.run();
            return false;
        }
        prefs(c).edit().remove("pending").commit();
        return switchTo(c,alias);
    }}
    /** Called once the activity is no longer visible. */
    static boolean applyPending(Context c){synchronized(LOCK){
        String alias=prefs(c).getString("pending",null);
        if(alias==null||uiVisible)return false;
        prefs(c).edit().remove("pending").commit();
        return switchTo(c,alias);
    }}
    static boolean hasPending(Context c){return prefs(c).getString("pending",null)!=null;}
    /** Applies the pending icon even while visible: the caller restarts its screen. */
    static boolean applyPendingNow(Context c){synchronized(LOCK){
        String alias=prefs(c).getString("pending",null);
        if(alias==null)return false;
        prefs(c).edit().remove("pending").commit();
        return switchTo(c,alias);
    }}
    private static boolean active(Context c,String alias){
        int state=c.getPackageManager().getComponentEnabledSetting(new ComponentName(c,c.getPackageName()+"."+alias));
        if(state==PackageManager.COMPONENT_ENABLED_STATE_ENABLED)return true;
        return state==PackageManager.COMPONENT_ENABLED_STATE_DEFAULT&&NotificationPolicy.FIXED_ALIAS.equals(alias);
    }
    private static boolean switchTo(Context c,String alias){try{
        PackageManager pm=c.getPackageManager();String pkg=c.getPackageName();
        PackageInfo info=pm.getPackageInfo(pkg,PackageManager.GET_ACTIVITIES|PackageManager.MATCH_DISABLED_COMPONENTS);
        String wanted=pkg+"."+alias;boolean known=false;
        List<ComponentName> enable=new ArrayList<>(),disable=new ArrayList<>();
        for(ActivityInfo a:info.activities){
            boolean launcher=a.name.equals(pkg+"."+NotificationPolicy.FIXED_ALIAS)||a.name.startsWith(pkg+".Icon_");
            if(!launcher)continue;
            ComponentName cn=new ComponentName(pkg,a.name);
            int state=pm.getComponentEnabledSetting(cn);
            boolean on=state==PackageManager.COMPONENT_ENABLED_STATE_ENABLED||(state==PackageManager.COMPONENT_ENABLED_STATE_DEFAULT&&a.enabled);
            if(a.name.equals(wanted)){known=true;if(!on)enable.add(cn);}
            else if(on)disable.add(cn);
        }
        if(!known){AutomationSchedule.log(c,System.currentTimeMillis(),"icône","Alias inconnu : "+alias);return false;}
        if(enable.isEmpty()&&disable.isEmpty())return false;
        int flags=PackageManager.DONT_KILL_APP;
        if(Build.VERSION.SDK_INT>=33){
            // One atomic change, so the launcher never shows two icons or none.
            List<PackageManager.ComponentEnabledSetting> all=new ArrayList<>();
            for(ComponentName cn:enable)all.add(new PackageManager.ComponentEnabledSetting(cn,PackageManager.COMPONENT_ENABLED_STATE_ENABLED,flags));
            for(ComponentName cn:disable)all.add(new PackageManager.ComponentEnabledSetting(cn,PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags));
            pm.setComponentEnabledSettings(all);
        }else{
            for(ComponentName cn:enable)pm.setComponentEnabledSetting(cn,PackageManager.COMPONENT_ENABLED_STATE_ENABLED,flags);
            for(ComponentName cn:disable)pm.setComponentEnabledSetting(cn,PackageManager.COMPONENT_ENABLED_STATE_DISABLED,flags);
        }
        AutomationSchedule.log(c,System.currentTimeMillis(),"icône","Icône du lanceur : "+alias);
        return true;
    }catch(Exception e){AutomationSchedule.log(c,System.currentTimeMillis(),"icône","Changement d’icône : "+e);return false;}}
}
