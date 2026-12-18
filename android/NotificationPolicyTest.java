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
        check(NotificationPolicy.defaultNeutralMode("Samsung").equals("native"));
        for(String old:new String[]{null,"native","adaptive","opaque","pure","bitmap","band"})
            for(String maker:new String[]{"samsung","Google"})check(NotificationPolicy.storedNeutralMode(old,false,maker).equals("native"));
        for(String mode:new String[]{"native","adaptive","opaque"})check(NotificationPolicy.storedNeutralMode(mode,true,"samsung").equals(mode));
        check(NotificationPolicy.storedNeutralMode("band",true,"samsung").equals("native"));
        check(!NotificationPolicy.validNeutralMode("band"));
        for(int color:new int[]{0xff724095,0xfff5f5f5,0xff171717}){
            for(String letter:new String[]{"S","f",""}){
                String plain=NotificationPolicy.appearanceKey(color,"native",letter,false);
                check(NotificationPolicy.appearanceKey(color,"native",letter,false,false).equals(plain));
                check(NotificationPolicy.appearanceKey(color,"native",letter,false,true).startsWith("6:disc:"+plain));
            }
            check(!NotificationPolicy.appearanceKey(color,"native","S",false,true).equals(NotificationPolicy.appearanceKey(color,"native","f",false,true)));
            check(!NotificationPolicy.appearanceKey(color,"native","",true,true).equals(NotificationPolicy.appearanceKey(color,"native","",false,true)));
        }
        check(NotificationPolicy.defaultNeutralMode("Google").equals("native"));
        for(String mode:new String[]{"native","adaptive","opaque"}){
            check(NotificationPolicy.validNeutralMode(mode));
            check(NotificationPolicy.migrateNeutralMode(mode,"Samsung").equals(mode));
        }
        for(String mode:new String[]{"pure","shade","bitmap","invalid"}){
            check(!NotificationPolicy.validNeutralMode(mode));
        }
        check(NotificationPolicy.migrateNeutralMode("pure","Samsung").equals("native"));
        check(NotificationPolicy.migrateNeutralMode("bitmap","Samsung").equals("adaptive"));
        check(NotificationPolicy.migrateNeutralMode("shade","Samsung").equals("adaptive"));
        check(NotificationPolicy.migrateNeutralMode(null,"Google").equals("native"));
        check(NotificationPolicy.migrateNeutralMode("invalid","Samsung").equals("native"));
        check(NotificationPolicy.bitmapFill(0xfff5f5f5)==0xffffffff);
        check(NotificationPolicy.bitmapFill(0xff171717)==0xff000000);
        for(int color:new int[]{0xff724095,0xff287543,0xffa82b32,0xffdf9aae,0xffe4be60,0xff59616d}){
            check(NotificationPolicy.neutralKind(color)==0);
            for(String mode:new String[]{"adaptive","opaque","native"}){
                check(NotificationPolicy.effectiveMode(color,mode).equals("native"));
                check(!NotificationPolicy.coloredBitmap(color,mode));
                check(!NotificationPolicy.adaptiveBitmap(color,mode));
                check(NotificationPolicy.accent(color,mode)==color);
                check(NotificationPolicy.appearanceKey(color,mode,"f",true).equals("3:native:letter"));
                check(NotificationPolicy.appearanceKey(color,mode,"",false).equals("3:native:empty"));
            }
        }
        for(int color:new int[]{0xfff5f5f5,0xffffffff,0xff171717,0xff000000}){
            check(NotificationPolicy.neutralKind(color)!=0);
            int pure=NotificationPolicy.neutralKind(color)>0?0xffffffff:0xff000000;
            check(NotificationPolicy.bitmapFill(color)==pure);
            check(NotificationPolicy.accent(color,"native")==color);
            for(String mode:new String[]{"adaptive","opaque"}){
                check(NotificationPolicy.effectiveMode(color,mode).equals(mode));
                check(NotificationPolicy.coloredBitmap(color,mode));
                check(NotificationPolicy.adaptiveBitmap(color,mode)==mode.equals("adaptive"));
                check(NotificationPolicy.accent(color,mode)==pure);
                check(NotificationPolicy.appearanceKey(color,mode,"S",false).equals("4:"+mode+":letter"));
                check(!NotificationPolicy.appearanceKey(color,mode,"",true).equals(NotificationPolicy.appearanceKey(color,mode,"",false)));
                check(NotificationPolicy.appearanceKey(color,mode,"",false).equals("4:"+mode+":empty"));
            }
            check(!NotificationPolicy.appearanceKey(color,"adaptive","S",false).equals(NotificationPolicy.appearanceKey(color,"opaque","S",false)));
            check(NotificationPolicy.appearanceKey(color,"native","S",false).equals("3:native:letter"));
            check(!NotificationPolicy.appearanceKey(color,"native","",true).equals(NotificationPolicy.appearanceKey(color,"native","",false)));
        }
        check(NotificationPolicy.appearanceKey(0xff724095,"native","f",true).equals(NotificationPolicy.appearanceKey(0xff724095,"native","f",false)));
        System.out.println("Notification policy tests OK");
    }
}
