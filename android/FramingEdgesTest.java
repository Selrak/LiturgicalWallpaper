package fr.selrak.liturgicalwallpaper;

import java.util.Arrays;
import java.util.List;

public final class FramingEdgesTest {
    private static void check(boolean value,String what){if(!value)throw new AssertionError(what);}
    private static boolean contains(List<FramingEdges.Edge> es,String axis,double pos){
        return es.stream().anyMatch(e->e.axis.equals(axis)&&Math.abs(e.pos-pos)<.025);
    }
    public static void main(String[] args){
        int w=128,h=96;int[] p=new int[w*h];
        Arrays.fill(p,0xff808080);check(FramingEdges.detect(p,w,h).isEmpty(),"uniform");
        // Chromatic difference (red/green), with approximately equal luminance.
        for(int y=0;y<h;y++)for(int x=0;x<w;x++)p[y*w+x]=x<48?0xffff0000:0xff009400;
        List<FramingEdges.Edge> es=FramingEdges.detect(p,w,h);check(contains(es,"x",48.0/w),"chromatic vertical boundary");
        check(es.stream().noneMatch(e->e.axis.equals("y")),"no invented horizontal line");
        for(int y=0;y<h;y++)for(int x=0;x<w;x++)p[y*w+x]=y<40?0xffeeeeee:0xff111111;
        check(contains(FramingEdges.detect(p,w,h),"y",40.0/h),"horizon");
        for(int y=0;y<h;y++)for(int x=0;x<w;x++)p[y*w+x]=x<y+10?0xff000000:0xffffffff;
        check(FramingEdges.detect(p,w,h).isEmpty(),"diagonal is not a straight axis");
        for(int y=0;y<h;y++)for(int x=0;x<w;x++)p[y*w+x]=x<64?0x00ffffff:0xff000000;
        check(FramingEdges.detect(p,w,h).isEmpty(),"transparent regions rejected");
        System.out.println("FramingEdges: 6 checks passed");
    }
}
