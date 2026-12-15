package fr.selrak.notificationprobe;
public final class ProbeModelTest {
 public static void main(String[] args){
  if(ProbeModel.SAMPLES.length!=8||ProbeModel.MODES.length!=3||ProbeModel.CHANNELS.length!=3||ProbeModel.CATEGORIES.length!=4||ProbeModel.CHANGE_MODES.length!=3)throw new AssertionError("matrix");
  for(int i=0;i<ProbeModel.SAMPLES.length;i++){
   ProbeModel.Sample s=ProbeModel.sample(i);
   if(s.title.isEmpty()||!s.expanded().contains(s.rank)||!s.expanded().contains(s.color)||!s.expanded().contains(s.scope)||!s.expanded().contains(s.report)||ProbeModel.next(i)==i)throw new AssertionError("sample "+i);
  }
  if(ProbeModel.next(7)!=0||ProbeModel.sample(-1)!=ProbeModel.SAMPLES[0])throw new AssertionError("bounds");
  if(ProbeModel.DELAY!=60000||ProbeModel.DEADLINE!=90000)throw new AssertionError("timing");
  if(ProbeModel.category(0)!=null||!"event".equals(ProbeModel.category(1))||!"reminder".equals(ProbeModel.category(2))||!"status".equals(ProbeModel.category(3))||ProbeModel.category(99)!=null)throw new AssertionError("category");
  if(ProbeModel.timestamp(true,ProbeModel.KEEP,10,20)!=10||ProbeModel.timestamp(true,ProbeModel.REFRESH,10,20)!=20||ProbeModel.timestamp(true,ProbeModel.FRESH,10,20)!=20||ProbeModel.timestamp(false,ProbeModel.KEEP,10,20)!=20)throw new AssertionError("timestamp");
  for(int i=0;i<8;i++){boolean a=(i&1)!=0,b=(i&2)!=0,c=(i&4)!=0;if(ProbeModel.shouldRestore(a,b,c)!=(i==7))throw new AssertionError("restore");}
  System.out.println("ProbeModel: 7 checks passed");
 }
}
