package fr.selrak.liturgicalwallpaper;
final class AutomationTiming {
    static long margin(boolean test){return test?5000L:900000L;}
    static long latency(long due,long now){return Math.max(0L,due-now);}
    static long deadline(long latency,boolean test){return latency+margin(test);}
}
