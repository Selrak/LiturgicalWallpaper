package fr.selrak.lockstarprobe;
public final class ProbeModelTest {
 public static void main(String[] args){
  if(ProbeModel.DELAY_MS!=60000||ProbeModel.DEADLINE_MS!=90000)throw new AssertionError("timing");
  for(int i=0;i<ProbeModel.SAMPLES.length;i++)if(ProbeModel.nextSample(i)==i)throw new AssertionError("different text");
  if(ProbeModel.size(-1)!=14||ProbeModel.size(100)!=14||ProbeModel.size(0)!=11)throw new AssertionError("size");
  if(!ProbeModel.sample(-1).equals(ProbeModel.SAMPLES[0]))throw new AssertionError("sample");
  if(ProbeModel.deadline(ProbeModel.DELAY_MS)!=90000||ProbeModel.deadline(ProbeModel.LONG_DELAY_MS)!=1920000||ProbeModel.LONG_DELAY_MS!=1800000)throw new AssertionError("extended timing");
  System.out.println("ProbeModel: 5 checks passed");
 }
}
