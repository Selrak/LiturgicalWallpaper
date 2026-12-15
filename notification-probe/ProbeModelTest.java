package fr.selrak.notificationprobe;
public final class ProbeModelTest {
 public static void main(String[] args){
  if(ProbeModel.SAMPLES.length!=8||ProbeModel.MODES.length!=3||ProbeModel.CHANNELS.length!=2)throw new AssertionError("matrix");
  for(int i=0;i<ProbeModel.SAMPLES.length;i++){
   ProbeModel.Sample s=ProbeModel.sample(i);
   if(s.title.isEmpty()||!s.expanded().contains(s.rank)||!s.expanded().contains(s.color)||!s.expanded().contains(s.scope)||!s.expanded().contains(s.report)||ProbeModel.next(i)==i)throw new AssertionError("sample "+i);
  }
  if(ProbeModel.next(7)!=0||ProbeModel.sample(-1)!=ProbeModel.SAMPLES[0])throw new AssertionError("bounds");
  if(ProbeModel.DELAY!=60000||ProbeModel.DEADLINE!=90000)throw new AssertionError("timing");
  System.out.println("ProbeModel: 4 checks passed");
 }
}
