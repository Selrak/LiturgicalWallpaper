package fr.selrak.liturgicalwallpaper;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Single user-approved RGB preview, never an arbitrary library path or the source file. */
public final class LookupProvider extends ContentProvider {
    static File folder(android.content.Context c){return new File(c.getCacheDir(),"lookup");}
    private static final String GOOGLE="com.google.android.googlequicksearchbox";
    private static final android.content.ComponentName LENS=new android.content.ComponentName(
        GOOGLE,"com.google.android.apps.search.lens.LensShareEntryPointActivity");

    static boolean hasLens(android.content.Context owner){
        try{
            android.content.pm.ActivityInfo info=owner.getPackageManager().getActivityInfo(LENS,0);
            return info.exported&&info.enabled&&info.applicationInfo.enabled;
        }catch(android.content.pm.PackageManager.NameNotFoundException|SecurityException unavailable){return false;}
    }
    static void send(AppActivity owner,String id,WallpaperStore store,boolean lens)throws Exception{
        android.graphics.Bitmap thumb;
        synchronized(WallpaperStore.LOCK){thumb=store.decode(store.imageFile(id),1600);}
        try{sendCopy(owner,thumb,lens);}
        finally{thumb.recycle();}
    }

    /** The caller owns the preview. Only a re-encoded JPEG receives a temporary read grant. */
    static void sendCopy(android.app.Activity owner,android.graphics.Bitmap thumb,boolean lens)throws Exception{
        File temp=copy(owner,thumb);
        Uri uri=copyUri(owner,temp);
        Intent share=new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM,uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        share.setClipData(android.content.ClipData.newRawUri("Aperçu",uri));
        owner.runOnUiThread(()->{
            if(owner.isDestroyed()||owner.isFinishing()){temp.delete();return;}
            try{
                if(lens){
                    if(!hasLens(owner))throw new android.content.ActivityNotFoundException();
                    owner.startActivity(share.setComponent(LENS));
                }else owner.startActivity(Intent.createChooser(share,"Rechercher avec cette image"));
            }catch(android.content.ActivityNotFoundException|SecurityException e){
                temp.delete();
                android.widget.Toast.makeText(owner,"Application indisponible. Essayez le partage d’une copie.",android.widget.Toast.LENGTH_LONG).show();
            }
        });
    }

    static File copy(android.content.Context owner,android.graphics.Bitmap thumb)throws IOException{
        File dir=folder(owner);
        if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
        File[] old=dir.listFiles();
        if(old!=null)for(File f:old)if(f.lastModified()<System.currentTimeMillis()-3600000L)f.delete();
        File temp=File.createTempFile("photo-",".jpg",dir);
        try(FileOutputStream stream=new FileOutputStream(temp)){
            if(!thumb.compress(android.graphics.Bitmap.CompressFormat.JPEG,93,stream))throw new IOException();
        }catch(Exception|OutOfMemoryError ex){temp.delete();throw ex;}
        return temp;
    }

    static Uri copyUri(android.content.Context owner,File temp){
        return new Uri.Builder().scheme("content").authority(owner.getPackageName()+".visualsearch").appendPath(temp.getName()).build();
    }

    private File resolve(Uri uri){
        String name=uri.getLastPathSegment();
        if(name==null||!name.matches("photo-[A-Za-z0-9_-]+\\.jpg")||uri.getPathSegments().size()!=1)return null;
        File f=new File(folder(getContext()),name);
        return f.isFile()&&f.lastModified()>=System.currentTimeMillis()-3600000L?f:null;
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return resolve(uri)==null?null:"image/jpeg";}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        File f=resolve(uri);
        if(f==null||!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] columns,String selection,String[] args,String sort){
        File f=resolve(uri);
        if(f==null)return null;
        if(columns==null)columns=new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor c=new MatrixCursor(columns);
        MatrixCursor.RowBuilder row=c.newRow();
        for(String col:columns){
            if(OpenableColumns.DISPLAY_NAME.equals(col))row.add("recherche.jpg");
            else if(OpenableColumns.SIZE.equals(col))row.add(f.length());
            else row.add(null);
        }
        return c;
    }
    @Override public int delete(Uri uri,String selection,String[] args){return 0;}
    @Override public int update(Uri uri,ContentValues values,String selection,String[] args){return 0;}
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
}
