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
        // Two exclusive renderings; every older value (native, adaptive, opaque, band) becomes the disc.
        check(NotificationPolicy.validIconMode("disc")&&NotificationPolicy.validIconMode("dynamic"));
        for(String old:new String[]{null,"","native","adaptive","opaque","band","pure","bitmap"}){
            check(!NotificationPolicy.validIconMode(old));
            check(NotificationPolicy.iconMode(old).equals("disc"));
        }
        check(NotificationPolicy.iconMode("dynamic").equals("dynamic"));
        // Launcher aliases match the generated manifest entries.
        check(NotificationPolicy.launcherAlias("dynamic",true,"#724095","f",false).equals("Icon_purple_feria"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#F5F5F5","S",false).equals("Icon_white_solemnity"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#171717","",true).equals("Icon_black_cross"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#171717","",false).equals("Icon_black_empty"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#e4be60","S",true).equals("Icon_gold_solemnity"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#df9aae","D",false).equals("Icon_rose_sunday"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#287543","M",false).equals("Icon_green_memorial"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#a82b32","m",false).equals("Icon_red_optional"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#59616d","F",false).equals("Icon_neutral_feast"));
        check(NotificationPolicy.launcherAlias("dynamic",true,"#123456","S",false).equals("Icon_neutral_solemnity"));
        // The fixed icon whenever the changing icon is not active.
        check(NotificationPolicy.launcherAlias("disc",true,"#724095","f",false).equals("MainActivity"));
        check(NotificationPolicy.launcherAlias("dynamic",false,"#724095","f",false).equals("MainActivity"));
        check(NotificationPolicy.launcherAlias("dynamic",true,null,"",false).equals("MainActivity"));
        // Appearance changes when the rendering or the mark of a letterless day changes.
        check(NotificationPolicy.appearanceKey("disc","S",false).equals("7:disc:letter"));
        check(NotificationPolicy.appearanceKey("dynamic","S",true).equals("7:dynamic:letter"));
        check(NotificationPolicy.appearanceKey("native","",true).equals("7:disc:cross"));
        check(!NotificationPolicy.appearanceKey("disc","",true).equals(NotificationPolicy.appearanceKey("disc","",false)));
        check(!NotificationPolicy.appearanceKey("disc","S",false).equals(NotificationPolicy.appearanceKey("dynamic","S",false)));
        System.out.println("Notification policy tests OK");
    }
}
