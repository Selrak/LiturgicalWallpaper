package fr.selrak.liturgicalwallpaper;

import java.net.URI;
import java.net.URLDecoder;

public final class WebSourceTest {
    public static void main(String[] args)throws Exception{
        String file="https://museum.example/peinture%20bleue.jpg?a=1&b=2+3#detail";
        for(boolean tineye:new boolean[]{true,false}){
            String service=WebSource.uploadPage(tineye);
            if(!WebSource.acceptsCopy(service,tineye)||WebSource.acceptsCopy(service,!tineye))throw new AssertionError(service);
            for(String rejected:new String[]{"http://tineye.com/","https://tineye.com.other.org/","https://www.google.com.evil.org/",
                  "https://tineye.com@other.org/","https://www.google.com:444/","content://secret/image",null})
                if(WebSource.acceptsCopy(rejected,tineye))throw new AssertionError(rejected);
            if(!WebSource.isUploadForm(service,tineye)||WebSource.isUploadForm(service,!tineye))throw new AssertionError(service);
            if(!WebSource.isUploadForm(service+(tineye?"?lang=fr":"&utm_source=images"),tineye))throw new AssertionError(service);
            for(String denied:new String[]{"https://www.google.com/search?q=painting","https://tineye.com/search/abc",
                  "https://tineye.com/collections", "https://lens.google.com/upload", "https://www.google.com/imghp/next",
                  "https://www.google.com/imghp%2Fnext","https://consent.google.com/","https://www.google.com:444/imghp",
                  "https://tineye.com.foreign.example/","http://tineye.com/",null})
                if(WebSource.isUploadForm(denied,tineye))throw new AssertionError(denied);
            URI search=URI.create(WebSource.reverse(file,tineye));
            String expected=tineye?"tineye.com/search":"lens.google.com/uploadbyurl";
            if(!expected.equals(search.getHost()+search.getPath()))throw new AssertionError(search);
            if(!("url="+file).equals(URLDecoder.decode(search.getRawQuery(),"UTF-8")))throw new AssertionError(search);
            if(!WebSource.reverse("file:///private",tineye).isEmpty())throw new AssertionError();
            if(!WebSource.reverse("",tineye).isEmpty())throw new AssertionError();
        }
        System.out.println("WebSourceTest OK");
    }
}
