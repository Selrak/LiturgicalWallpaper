package fr.selrak.liturgicalwallpaper;

public class WallpaperRulePolicyTest {
    private static int n;
    private static void check(boolean ok){n++;if(!ok)throw new AssertionError("wallpaper rule check "+n);}
    public static void main(String[] args){
        String p="pip:v1", image="[\"day:holy_innocents_martyrs\",\"id\",0,0,1]";
        String suffix="|caption:{\"title\":\"Saints Innocents, martyrs\"}";
        check(WallpaperRulePolicy.valid(p,false,true,false,false));
        check(WallpaperRulePolicy.valid(p,false,true,false,true));
        check(WallpaperRulePolicy.valid(p+suffix,false,true,true,true));
        check(WallpaperRulePolicy.valid(image+suffix,false,false,true,true));
        check(WallpaperRulePolicy.valid(image,false,false,false,true));
        check(WallpaperRulePolicy.valid("personal",true,false,false,true));
        check(!WallpaperRulePolicy.valid(p+suffix,false,true,true,false));
        check(!WallpaperRulePolicy.valid(p+suffix,false,true,false,true));
        check(!WallpaperRulePolicy.valid(p,false,true,true,true));
        check(!WallpaperRulePolicy.valid(image+suffix,false,false,true,false));
        check(!WallpaperRulePolicy.valid("personal"+suffix,true,false,true,true));
        check(!WallpaperRulePolicy.valid("personal",false,true,false,true));
        check(!WallpaperRulePolicy.valid(p,false,false,false,true));
        check(!WallpaperRulePolicy.valid("pip:v2"+suffix,false,true,true,true));
        check(!WallpaperRulePolicy.valid(p+"|caption:",false,true,true,true));
        check(!WallpaperRulePolicy.valid(p+suffix,false,false,true,true));
        check(!WallpaperRulePolicy.valid(p,true,true,false,true));
        check(WallpaperRulePolicy.valid(p+"|caption:"+ "x".repeat(1800),false,true,true,true)); // bounded escaped title; JSON validation is in WallpaperStore
        check(!WallpaperRulePolicy.valid(p+"|caption:"+ "x".repeat(4096),false,true,true,true));
        check(!WallpaperRulePolicy.valid("x".repeat(513)+suffix,false,false,true,true));
        check(!WallpaperRulePolicy.valid("",false,false,false,true));
        check(WallpaperRulePolicy.captionJson(p+suffix).equals("{\"title\":\"Saints Innocents, martyrs\"}"));
        System.out.println("WallpaperRulePolicy: "+n+" checks passed");
    }
}
