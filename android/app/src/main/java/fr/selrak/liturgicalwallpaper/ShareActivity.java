package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Only re-grant the selected content stream. Never forward a sender-supplied Intent. */
public final class ShareActivity extends Activity {
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        try{
            Intent in=getIntent();
            if(!Intent.ACTION_SEND.equals(in.getAction()))return;
            Intent dest=new Intent(this,AppActivity.class).setAction(Intent.ACTION_SEND)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            CharSequence shared=in.getCharSequenceExtra(Intent.EXTRA_TEXT);
            String link=WebSource.sharedLink(shared==null?null:shared.toString());
            if(in.getType()!=null&&in.getType().startsWith("image/")){
                Object stream=in.getParcelableExtra(Intent.EXTRA_STREAM);
                if(!(stream instanceof Uri)||!"content".equals(((Uri)stream).getScheme())
                        ||(in.getFlags()&Intent.FLAG_GRANT_READ_URI_PERMISSION)==0)return;
                if((getPackageName()+".visualsearch").equals(((Uri)stream).getAuthority()))return;
                dest.setData((Uri)stream).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }else if(link.isEmpty()){
                android.widget.Toast.makeText(this,"Partagez une image ou un lien HTTPS.",android.widget.Toast.LENGTH_LONG).show();return;
            }
            startActivity(dest.putExtra("link",link));
        }catch(RuntimeException invalid){
            android.widget.Toast.makeText(this,"Partage inaccessible. Essayez de copier le lien.",android.widget.Toast.LENGTH_LONG).show();
        }finally{finish();}
    }
}
