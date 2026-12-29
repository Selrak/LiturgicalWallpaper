package fr.selrak.liturgicalwallpaper;

import java.net.URI;
import java.net.InetAddress;
import java.io.IOException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Only public HTTPS resources, never credentials, app endpoints or local networks. */
final class WebSource {
    private WebSource(){}
    static String url(String value) {
        if(value==null || value.length()>8192 || value.indexOf('\\')>=0) return "";
        try {
            URI u=new URI(value.trim());
            String host=u.getHost();
            if(!"https".equalsIgnoreCase(u.getScheme()) || host==null || !host.contains(".")
                || u.getUserInfo()!=null || (u.getPort()!=-1 && u.getPort()!=443)) return "";
            String h=host.toLowerCase(java.util.Locale.ROOT);
            if(h.endsWith(".local")||h.endsWith(".localhost")||h.endsWith(".internal")
                ||h.endsWith(".")||h.matches(".*\\.[0-9]+")) return "";
            return u.toASCIIString();
        } catch(Exception e){return "";}
    }

    static String uploadPage(boolean tineye){
        return tineye?"https://tineye.com/":"https://www.google.com/imghp?hl=fr";
    }

    // Auto-fill is confined to the engine's exact landing page, never its results.
    static boolean isUploadForm(String page,boolean tineye){
        if(!acceptsCopy(page,tineye))return false;
        URI uri=URI.create(url(page));
        String path=uri.getRawPath();
        if(tineye)return path.isEmpty()||"/".equals(path);
        return "www.google.com".equals(uri.getHost())&&("/imghp".equals(path)||"/imghp/".equals(path));
    }

    static boolean acceptsCopy(String page,boolean tineye){
        String safe=url(page);
        if(safe.isEmpty())return false;
        String host=URI.create(safe).getHost();
        return tineye?("tineye.com".equals(host)||"www.tineye.com".equals(host)):
            ("www.google.com".equals(host)||"lens.google.com".equals(host));
    }

    static String reverse(String image,boolean tineye){
        String source=url(image);
        if(source.isEmpty())return "";
        String base=tineye?"https://tineye.com/search?url=":"https://lens.google.com/uploadbyurl?url=";
        try{return url(base+java.net.URLEncoder.encode(source,"UTF-8"));}
        catch(java.io.UnsupportedEncodingException impossible){throw new AssertionError(impossible);}
    }

    static String sharedLink(String text){
        if(text==null || text.length()>16384)return "";
        Matcher link=Pattern.compile("https://[^\\s<>\"“”]+",Pattern.CASE_INSENSITIVE).matcher(text);
        return link.find()?url(link.group()):"";
    }

    static void checkHost(String host)throws IOException{
        for(InetAddress address:InetAddress.getAllByName(host)){
            if(address.isAnyLocalAddress()||address.isSiteLocalAddress()||address.isLoopbackAddress()
                ||address.isLinkLocalAddress()||address.isMulticastAddress()||
                (address.getAddress()[0]&0xfe)==0xfc && address.getAddress().length==16)
                throw new IOException("Adresse privée non prise en charge.");
        }
    }
}
