package fr.selrak.liturgicalwallpaper;

public final class BackupFormatTest {
    private static void check(boolean ok,String what){if(!ok)throw new AssertionError(what);}
    public static void main(String[] args){
        String id="0123abcd-1111-2222-3333-444455556666";
        check(BackupFormat.kind("manifest.json")==BackupFormat.Kind.MANIFEST,"manifest");
        check(BackupFormat.kind("images/"+id)==BackupFormat.Kind.IMAGE,"image");
        check(BackupFormat.kind("guides/guide-reference-lock.jpg")==BackupFormat.Kind.GUIDE,"guide");
        for(String bad:new String[]{"../images/"+id,"images/../"+id,"images/"+id+"/x","images/"+id.toUpperCase(),"/manifest.json","guides/../wallpaper.xml","shared_prefs/library.xml","images/",null})
            check(BackupFormat.kind(bad)==null,"refused: "+bad);
        check(BackupFormat.fileName("images/"+id).equals(id),"image file name");
        check(BackupFormat.fileName("guides/guide-reference-home.jpg").equals("guide-reference-home.jpg"),"guide file name");
        String lib="{\"version\":4,\"associations\":{\"both|day:x\":{\"photos\":[{\"pid\":\"a\",\"id\":\""+id+"\",\"lock\":{}}]},\"home|day:y\":{\"photos\":[{\"id\" : \"aaaaaaaa-1111-2222-3333-444455556666\"}]}}}";
        check(BackupFormat.imageIds(lib).size()==2&&BackupFormat.imageIds(lib).contains(id),"library ids");
        check(BackupFormat.imageIds(null).isEmpty(),"null json");
        check(BackupFormat.savedKey("library","v2")&&BackupFormat.savedKey("liturgical_notification","iconMode")&&!BackupFormat.savedKey("liturgical_notification","last")&&!BackupFormat.savedKey("liturgical_notification","payload"),"saved keys");
        System.out.println("BackupFormatTest OK");
    }
}
