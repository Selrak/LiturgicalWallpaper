package fr.selrak.liturgicalwallpaper;

import java.net.URI;
import java.net.URLDecoder;

public final class WebSourceTest {
    public static void main(String[] args)throws Exception{
        String file="https://museum.example/peinture%20bleue.jpg?a=1&b=2+3#detail";
        for(boolean tineye:new boolean[]{true,false}){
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
