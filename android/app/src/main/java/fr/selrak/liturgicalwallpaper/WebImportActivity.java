package fr.selrak.liturgicalwallpaper;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.util.UUID;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

/** Web content never receives the local application's Native bridge or any library URI. */
public final class WebImportActivity extends Activity {
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private WebView browser;
    private EditText address;
    private String currentProvider;
    private TextView hint;
    private Button select;
    private ProgressBar progress;
    private boolean loading;
    private static boolean directoryReady;
    private int navigation;
    private volatile File temporary;
    private File upload;
    private boolean uploadTinEye;
    private AlertDialog uploadPrompt;
    private String mobileAgent;
    private String visualHelper;
    private boolean automaticSearch;
    private boolean sendingCopy;



    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private Button action(LinearLayout row,String title,Runnable run){
        Button b=new Button(this);
        b.setText(title);b.setAllCaps(false);b.setTextSize(13);b.setMinWidth(0);b.setMinimumWidth(0);
        b.setPadding(dp(6),0,dp(6),0);b.setOnClickListener(v->run.run());row.addView(b);return b;
    }
    private LinearLayout row(LinearLayout parent){
        LinearLayout row=new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);row.setPadding(dp(6),0,dp(6),0);
        parent.addView(row,-1,-2);return row;
    }
    private void navigate(String value){
        String url=WebSource.url(value);
        if(url.isEmpty()){hint.setText("Adresse HTTPS publique requise.");return;}
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(address.getWindowToken(),0);
        browser.setVisibility(View.VISIBLE);
        browser.requestFocus();browser.stopLoading();browser.loadUrl(url);
    }
    private void submit(String provider){
        String q=address.getText().toString().trim();
        if(q.isEmpty()){address.requestFocus();hint.setText("Saisissez des mots ou collez une adresse HTTPS.");return;}
        if(q.contains("://")){navigate(q);return;}
        if(q.matches("[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(/\\S*)?")){navigate("https://"+q);return;}
        currentProvider=provider;
        navigate(provider+Uri.encode(q));
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(!directoryReady){
            WebView.setDataDirectorySuffix("image_browser");
            directoryReady=true;
        }
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(26,24,28));
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                         i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        LinearLayout bar=row(root);
        action(bar,"Fermer",this::finish);
        address=new EditText(this);
        address.setHint("Recherche ou adresse HTTPS");address.setSingleLine(true);address.setTextSize(15);
        address.setSelectAllOnFocus(true);address.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        bar.addView(address,new LinearLayout.LayoutParams(0,-2,1));
        final String google="https://www.google.com/search?udm=2&q=";
        address.setOnEditorActionListener((v,k,e)->{submit(currentProvider);return true;});
        currentProvider=google;
        action(bar,"Aller",()->submit(currentProvider));
        HorizontalScrollView choices=new HorizontalScrollView(this);
        root.addView(choices,-1,-2);
        LinearLayout sites=new LinearLayout(this);
        choices.addView(sites);
        action(sites,"Google Images",()->submit(google));
        action(sites,"Commons",()->submit("https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search="));
        action(sites,"Gallica",()->submit("https://www.google.com/search?udm=2&q=site%3Agallica.bnf.fr%20"));
        action(sites,"Louvre",()->submit("https://www.google.com/search?udm=2&q=site%3Acollections.louvre.fr%20"));
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        root.addView(progress,-1,dp(3));
        browser=new WebView(this);
        root.addView(browser,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout welcome=new LinearLayout(this);
        welcome.setOrientation(LinearLayout.VERTICAL);
        welcome.setPadding(dp(20),dp(32),dp(20),dp(20));
        welcome.setBackgroundColor(Color.rgb(38,30,34));
        TextView heading=new TextView(this);
        heading.setText("Choisir une image");heading.setTextSize(25);heading.setTextColor(Color.WHITE);
        TextView instructions=new TextView(this);
        instructions.setTextSize(16);instructions.setTextColor(Color.rgb(242,232,224));
        instructions.setLineSpacing(dp(4),1);
        instructions.setText("Modifiez la recherche ci-dessus et touchez un site, ou collez une adresse HTTPS et touchez Aller.\n\n"
            +"Ouvrez l’image en grand, puis faites un appui long. Le bouton Images aide à choisir une photo si le site intercepte le geste.\n\n"
            +"Les mots saisis sont envoyés au moteur choisi. Gallica et Louvre passent par Google Images.");
        welcome.addView(heading);welcome.addView(instructions);
        ScrollView intro=new ScrollView(this);intro.addView(welcome);
        root.addView(intro,new LinearLayout.LayoutParams(-1,0,1));
        browser.setVisibility(View.GONE);
        LinearLayout footer=row(root);
        action(footer,"Retour",this::back);
        hint=new TextView(this);hint.setTextSize(13);hint.setPadding(dp(8),dp(6),dp(8),dp(6));
        footer.addView(hint,new LinearLayout.LayoutParams(0,-2,1));
        select=action(footer,"Images",this::imagesOnPage);
        select.setEnabled(false);
        setContentView(root);
        WebSettings settings=browser.getSettings();
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setSupportZoom(true);settings.setBuiltInZoomControls(true);settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);settings.setLoadWithOverviewMode(true);
        android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(browser,false);
        mobileAgent=settings.getUserAgentString();
        browser.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
                // Deny the system picker, including for unexpected requests from other sites.
                if(upload==null||automaticSearch||sendingCopy||uploadPrompt!=null||params.getMode()!=FileChooserParams.MODE_OPEN||
                    !WebSource.acceptsCopy(w.getUrl(),uploadTinEye)){
                    cb.onReceiveValue(null);
                    return true;
                }
                offerUpload(w,cb);
                return true;
            }
            @Override public void onProgressChanged(WebView v,int percent){progress.setProgress(percent);progress.setVisibility(percent==100?View.INVISIBLE:View.VISIBLE);}
        });
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                return WebSource.url(r.getUrl().toString()).isEmpty();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                if(!WebSource.url(r.getUrl().toString()).isEmpty())return null;
                return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView w,String url,Bitmap icon){
                intro.setVisibility(View.GONE);browser.setVisibility(View.VISIBLE);
                if(uploadPrompt!=null)uploadPrompt.dismiss();
                if(upload!=null&&(sendingCopy||!WebSource.acceptsCopy(url,uploadTinEye))){
                    cancelUpload();
                    Toast.makeText(WebImportActivity.this,"Changement de site. Copie retirée, relancez la recherche si nécessaire.",Toast.LENGTH_LONG).show();
                }
                navigation++;select.setEnabled(false);hint.setText("Chargement…");
            }
            @Override public void onPageFinished(WebView w,String url){
                if(!url.equals(w.getUrl()))return;
                select.setEnabled(!loading);
                if(sendingCopy)return;
                if(upload!=null&&WebSource.isUploadForm(url,uploadTinEye)&&automaticSearch){
                    hint.setText("Préparation de la recherche…");
                    tryForm(upload,navigation,0);
                    return;
                }
                if(upload!=null&&WebSource.acceptsCopy(url,uploadTinEye))manualHint();
                else hint.setText("Appui long sur une image pour la choisir.");
                int turn=navigation;
                // Standalone image documents have a single image with the document URL.
                w.evaluateJavascript("document.images.length===1 && document.images[0].src===location.href",result->{
                    if(turn==navigation&&"true".equals(result)&&!loading){pick(url);}
                });
            }
            @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame())hint.setText("Page inaccessible. Vérifiez le réseau ou essayez une autre adresse.");
            }
        });
        browser.setOnLongClickListener(v->{
            WebView.HitTestResult hit=browser.getHitTestResult();
            if(hit==null)return false;
            if(hit.getType()==WebView.HitTestResult.IMAGE_TYPE){pick(hit.getExtra());return true;}
            if(hit.getType()!=WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE)return false;
            int turn=navigation;
            browser.requestFocusNodeHref(new android.os.Handler(getMainLooper(),m->{
                if(turn==navigation&&!isFinishing()&&!isDestroyed()){
                    String src=m.getData().getString("src"),href=m.getData().getString("url");
                    if(WebSource.url(href).isEmpty())pick(src);
                    else new AlertDialog.Builder(this).setItems(new String[]{"Voir cette image","Suivre le lien vers la source"},
                         (dialog,pos)->{if(pos==0)pick(src);else navigate(href);}).show();
                }
                return true;
            }).obtainMessage());
            return true;
        });
        browser.setDownloadListener((url,ua,cd,mime,length)->{
            if(mime!=null&&mime.startsWith("image/"))pick(url);
            else hint.setText("Seules les images sont acceptées.");
        });
        if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::back);
        String link=getIntent().getStringExtra("link");
        address.setText(getIntent().getStringExtra("query"));address.selectAll();
        String visual=getIntent().getStringExtra("visual");
        if(visual!=null&&visual.matches("photo-[A-Za-z0-9_-]+\\.jpg")){
            File copy=new File(LookupProvider.folder(this),visual);
            if(!copy.isFile()){finish();return;}
            intro.setVisibility(View.GONE);
            boolean tineye=getIntent().getBooleanExtra("tineye",false);
            int limit=Math.max(1,getResources().getDisplayMetrics().heightPixels/4);
            hint.setText("Préparation de la copie…");
            io.execute(()->{
                try{
                    Bitmap thumb=decodePreview(copy,limit,null);
                    runOnUiThread(()->{
                        if(isDestroyed()||isFinishing()){thumb.recycle();copy.delete();return;}
                        prepareSearch(copy,tineye,null,thumb);
                    });
                }catch(Exception|OutOfMemoryError error){
                    copy.delete();
                    runOnUiThread(()->{
                        if(isDestroyed()||isFinishing())return;
                        Toast.makeText(this,"Copie de recherche illisible.",Toast.LENGTH_LONG).show();
                        finish();
                    });
                }
            });
        }else if(link!=null&&!link.isEmpty()){
            intro.setVisibility(View.GONE);
            if(address.length()==0)address.setText(link);
            navigate(link);
        }
        else{
            hint.setText("Choisissez un site ou collez une adresse. Les recherches sont envoyées au site choisi.");
        }
    }

    private void imagesOnPage(){
        int turn=navigation;
        // Handle layered thumbnails where WebView only reports the enclosing link.
        String js="JSON.stringify(Array.from(document.images).filter(i=>i.naturalWidth>60&&i.naturalHeight>60"+
            "&&i.getBoundingClientRect().bottom>=0&&i.getBoundingClientRect().top<=innerHeight)"+
            ".slice(0,20).map(i=>[i.currentSrc||i.src,i.naturalWidth,i.naturalHeight,(i.alt||'').slice(0,64)]).filter(i=>i[0].length<250000))";
        browser.evaluateJavascript(js,raw->{
            if(navigation!=turn||isFinishing()||isDestroyed())return;
            try{
                JSONArray images=new JSONArray((String)new JSONTokener(raw).nextValue());
                if(images.length()==0){pick(browser.getUrl());return;}
                String[] choices=new String[images.length()];
                for(int i=0;i<images.length();i++){
                    JSONArray item=images.getJSONArray(i);
                    choices[i]=(i+1)+" · "+item.getInt(1)+" × "+item.getInt(2)+"   "+item.getString(3);
                }
                new AlertDialog.Builder(this).setTitle("Images visibles").setItems(choices,(x,n)->{
                    if(turn==navigation)pick(images.optJSONArray(n).optString(0));
                }).setNegativeButton("Retour",null).show();
            }catch(Exception e){hint.setText("Appui long sur la photo pour la sélectionner.");}
        });
    }

    private void back(){if(browser.canGoBack())browser.goBack();else finish();}
    @SuppressWarnings({"deprecation","GestureBackNavigation"})
    @Override public void onBackPressed(){back();}

    private String fetch(String src,File file)throws Exception{
        if(src!=null&&src.startsWith("data:image/")&&src.length()<8_000_000){
            int comma=src.indexOf(',');
            if(comma>0&&src.substring(0,comma).endsWith(";base64")){
                try(InputStream in=new ByteArrayInputStream(android.util.Base64.decode(src.substring(comma+1),android.util.Base64.DEFAULT))){
                    WallpaperStore.writeImage(in,file);
                }
                return "";
            }
        }
        for(int hops=0;hops<6;hops++){
            String url=WebSource.url(src);
            if(url.isEmpty())throw new IOException("Image inaccessible. Essayez la page de l’œuvre ou le partage Android.");
            URL target=new URL(url);
            WebSource.checkHost(target.getHost());
            HttpsURLConnection c=(HttpsURLConnection)target.openConnection();
            try{
                c.setConnectTimeout(12000);c.setReadTimeout(18000);c.setInstanceFollowRedirects(false);
                c.setRequestProperty("Accept","image/*");c.setRequestProperty("User-Agent","FondLiturgique/1.3 (Android; image import)");
                int code=c.getResponseCode();
                if(code>=300&&code<400&&c.getHeaderField("Location")!=null){
                    src=target.toURI().resolve(c.getHeaderField("Location")).toString();continue;
                }
                if(code!=200)throw new IOException("Serveur : "+code+". Essayez une autre taille ou le partage Android.");
                try(InputStream in=c.getInputStream()){WallpaperStore.writeImage(in,file);}
                return url;
            }finally{c.disconnect();}
        }
        throw new IOException("Trop de redirections.");
    }

    private void pick(String src){
        if(loading||isFinishing())return;
        loading=true;select.setEnabled(false);
        String page=WebSource.url(browser.getUrl());
        String referring="";
        WebBackForwardList history=browser.copyBackForwardList();
        if(history.getCurrentIndex()>0)referring=WebSource.url(history.getItemAtIndex(history.getCurrentIndex()-1).getUrl());
        String previous=referring;
        hint.setText("Lecture du fichier original…");
        io.execute(()->{
            File file=new File(getCacheDir(),"web-"+UUID.randomUUID());
            try{
                String url=fetch(src,file);
                int[] dimensions=new int[2];
                Bitmap thumb=decodePreview(file,1024,dimensions);
                runOnUiThread(()->{
                    if(isDestroyed()||isFinishing()){file.delete();thumb.recycle();return;}
                    temporary=file;
                    preview(file,thumb,dimensions,page.equals(url)?previous:page,url);
                });
            }catch(Exception|OutOfMemoryError error){
                file.delete();
                runOnUiThread(()->{
                    if(isDestroyed()||isFinishing())return;
                    loading=false;select.setEnabled(true);
                    hint.setText(error instanceof IOException && !(error instanceof ImageDecoder.DecodeException)
                        ?"Lecture impossible. "+error.getMessage():"Image non reconnue. Ouvrez la grande image puis réessayez.");
                });
            }
        });
    }

    private void preview(File f,Bitmap thumb,int[] d,String page,String url){
        int w=getResources().getDisplayMetrics().widthPixels,h=getResources().getDisplayMetrics().heightPixels;
        double scale=Math.max((double)w/d[0],(double)h/d[1]);
        ImageView pic=new ImageView(this);
        pic.setScaleType(ImageView.ScaleType.FIT_CENTER);pic.setAdjustViewBounds(true);
        pic.setMaxHeight(h/3);pic.setImageBitmap(thumb);
        String note=scale>1.001?"Agrandissement ×"+String.format(java.util.Locale.FRANCE,"%.2f",scale)+" pour remplir l’écran.": "Définition suffisante pour remplir l’écran.";
        String host=Uri.parse(url.isEmpty()?page:url).getHost();
        LinearLayout content=new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.addView(pic,-1,-2);
        CheckBox keep=new CheckBox(this);
        keep.setText("Conserver la provenance dans l’album et les sauvegardes");
        keep.setChecked(true);
        keep.setVisibility(getIntent().getBooleanExtra("shared",false)?View.GONE:View.VISIBLE);
        content.addView(keep,-1,-2);
        AlertDialog dialog=new AlertDialog.Builder(this).setView(content)
            .setTitle(d[0]+" × "+d[1]+" px")
            .setMessage((host==null?"":host+"\n")+(Math.max(d[0],d[1])<800?"Petite vignette probable. ":"")+note)
            .setPositiveButton("Cadrer",(x,n)->{
                temporary=null;
                setResult(RESULT_OK,new Intent().putExtra("file",f.getName()).putExtra("page",page).putExtra("image",url).putExtra("keep",keep.isChecked()));
                finish();
            })
            .setNegativeButton("Retour au site",null)
            .setNeutralButton("Plus grand…",null).create();
        dialog.setOnDismissListener(x->{
            if(temporary==f){temporary=null;f.delete();}
            loading=false;select.setEnabled(true);
        });
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v->{
            reverse(url,thumb,dialog);
        });
    }
    private void reverse(String url,Bitmap thumb,AlertDialog preview){
        boolean lens=LookupProvider.hasLens(this);
        java.util.ArrayList<String> actions=new java.util.ArrayList<>();
        actions.add("Google Lens · avec le fichier");
        actions.add("TinEye · avec le fichier");
        if(!url.isEmpty()){
            actions.add("TinEye · par adresse");
            actions.add("Google Lens · par adresse");
        }
        if(lens)actions.add("Google Lens · application externe");
        actions.add("Autre application…");
        new AlertDialog.Builder(this).setTitle("Recherche inversée")
            .setItems(actions.toArray(new String[0]),(dialog,n)->{
                if(n<2){
                    io.execute(()->{
                        try{
                            File file=LookupProvider.copy(this,thumb);
                            runOnUiThread(()->{
                                if(isDestroyed()||isFinishing()||!preview.isShowing()){file.delete();return;}
                                prepareSearch(file,n==1,preview,thumb);
                            });
                        }catch(Exception|OutOfMemoryError e){runOnUiThread(()->Toast.makeText(this,"Copie indisponible.",Toast.LENGTH_LONG).show());}
                    });
                    return;
                }
                if(!url.isEmpty()&&n<4){
                    String name=n==2?"TinEye":"Google Lens";
                    new AlertDialog.Builder(this).setTitle(name)
                        .setMessage("Transmettre cette adresse à "+name+" pour retrouver l’image ?\n"+url)
                        .setPositiveButton("Rechercher",(confirm,which)->{
                            preview.dismiss();
                            clearSearch();
                            navigate(WebSource.reverse(url,n==2));
                        }).setNegativeButton("Annuler",null).show();
                    return;
                }
                boolean direct=lens&&n==actions.size()-2;
                String receiver=direct?"Google Lens":"l’application choisie";
                new AlertDialog.Builder(this).setTitle("Rechercher avec l’image")
                    .setMessage("Envoyer à "+receiver+" une copie JPEG de l’aperçu sans métadonnées ? Le service pourra la traiter en ligne.")
                    .setPositiveButton(direct?"Envoyer à Lens":"Choisir l’application",(confirm,which)->io.execute(()->{
                        try{LookupProvider.sendCopy(this,thumb,direct);}
                        catch(Exception|OutOfMemoryError ex){runOnUiThread(()->Toast.makeText(this,"Copie indisponible.",Toast.LENGTH_LONG).show());}
                    })).setNegativeButton("Annuler",null).show();
            }).setNegativeButton("Annuler",null).show();
    }

    private static Bitmap decodePreview(File file,int limit,int[] dimensions)throws IOException{
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(file),(decoder,info,source)->{
            int w=info.getSize().getWidth(),h=info.getSize().getHeight();
            if(dimensions!=null){dimensions[0]=w;dimensions[1]=h;}
            decoder.setTargetSampleSize(StoragePolicy.previewSample(w,h,limit));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        });
    }

    private void prepareSearch(File file,boolean tineye,AlertDialog preview,Bitmap thumb){
        String service=tineye?"TinEye":"Google Lens";
        ImageView selected=new ImageView(this);
        selected.setAdjustViewBounds(true);
        selected.setScaleType(ImageView.ScaleType.FIT_CENTER);
        selected.setMaxHeight(Math.max(1,getResources().getDisplayMetrics().heightPixels/4));
        selected.setImageBitmap(thumb);
        String source=preview==null?"l’image de l’album avant cadrage":"l’aperçu Web";
        AlertDialog confirm=new AlertDialog.Builder(this).setTitle("Recherche avec le fichier").setView(selected)
            .setMessage("Envoyer à "+service+" une copie JPEG de "+source+" sans métadonnées ?")
            .setPositiveButton("Envoyer à "+service,(dialog,which)->{
                if(preview!=null)preview.dismiss();
                beginSearch(file,tineye);
            }).setNegativeButton("Annuler",null).create();
        confirm.setOnDismissListener(dialog->{
            if(upload!=file){file.delete();if(preview==null)finish();}
        });
        confirm.show();
    }

    private void beginSearch(File file,boolean tineye){
        clearSearch();
        upload=file;uploadTinEye=tineye;automaticSearch=true;
        if(!tineye){
            // Google Images presents the file upload control on its desktop page.
            browser.getSettings().setUserAgentString(mobileAgent.replace(" Mobile "," ").replace("Android","Linux"));
        }
        navigate(WebSource.uploadPage(tineye));
    }

    private boolean currentForm(File file,int turn){
        return !isFinishing()&&!isDestroyed()&&turn==navigation&&upload==file&&automaticSearch&&
            WebSource.isUploadForm(browser.getUrl(),uploadTinEye);
    }
    private void tryForm(File file,int turn,int n){
        if(!currentForm(file,turn))return;
        if(visualHelper==null){
            try(InputStream in=getAssets().open("visual-search.js")){
                ByteArrayOutputStream js=new ByteArrayOutputStream();
                byte[] buf=new byte[4096];
                for(int len;(len=in.read(buf))!=-1;)js.write(buf,0,len);
                visualHelper=js.toString("UTF-8");
            }catch(IOException unavailable){manualHint();return;}
        }
        browser.evaluateJavascript(visualHelper+"("+uploadTinEye+",null,"+n+")",result->{
            if(!currentForm(file,turn))return;
            if("\"ready\"".equals(result)){
                // Reserve the one send before decoding. A duplicate page-finished callback
                // cannot queue another upload.
                automaticSearch=false;sendingCopy=true;
                sendToForm(file,turn,uploadTinEye);
            }else if("\"wait\"".equals(result)&&n<28){
                browser.postDelayed(()->tryForm(file,turn,n+1),350);
            }else manualHint();
        });
    }

    private void sendToForm(File file,int turn,boolean tineye){
        hint.setText("Envoi de la copie…");
        io.execute(()->{
            try{
                if(file.length()<=0||file.length()>6L*1024*1024)throw new IOException();
                String jpeg=android.util.Base64.encodeToString(java.nio.file.Files.readAllBytes(file.toPath()),android.util.Base64.NO_WRAP);
                runOnUiThread(()->{
                    if(isDestroyed()||isFinishing()||turn!=navigation||upload!=file||
                       !WebSource.isUploadForm(browser.getUrl(),tineye))return;
                    upload=null;sendingCopy=false;
                    file.delete();
                    // Only Base64 (no quotes or line breaks) from this one confirmed JPEG.
                    browser.evaluateJavascript(visualHelper+"("+tineye+",'"+jpeg+"')",status->{
                        if(turn!=navigation||isFinishing()||isDestroyed())return;
                        hint.setText("\"sent\"".equals(status)?"Recherche en cours…":"Envoi impossible. Relancez la recherche.");
                    });
                });
            }catch(IOException|OutOfMemoryError error){
                runOnUiThread(()->{if(upload==file&&turn==navigation)manualHint();});
            }
        });
    }

    private void manualHint(){
        automaticSearch=false;sendingCopy=false;
        hint.setText(uploadTinEye?"Import automatique indisponible. Touchez Upload.":
                     "Import automatique indisponible. Touchez l’appareil photo puis Importer un fichier.");
    }

    private void cancelUpload(){
        automaticSearch=false;sendingCopy=false;
        if(uploadPrompt!=null)uploadPrompt.dismiss();
        if(upload!=null){upload.delete();upload=null;}
    }
    private void clearSearch(){
        cancelUpload();
        if(browser!=null&&!isDestroyed()&&mobileAgent!=null&&!mobileAgent.equals(browser.getSettings().getUserAgentString()))
            browser.getSettings().setUserAgentString(mobileAgent);
    }

    private void offerUpload(WebView w,ValueCallback<Uri[]> callback){
        String name=uploadTinEye?"TinEye":"Google Lens";
        File candidate=upload;
        int turn=navigation;
        AlertDialog confirm=new AlertDialog.Builder(this).setTitle("Rechercher avec cette image")
            .setMessage("Envoyer à "+name+" une copie JPEG de l’image sans métadonnées ? Le site pourra la traiter en ligne.")
            .setPositiveButton("Envoyer",null).setNegativeButton("Annuler",null).create();
        uploadPrompt=confirm;
        confirm.setOnDismissListener(dialog->{
            if(uploadPrompt==confirm){uploadPrompt=null;callback.onReceiveValue(null);}
        });
        confirm.show();
        confirm.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            if(turn!=navigation||upload!=candidate||!candidate.isFile()||!WebSource.acceptsCopy(w.getUrl(),uploadTinEye)){
                confirm.dismiss();hint.setText("La page a changé. Relancez la recherche.");return;
            }
            uploadPrompt=null;
            confirm.dismiss();
            upload=null;
            callback.onReceiveValue(new Uri[]{LookupProvider.copyUri(this,candidate)});
        });
    }

    @Override protected void onDestroy(){
        clearSearch();
        io.shutdownNow();
        if(temporary!=null)temporary.delete();
        if(browser!=null){((android.view.ViewGroup)browser.getParent()).removeView(browser);browser.destroy();}
        super.onDestroy();
    }
}
