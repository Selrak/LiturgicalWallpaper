package fr.selrak.notificationprobe;
final class ProbeModel {
 static final int NOTICE=8101, COMPETITOR=8102, JOB=8103, REMINDER=8104;
 static final long DELAY=60_000L, DEADLINE=90_000L;
 static final String[] REMINDERS={"Aucun","Toutes les heures","Toutes les 8 heures (environ 3/jour)"};
 static long reminderInterval(int i){return i==1?3_600_000L:i==2?28_800_000L:0;}
 static String letter(int i){return new String[]{"f","f","S","S","F","D","D","S",""}[bounded(i,SAMPLES.length)];}
 static int diskColor(int i){return new int[]{0xff724095,0xff724095,0xfff5f5f5,0xfff5f5f5,0xffa82b32,0xffdf9aae,0xff287543,0xffe4be60,0xff171717}[bounded(i,SAMPLES.length)];}
 static int ink(int i){return new int[]{-1,-1,0xff202020,0xff202020,-1,0xff222222,-1,0xff222222,-1}[bounded(i,SAMPLES.length)];}
 static final String[] MODES={"A — Icône ronde colorée","B — Accent natif","C — Disque dans RemoteViews"};
 // Independent icon-card experiment; 0 preserves all previous rendering modes.
 static final String PREFER_SMALL="android.app.preferSmallIcon", SAMSUNG_SMALL="android.showSmallIcon";
 static final int BAND_CONTROL=6, BAND=7, FULL=8, FULL_CROSS=9;
 static final String[] ICON_TRIALS={"Historique — modes A/B/C précédents","R — témoin (accent seul)","A — Android standard","B — Samsung","C — Android + Samsung","D — les deux + bitmap couleur","E — carte native, témoin de la bande","F — bande liturgique dans la carte","G — icône à fond plein","H — icône à fond plein, croix si sans lettre"};
 static final String[] ICON_CODES={"", "R", "A", "B", "C", "D", "E", "F", "G", "H"};
 static boolean standardSmall(int t){return t==2||t==4||t==5||pureTrial(t);}
 static boolean samsungSmall(int t){return t==3||t==4||t==5||pureTrial(t);}
 static boolean bandTrial(int t){return t==BAND_CONTROL||t==BAND;}
 static boolean fullTrial(int t){return t==FULL||t==FULL_CROSS;}
 static boolean pureTrial(int t){return bandTrial(t)||fullTrial(t);}
 // Full-bleed resource, see generate_icons.py.
 static String fullIcon(int sample,int trial){
  String color;
  switch(sample(sample).color){case "Blanc":color="white";break;case "Noir":color="black";break;case "Rouge":color="red";break;case "Rose":color="rose";break;case "Vert":color="green";break;case "Doré":color="gold";break;default:color="purple";}
  String mark;
  switch(letter(sample)){case "S":mark="solemnity";break;case "F":mark="feast";break;case "f":mark="feria";break;case "M":mark="memorial";break;case "m":mark="optional";break;case "D":mark="sunday";break;default:mark=trial==FULL_CROSS?"cross":"empty";}
  return "lit_"+color+"_"+mark;
 }
 static int trialColor(int sample,int trial){
  if(!pureTrial(trial))return diskColor(sample);
  String color=sample(sample).color;
  if("Blanc".equals(color))return 0xffffffff;
  if("Noir".equals(color))return 0xff000000;
  return diskColor(sample);
 }
 static boolean coloredSmall(int t){return t==5;}
 static String title(int sample,int trial){
  Sample s=sample(sample);int t=bounded(trial,ICON_TRIALS.length);
  if(pureTrial(t))return "Essai "+ICON_CODES[t]+" — "+s.title;
  return t==0?s.title:"Essai "+ICON_CODES[t]+" — "+s.color+" "+bounded(sample,SAMPLES.length);
 }
 static final String[] CHANNELS={"Faible (silencieuse)","Normale (sans son ni vibration)","Élevée (sans son ni vibration)"};
 static final String[] CATEGORIES={"Aucune — référence","EVENT — événement","REMINDER — rappel","STATUS — état"};
 static final String[] CATEGORY_VALUES={null,"event","reminder","status"};
 static final String[] CHANGE_MODES={"Conserver l’horodatage — référence","Actualiser l’horodatage","Recréer la notification"};
 static final int KEEP=0, REFRESH=1, FRESH=2;
 static String category(int i){return CATEGORY_VALUES[bounded(i,CATEGORY_VALUES.length)];}
 static long timestamp(boolean active,int action,long previous,long now){return active&&action==KEEP&&previous>0?previous:now;}
 static boolean shouldRestore(boolean enabled,boolean ongoing,boolean restore){return enabled&&ongoing&&restore;}
 static final class Sample {
  final String title,shortText,date,rank,color,scope,report,detail;
  final int rgb;
  Sample(String title,String shortText,String date,String rank,String color,int rgb,String scope,String report,String detail){
   this.title=title;this.shortText=shortText;this.date=date;this.rank=rank;this.color=color;this.rgb=rgb;this.scope=scope;this.report=report;this.detail=detail;
  }
  String expanded(){return date+"\nRang : "+rank+"\nCouleur : "+color+"\nCalendrier : "+scope+"\nReport : "+report+"\n"+detail;}
 }
 static final Sample[] SAMPLES={
  new Sample("Mardi de la troisième semaine de l’Avent","Férie de l’Avent","15 décembre 2026","Férie","Violet",0xff7950a1,"Romain général","Aucun","Exemple de test — calendrier non calculé."),
  new Sample("17 décembre — O Sapientia","Férie privilégiée de l’Avent","17 décembre 2026","Férie du 17 au 24 décembre","Violet",0xff7950a1,"Romain général","Aucun","Antienne O Sapientia. Exemple de test."),
  new Sample("Immaculée Conception de la Vierge Marie","Solennité","8 décembre 2026","Solennité","Blanc",0xfffafafa,"Romain général","Aucun","Exemple de test."),
  new Sample("Sainte Geneviève, patronne de Paris","Propre diocésain (simulation)","Date simulée","Solennité (simulation)","Blanc",0xfffafafa,"Diocèse de Paris — exemple","Report simulé depuis le 3 janvier","Données fictives pour tester le report et les intitulés locaux."),
  new Sample("Célébration du propre de France","Propre national (simulation)","Date simulée","Fête (simulation)","Rouge",0xffc43d3d,"France — exemple","Aucun","Données fictives pour éprouver le rendu."),
  new Sample("Troisième dimanche de l’Avent — Gaudete","Dimanche de l’Avent","Date de test","Dimanche","Rose",0xffdc91af,"Romain général","Aucun","Exemple de test."),
  new Sample("Dimanche du temps ordinaire","Dimanche","Date de test","Dimanche","Vert",0xff36814b,"Romain général","Aucun","Exemple de test."),
  new Sample("Solennité — variante dorée","Solennité (simulation)","Date simulée","Solennité","Doré",0xffc6a044,"Exemple","Aucun","Option d’affichage dorée, donnée fictive."),
  new Sample("Commémoration de tous les fidèles défunts","Commémoration des fidèles défunts","2 novembre 2026","Commémoration","Noir",0xff171717,"Romain général","Aucun","Exemple de test — noir retenu parmi les couleurs Romcal, violet et noir.")
 };
 static int bounded(int v,int n){return v>=0&&v<n?v:0;}
 static Sample sample(int i){return SAMPLES[bounded(i,SAMPLES.length)];}
 static int next(int i){return (bounded(i,SAMPLES.length)+1)%SAMPLES.length;}
}
