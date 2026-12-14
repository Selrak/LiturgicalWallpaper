package fr.selrak.liturgicalwallpaper;
public final class AutomationTimingTest {
    public static void main(String[] args){
        check(AutomationTiming.margin(true)==5000,"test margin");
        check(AutomationTiming.margin(false)==900000,"normal margin");
        check(AutomationTiming.latency(61000,1000)==60000,"future");
        check(AutomationTiming.latency(1000,2000)==0,"overdue");
        check(AutomationTiming.deadline(60000,true)==65000,"test deadline");
        check(AutomationTiming.deadline(60000,false)==960000,"normal deadline");
        check(AutomationTiming.deadline(0,true)==5000,"overdue test");
        System.out.println("Automation timing: 7 checks passed.");
    }
    private static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);}
}
