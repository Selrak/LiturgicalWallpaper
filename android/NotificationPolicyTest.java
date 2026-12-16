package fr.selrak.liturgicalwallpaper;
public final class NotificationPolicyTest {
    private static void check(boolean value){if(!value)throw new AssertionError("Notification policy");}
    public static void main(String[] args){
        check(NotificationPolicy.shouldPost("real",false,false));
        check(NotificationPolicy.shouldPost("real",true,false));
        check(!NotificationPolicy.shouldPost("real",true,true));
        check(!NotificationPolicy.shouldPost("real",false,true));
        check(NotificationPolicy.shouldPost("reminder",false,true));
        check(!NotificationPolicy.shouldPost("reminder",true,false));
        check(NotificationPolicy.shouldPost("manual",false,true));
        System.out.println("Notification policy tests OK");
    }
}
