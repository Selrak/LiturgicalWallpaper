package fr.selrak.notificationprobe;
public final class ProbeModelTest {
 public static void main(String[] args){
  if(ProbeModel.SAMPLES.length!=9||ProbeModel.MODES.length!=3||ProbeModel.CHANNELS.length!=3||ProbeModel.CATEGORIES.length!=4||ProbeModel.CHANGE_MODES.length!=3)throw new AssertionError("matrix");
  for(int i=0;i<ProbeModel.SAMPLES.length;i++){
   ProbeModel.Sample s=ProbeModel.sample(i);
   if(s.title.isEmpty()||!s.expanded().contains(s.rank)||!s.expanded().contains(s.color)||!s.expanded().contains(s.scope)||!s.expanded().contains(s.report)||ProbeModel.next(i)==i)throw new AssertionError("sample "+i);
  }
  if(ProbeModel.next(8)!=0||ProbeModel.sample(-1)!=ProbeModel.SAMPLES[0])throw new AssertionError("bounds");
  if(ProbeModel.DELAY!=60000||ProbeModel.DEADLINE!=90000)throw new AssertionError("timing");
  if(ProbeModel.category(0)!=null||!"event".equals(ProbeModel.category(1))||!"reminder".equals(ProbeModel.category(2))||!"status".equals(ProbeModel.category(3))||ProbeModel.category(99)!=null)throw new AssertionError("category");
  if(ProbeModel.timestamp(true,ProbeModel.KEEP,10,20)!=10||ProbeModel.timestamp(true,ProbeModel.REFRESH,10,20)!=20||ProbeModel.timestamp(true,ProbeModel.FRESH,10,20)!=20||ProbeModel.timestamp(false,ProbeModel.KEEP,10,20)!=20)throw new AssertionError("timestamp");
  for(int i=0;i<8;i++){boolean a=(i&1)!=0,b=(i&2)!=0,c=(i&4)!=0;if(ProbeModel.shouldRestore(a,b,c)!=(i==7))throw new AssertionError("restore");}
  if(!"f".equals(ProbeModel.letter(0))||!"S".equals(ProbeModel.letter(2))||!"D".equals(ProbeModel.letter(6))||ProbeModel.diskColor(0)!=0xff724095)throw new AssertionError("disc");
  if(ProbeModel.reminderInterval(0)!=0||ProbeModel.reminderInterval(1)!=3600000L||ProbeModel.reminderInterval(2)!=28800000L)throw new AssertionError("reminder");
  if(!ProbeModel.letter(8).isEmpty()||ProbeModel.diskColor(8)!=0xff171717||!"Noir".equals(ProbeModel.sample(8).color))throw new AssertionError("All Souls");
  boolean[] standard={false,false,true,false,true,true}, samsung={false,false,false,true,true,true};
  if(ProbeModel.ICON_TRIALS.length!=10||ProbeModel.ICON_CODES.length!=10)throw new AssertionError("icon matrix");
  for(int t=0;t<6;t++){
   if(ProbeModel.standardSmall(t)!=standard[t]||ProbeModel.samsungSmall(t)!=samsung[t]||ProbeModel.coloredSmall(t)!=(t==5))throw new AssertionError("icon flags "+t);
   if(t>0&&!ProbeModel.title(0,t).startsWith("Essai "+ProbeModel.ICON_CODES[t]+" — "))throw new AssertionError("isolated title");
  }
  if(!ProbeModel.title(0,0).equals(ProbeModel.SAMPLES[0].title)||!ProbeModel.title(0,99).equals(ProbeModel.SAMPLES[0].title))throw new AssertionError("old titles");
  for(int t: new int[]{ProbeModel.BAND_CONTROL,ProbeModel.BAND}){
   if(!ProbeModel.standardSmall(t)||!ProbeModel.samsungSmall(t)||ProbeModel.coloredSmall(t))throw new AssertionError("same monochrome icon");
   if(ProbeModel.trialColor(8,t)!=0xff000000||ProbeModel.trialColor(2,t)!=0xffffffff||ProbeModel.trialColor(0,t)!=0xff724095)throw new AssertionError("matched accents");
  }
  if(!"lit_white_solemnity".equals(ProbeModel.fullIcon(2,ProbeModel.FULL))||!"lit_black_empty".equals(ProbeModel.fullIcon(8,ProbeModel.FULL))||!"lit_black_cross".equals(ProbeModel.fullIcon(8,ProbeModel.FULL_CROSS))||!"lit_purple_feria".equals(ProbeModel.fullIcon(0,ProbeModel.FULL_CROSS)))throw new AssertionError("full icon");
  if(ProbeModel.trialColor(8,ProbeModel.FULL)!=0xff000000||!ProbeModel.samsungSmall(ProbeModel.FULL)||ProbeModel.bandTrial(ProbeModel.FULL))throw new AssertionError("full trial");
  System.out.println("ProbeModel: 10 existing checks + icon matrix passed");
 }
}
