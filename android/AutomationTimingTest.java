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
        long end=1000+AutomationTiming.TRIAL_MS;
        check(AutomationTiming.trialRemaining(0,7,7,1000)==0,"no trial");
        check(AutomationTiming.trialRemaining(end,7,7,1000)==60000,"one minute");
        check(AutomationTiming.trialRemaining(end,7,7,60999)==1,"last millisecond");
        check(AutomationTiming.trialRemaining(end,7,7,61000)==-1,"restore now");
        check(AutomationTiming.trialRemaining(end,7,7,92000)==-1,"wake after expiry");
        check(AutomationTiming.trialRemaining(end,7,8,2000)==-1,"reboot ends trial");
        System.out.println("Automation timing: 13 checks passed.");
    }
    private static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);}
}
