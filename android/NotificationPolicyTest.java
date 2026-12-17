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
        check(NotificationPolicy.defaultNeutralMode("Samsung").equals("bitmap"));
        check(NotificationPolicy.defaultNeutralMode("Google").equals("native"));
        check(NotificationPolicy.validNeutralMode("native"));
        check(NotificationPolicy.validNeutralMode("shade"));
        check(NotificationPolicy.validNeutralMode("bitmap"));
        check(!NotificationPolicy.validNeutralMode("invalid"));
        check(!NotificationPolicy.validNeutralMode("pure"));
        check(NotificationPolicy.bitmapFill(0xfff5f5f5,"shade")==0xfffff8cc);
        check(NotificationPolicy.bitmapFill(0xff171717,"shade")==0xff09002e);
        check(NotificationPolicy.bitmapFill(0xfff5f5f5,"bitmap")==0xffffffff);
        check(NotificationPolicy.bitmapFill(0xff171717,"bitmap")==0xff000000);
        for(int color:new int[]{0xff724095,0xff287543,0xffa82b32,0xffdf9aae,0xffe4be60,0xff59616d}){
            check(NotificationPolicy.neutralKind(color)==0);
            check(NotificationPolicy.effectiveMode(color,"bitmap").equals("native"));
            check(!NotificationPolicy.coloredBitmap(color,"shade"));
            check(NotificationPolicy.accent(color,"shade")==color);
            check(NotificationPolicy.appearanceKey(color,"bitmap","f",true).equals(NotificationPolicy.appearanceKey(color,"native","f",false)));
        }
        for(int color:new int[]{0xfff5f5f5,0xffffffff,0xff171717,0xff000000}){
            check(NotificationPolicy.neutralKind(color)!=0);
            check(NotificationPolicy.accent(color,"native")==color);
            check(NotificationPolicy.effectiveMode(color,"bitmap").equals("bitmap"));
            check(NotificationPolicy.coloredBitmap(color,"shade"));
            check(NotificationPolicy.coloredBitmap(color,"bitmap"));
            check(NotificationPolicy.accent(color,"shade")== (NotificationPolicy.neutralKind(color)>0?0xffffffff:0xff000000));
            check(NotificationPolicy.accent(color,"bitmap")==NotificationPolicy.accent(color,"shade"));
            check(!NotificationPolicy.appearanceKey(color,"bitmap","S",false).equals(NotificationPolicy.appearanceKey(color,"native","S",false)));
            check(!NotificationPolicy.appearanceKey(color,"native","",true).equals(NotificationPolicy.appearanceKey(color,"native","",false)));
        }
        check(NotificationPolicy.appearanceKey(0xff724095,"native","f",true).equals(NotificationPolicy.appearanceKey(0xff724095,"native","f",false)));
        System.out.println("Notification policy tests OK");
    }
}
