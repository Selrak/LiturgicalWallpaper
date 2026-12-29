package fr.selrak.liturgicalwallpaper;
final class AutomationTiming {
    static final long TRIAL_MS=60_000L;
    // 0 = idle, positive = trial in progress, -1 = the real wallpaper is due.
    static long trialRemaining(long until,int boot,int currentBoot,long elapsed){
        if(until==0)return 0;
        long left=until-elapsed;
        return boot==currentBoot&&left>0&&left<=TRIAL_MS?left:-1;
    }
    static long margin(boolean test){return test?5000L:900000L;}
    static long latency(long due,long now){return Math.max(0L,due-now);}
    static long deadline(long latency,boolean test){return latency+margin(test);}
}
