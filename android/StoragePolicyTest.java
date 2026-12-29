package fr.selrak.liturgicalwallpaper;

import java.util.Set;

public final class StoragePolicyTest {
    private static void check(boolean value,String message){if(!value)throw new AssertionError(message);}
    private static void eq(double a,double b){check(Math.abs(a-b)<1e-10,"expected "+b+" got "+a);}
    public static void main(String[] args){
        eq(StoragePolicy.scale(4320,9360,1080,2340,1),.5);
        eq(StoragePolicy.scale(4320,9360,1080,2340,2),1);
        eq(StoragePolicy.scale(4320,9360,1080,2340,.5),.25);
        eq(StoragePolicy.scale(720,1600,1080,2340,1),1); // never upscale
        eq(StoragePolicy.scale(8000,4000,1080,2340,1),1); // landscape, vertical fill needs the height
        eq(StoragePolicy.scale(12000,8000,1080,2340,1),.585);
        check(StoragePolicy.removable(Set.of("old","shared","personal","disabled"),Set.of("shared","disabled"),Set.of("personal")).equals(Set.of("old")),"protect all references");
        check(StoragePolicy.removable(Set.of("old"),Set.of(),Set.of()).equals(Set.of("old")),"last reference removed");
        check(StoragePolicy.removable(Set.of("old"),Set.of("old"),Set.of()).isEmpty(),"linked/other album retained");
        check(StoragePolicy.worthwhile(1000,900)&&!StoragePolicy.worthwhile(1000,901)&&!StoragePolicy.worthwhile(1000,0),"minimum gain and valid candidate");
        try{StoragePolicy.scale(10,10,10,10,Double.NaN);throw new AssertionError("invalid zoom");}catch(IllegalArgumentException expected){}
        check(StoragePolicy.previewSample(1200,1600,585)==3,"album portrait on Galaxy S25");
        check(StoragePolicy.previewSample(1600,900,585)==3,"album landscape on Galaxy S25");
        check(StoragePolicy.previewSample(72,48,585)==1,"small logo");
        check(StoragePolicy.previewSample(585,585,585)==1,"screen limit");
        check(StoragePolicy.previewSample(387,516,1024)==1,"small Web result");
        check(StoragePolicy.previewSample(3898,5315,1024)==6,"Web preview");
        try{StoragePolicy.previewSample(0,1600,585);throw new AssertionError("invalid width");}catch(IllegalArgumentException expected){}
        try{StoragePolicy.previewSample(1200,1600,0);throw new AssertionError("invalid limit");}catch(IllegalArgumentException expected){}
        System.out.println("StoragePolicy: 19 checks passed");
    }
}
