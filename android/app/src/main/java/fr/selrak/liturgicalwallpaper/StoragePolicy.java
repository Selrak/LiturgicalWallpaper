package fr.selrak.liturgicalwallpaper;

import java.util.HashSet;
import java.util.Set;

/** Pure, testable storage rules, independent of the model's rotation and Android. */
final class StoragePolicy {
    private StoragePolicy(){}
    static double scale(int w,int h,int screenW,int screenH,double zoom){
        if(w<=0||h<=0||screenW<=0||screenH<=0||!Double.isFinite(zoom)||zoom<=0||zoom>4)
            throw new IllegalArgumentException("Dimensions ou cadrage invalide");
        return Math.min(1,2*zoom*Math.max((double)screenW/w,(double)screenH/h));
    }
    static Set<String> removable(Set<String> candidates,Set<String> library,Set<String> personal){
        Set<String> out=new HashSet<>(candidates);out.removeAll(library);out.removeAll(personal);return out;
    }
    static boolean worthwhile(long original,long candidate){
        return original>0&&candidate>0&&candidate<=original*0.9;
    }
}
