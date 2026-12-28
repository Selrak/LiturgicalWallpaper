package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import java.security.MessageDigest;
import java.util.concurrent.Executor;

/** Only verified local originals of this successful user import are eligible. */
final class OriginalTrash {
    private static final int REQUEST=48;
    static final class Entry {
        final Uri uri;
        final String label;
        final byte[] digest;
        Entry(Uri uri,String label,byte[] digest){this.uri=uri;this.label=label;this.digest=digest;}
    }
    private final Activity host;
    private final Executor worker;
    private final Map<String,Uri> picks=new HashMap<>();
    OriginalTrash(Activity host,Executor worker){this.host=host;this.worker=worker;}
    void remember(String id,Uri uri){picks.put(id,uri);}
    void forget(String id){picks.remove(id);}

    private Uri local(Uri uri){
        if(Build.VERSION.SDK_INT<30||!"content".equals(uri.getScheme()))return null;
        if(DocumentsContract.isDocumentUri(host,uri)){
            Uri document=uri;
            uri=null;
            if(Build.VERSION.SDK_INT>=31){
                try{uri=MediaStore.getMediaUri(host,document);}catch(RuntimeException ignored){}
            }
            if(uri==null)return primaryDocument(document);
        }
        if(!MediaStore.AUTHORITY.equals(uri.getAuthority())||uri.getQuery()!=null)return null;
        List<String> path=uri.getPathSegments();
        // The system Files picker may return a Files or Downloads row for the image.
        boolean image=path.size()==4&&"images".equals(path.get(1))&&"media".equals(path.get(2));
        boolean file=path.size()==3&&("file".equals(path.get(1))||"downloads".equals(path.get(1)));
        if(!image&&!file)return null;
        if(!MediaStore.getExternalVolumeNames(host).contains(path.get(0))&&!"external".equals(path.get(0)))return null;
        long id=ContentUris.parseId(uri);
        if(id<=0)return null;
        return ContentUris.withAppendedId(MediaStore.Images.Media.getContentUri(path.get(0)),id);
    }

    private Uri primaryDocument(Uri document){
        if(Build.VERSION.SDK_INT<30||!"com.android.externalstorage.documents".equals(document.getAuthority()))return null;
        String id=DocumentsContract.getDocumentId(document);
        if(!id.startsWith("primary:"))return null;
        String relative=id.substring(8);
        int slash=relative.lastIndexOf('/');
        if(slash<1||relative.contains("..")||relative.startsWith("/"))return null;
        Uri album=MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        try(Cursor c=host.getContentResolver().query(album,new String[]{"_id"},
              "relative_path=? AND _display_name=?",new String[]{relative.substring(0,slash+1),relative.substring(slash+1)},null)){
            if(c==null||c.getCount()!=1||!c.moveToFirst())return null;
            return ContentUris.withAppendedId(album,c.getLong(0));
        }
    }

    private byte[] digest(Uri uri)throws Exception{
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        try(InputStream in=host.getContentResolver().openInputStream(uri)){
            if(in==null)throw new IOException();
            byte[] buf=new byte[65536];long total=0;
            for(int n;(n=in.read(buf))!=-1;){
                if((total+=n)>60L*1024*1024)throw new IOException();
                hash.update(buf,0,n);
            }
        }
        return hash.digest();
    }
    // Called on the image worker; only the subset actually promoted will be offered.
    List<Entry> prepare(Set<String> ids,ImageStorage storage){
        Map<Uri,Entry> unique=new LinkedHashMap<>();
        if(Build.VERSION.SDK_INT>=30)for(String id:ids){
            Uri input=picks.get(id);
            if(input==null||!storage.isStaged(id))continue;
            try{
                Uri u=local(input);
                if(u==null||unique.containsKey(u))continue;
                ContentResolver resolver=host.getContentResolver();
                try(Cursor c=resolver.query(u,new String[]{"_display_name","_size","is_trashed","is_pending","relative_path"},null,null,null)){
                    if(c==null||!c.moveToFirst()||c.getInt(2)!=0||c.getInt(3)!=0)continue;
                    File staged=storage.preview(id);
                    if(staged.length()!=c.getLong(1))continue;
                    byte[] sha=digest(u);
                    if(!ImageStorage.hash(staged).equals(hex(sha)))continue;
                    unique.put(u,new Entry(u,c.getString(4)+c.getString(0)+" · "+(c.getLong(1)/1000)+" ko",sha));
                }
            }catch(Exception ignored){/* no reliable local reference */}
        }
        return new ArrayList<>(unique.values());
    }
    private static String hex(byte[] sha){
        StringBuilder s=new StringBuilder();for(byte b:sha)s.append(String.format(Locale.ROOT,"%02x",b&255));return s.toString();
    }
    private void note(String s){host.runOnUiThread(()->Toast.makeText(host,s,Toast.LENGTH_LONG).show());}
    void offer(List<Entry> files,boolean full){
        if(files.isEmpty()||Build.VERSION.SDK_INT<30)return;
        host.runOnUiThread(()->{
            if(host.isFinishing()||host.isDestroyed())return;
            StringBuilder summary=new StringBuilder("Import enregistré. Les fonds utilisent leur copie privée. ");
            if(!full)summary.append("Elle a pu être réduite ou recompressée. ");
            summary.append("La désinstallation efface cette copie. La corbeille peut aussi se synchroniser.\n");
            for(Entry item:files)summary.append("\n").append(item.label);
            new AlertDialog.Builder(host).setTitle("Conserver les originaux ?").setMessage(summary.toString())
                .setPositiveButton("Conserver",null)
                .setNegativeButton("Corbeille Android…",(dialog,n)->worker.execute(()->{
                    ArrayList<Uri> uris=new ArrayList<>();
                    try{
                        for(Entry entry:files){
                            if(!Arrays.equals(digest(entry.uri),entry.digest))throw new IOException();
                            uris.add(entry.uri);
                        }
                        android.app.PendingIntent request=MediaStore.createTrashRequest(host.getContentResolver(),uris,true);
                        host.runOnUiThread(()->{
                            if(host.isDestroyed()||host.isFinishing())return;
                            try{host.startIntentSenderForResult(request.getIntentSender(),REQUEST,null,0,0,0);}
                            catch(Exception e){note("Corbeille indisponible. Originaux conservés.");}
                        });
                    }catch(Exception e){note("Vérification impossible. Originaux conservés.");}
                })).show();
        });
    }
}
