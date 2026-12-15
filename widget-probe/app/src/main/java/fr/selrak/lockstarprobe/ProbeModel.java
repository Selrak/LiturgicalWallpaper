package fr.selrak.lockstarprobe;
final class ProbeModel {
 static final int JOB_ID=7301;
 static final long DELAY_MS=60_000, DEADLINE_MS=90_000;
 static final long LONG_DELAY_MS=30*60_000L, LONG_DEADLINE_MS=32*60_000L;
 static long deadline(long delay){return delay==LONG_DELAY_MS?LONG_DEADLINE_MS:DEADLINE_MS;}
 static final String[] SAMPLES={"Mardi de la troisième semaine de l’Avent","17 décembre - O Sapientia","Solennité de la Nativité du Seigneur","O Sapientia"};
 static final int[] SIZES={11,12,13,14,15,16,17,18,20};
 static final String[] FONTS={"Normal","Medium","Gras"};
 static int bounded(int v,int n,int fallback){return v>=0&&v<n?v:fallback;}
 static int nextSample(int i){return i==1?0:1;}
 static String sample(int i){return SAMPLES[bounded(i,SAMPLES.length,0)];}
 static int size(int i){return SIZES[bounded(i,SIZES.length,3)];}
}
