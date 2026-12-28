package fr.selrak.liturgicalwallpaper;

import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;
import java.util.Arrays;
import java.util.List;

public final class FramingEdgesTest {
    private static void check(boolean value,String what){if(!value)throw new AssertionError(what);}
    private static boolean contains(List<FramingEdges.Edge> es,String axis,double pos){
        return es.stream().anyMatch(e->e.axis.equals(axis)&&Math.abs(e.pos-pos)<.025);
    }
    public static void main(String[] args) throws Exception {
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
        // Use the same PNG as the physical acceptance test, including its diagonal.
        BufferedImage chart = ImageIO.read(new File(args[0]));
        // The native decoder downsamples the 1000 × 800 source before detection.
        int width = chart.getWidth() / 2, height = chart.getHeight() / 2;
        int[] pixels = new int[width * height];
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                pixels[y * width + x] = chart.getRGB(2 * x, 2 * y);
            }
        }
        List<FramingEdges.Edge> edges = FramingEdges.detect(pixels, width, height);
        check(contains(edges, "x", 200.0 / chart.getWidth()), "chart left");
        check(contains(edges, "x", 740.0 / chart.getWidth()), "chart right");
        check(contains(edges, "y", 280.0 / chart.getHeight()), "chart top");
        check(contains(edges, "y", 475.0 / chart.getHeight()), "chart bottom");
        System.out.println("FramingEdges: 10 checks passed");
    }
}
