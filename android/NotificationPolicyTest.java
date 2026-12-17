package fr.selrak.liturgicalwallpaper;
public final class NotificationPolicyTest {
    private static void check(boolean value){if(!value)throw new AssertionError("Notification policy");}
    public static void main(String[] args){
        for(boolean appearance:new boolean[]{false,true}){
            check(NotificationPolicy.shouldPost("real",false,false,appearance));
            check(NotificationPolicy.shouldPost("real",true,false,appearance));
            check(!NotificationPolicy.shouldPost("real",false,true,appearance));
            check(NotificationPolicy.shouldPost("reminder",false,true,appearance));
            check(!NotificationPolicy.shouldPost("reminder",true,false,appearance));
            check(NotificationPolicy.shouldPost("manual",false,true,appearance));
        }
        check(NotificationPolicy.shouldPost("real",true,true,false));
        check(!NotificationPolicy.shouldPost("real",true,true,true));
        check(NotificationPolicy.useSamsungHint("samsung"));
        check(NotificationPolicy.useSamsungHint("Samsung"));
        check(!NotificationPolicy.useSamsungHint("Google"));
        check(!NotificationPolicy.useSamsungHint(null));
        check(NotificationPolicy.PREFER_SMALL_ICON.equals("android.app.preferSmallIcon"));
        check(NotificationPolicy.SAMSUNG_SMALL_ICON.equals("android.showSmallIcon"));
        System.out.println("Notification policy tests OK");
    }
}
