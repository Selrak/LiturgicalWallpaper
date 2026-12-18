package fr.selrak.liturgicalwallpaper;

import android.graphics.Typeface;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StyleSpan;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Presentation of liturgical titles outside the WebView: the O antiphon in italics, the rest upright. */
final class LiturgicalText {
    private static final Pattern ANTIPHON=Pattern.compile("O (Sapientia|Adonai|Radix Jesse|Clavis David|Oriens|Rex Gentium|Emmanuel)\\b");
    private LiturgicalText(){}
    static CharSequence styled(String title){
        Matcher m=ANTIPHON.matcher(title);
        if(!m.find())return title;
        SpannableString s=new SpannableString(title);
        s.setSpan(new StyleSpan(Typeface.ITALIC),m.start(),m.end(),Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return s;
    }
}
