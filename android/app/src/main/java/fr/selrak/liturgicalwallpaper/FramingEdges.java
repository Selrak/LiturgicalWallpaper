package fr.selrak.liturgicalwallpaper;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Straight chromatic boundaries, in oriented source coordinates; no Android dependency. */
final class FramingEdges {
    static final int MAX_SIDE=768;
    private static final float[] LINEAR=new float[256];
    static {for(int i=0;i<256;i++){double v=i/255.0;LINEAR[i]=(float)(v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));}}
    static final class Edge {
        final String axis;final double pos,start,end,score;
        Edge(String axis,double pos,double start,double end,double score){this.axis=axis;this.pos=pos;this.start=start;this.end=end;this.score=score;}
    }
    private FramingEdges(){}
    static List<Edge> detect(int[] argb,int w,int h){
        if(w<4||h<4||w>MAX_SIDE||h>MAX_SIDE||argb.length!=w*h)return java.util.Collections.emptyList();
        float[] lab=new float[3*w*h];boolean[] opaque=new boolean[w*h];
        for(int i=0;i<argb.length;i++){
            int p=argb[i];if((p>>>24)<224)continue;
            opaque[i]=true;
            double r=LINEAR[(p>>>16)&255],g=LINEAR[(p>>>8)&255],b=LINEAR[p&255];
            double l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
            double m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
            double s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
            lab[3*i]=(float)(.2104542553*l+.793617785*m-.0040720468*s);
            lab[3*i+1]=(float)(1.9779984951*l-2.428592205*m+.4505937099*s);
            lab[3*i+2]=(float)(.0259040371*l+.7827717662*m-.808675766*s);
        }
        List<Edge> result=new ArrayList<>();result.addAll(scan(lab,opaque,w,h,true));result.addAll(scan(lab,opaque,w,h,false));return result;
    }
    private static int pixel(int a,int b,int w,boolean x){return x?b*w+a:a*w+b;}
    private static double distance(float[] p,int i,int j){
        double x=p[3*i]-p[3*j],y=p[3*i+1]-p[3*j+1],z=p[3*i+2]-p[3*j+2];return Math.sqrt(x*x+y*y+z*z);
    }
    private static List<Edge> scan(float[] lab,boolean[] opaque,int w,int h,boolean x){
        int n=x?w:h,m=x?h:w,min=Math.max(8,(int)Math.ceil(m*.18));
        List<Edge> candidates=new ArrayList<>();
        for(int a=2;a<=n-2;a++){
            int start=-1,last=-1,count=0;double strength=0,dx=0,dy=0,dz=0;
            for(int b=1;b<m;b++){
                boolean good=false;double d0=0,d1=0,d2=0,norm=0;
                if(b<m-1){
                    int p=pixel(a-2,b,w,x),q=pixel(a-1,b,w,x),r=pixel(a,b,w,x),s=pixel(a+1,b,w,x);
                    int v=pixel(a-1,b-1,w,x),u=pixel(a-1,b+1,w,x),j=pixel(a,b-1,w,x),k=pixel(a,b+1,w,x);
                    if(opaque[p]&&opaque[q]&&opaque[r]&&opaque[s]&&opaque[v]&&opaque[u]&&opaque[j]&&opaque[k]){
                        d0=(lab[3*r]+lab[3*s]-lab[3*p]-lab[3*q])*.5;
                        d1=(lab[3*r+1]+lab[3*s+1]-lab[3*p+1]-lab[3*q+1])*.5;
                        d2=(lab[3*r+2]+lab[3*s+2]-lab[3*p+2]-lab[3*q+2])*.5;
                        norm=Math.sqrt(d0*d0+d1*d1+d2*d2);
                        // Reject diagonal/texture responses and require consistent sign along the line.
                        double tangent=(distance(lab,v,u)+distance(lab,j,k))*.5;
                        double avg=Math.sqrt(dx*dx+dy*dy+dz*dz);
                        good=norm>=.045&&norm>=1.55*tangent&&(count==0||avg==0||(d0*dx+d1*dy+d2*dz)>=.65*norm*avg);
                    }
                }
                if(good){
                    if(start<0)start=b;last=b;count++;strength+=norm;dx+=d0;dy+=d1;dz+=d2;
                }
                if(!good&&(last<0||b-last>2||b==m-1)){
                    if(count>=min&&(double)count/(last-start+1)>=.86){
                        // Mean contrast × coherent length: very short and noisy lines lose.
                        candidates.add(new Edge(x?"x":"y",(double)a/n,(double)start/m,(double)(last+1)/m,strength/m));
                    }
                    start=-1;last=-1;count=0;strength=dx=dy=dz=0;
                }
            }
        }
        candidates.sort(Comparator.comparingDouble((Edge e)->-e.score).thenComparingDouble(e->e.pos));
        List<Edge> selected=new ArrayList<>();
        for(Edge e:candidates){
            boolean duplicate=false;
            for(Edge p:selected)if(Math.abs(e.pos-p.pos)<=Math.max(3.0/n,.005)&&Math.min(e.end,p.end)>Math.max(e.start,p.start)){duplicate=true;break;}
            if(!duplicate)selected.add(e);if(selected.size()==5)break;
        }
        return selected;
    }
}
