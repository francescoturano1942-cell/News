package it.victory.newsrealtime;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Xml;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.xmlpull.v1.XmlPullParser;

/** Ogni 15 minuti circa legge i feed ANSA e avvisa se c'è una notizia urgente non ancora segnalata. */
public class ControlloUltimora extends Worker {

    static final String[] FEED = { "cronaca", "topnews", "mondo" };
    static final Pattern GRAVE = Pattern.compile("terremoto|attentato|sparatoria|tsunami|esplosione|deragli|allerta rossa|ultim'ora", Pattern.CASE_INSENSITIVE);
    static final Pattern PASSATO = Pattern.compile("\\bann[oi] (dal|dopo|fa)|anniversari|process|sentenz|condann|ricord|risarciment", Pattern.CASE_INSENSITIVE);

    public ControlloUltimora(Context context, WorkerParameters params) {
        super(context, params);
    }

    static boolean urgente(String titolo, long minuti) {
        if (titolo.startsWith("++")) return minuti < 180;
        return minuti < 60 && GRAVE.matcher(titolo).find() && !PASSATO.matcher(titolo).find();
    }

    static Set<String> parole(String t) {
        Set<String> s = new HashSet<>();
        for (String w : t.toLowerCase(Locale.ITALIAN).split("[^\\p{L}0-9]+")) if (w.length() > 4) s.add(w.substring(0, Math.min(6, w.length())));
        return s;
    }

    static boolean stessaStoria(String a, String b) {
        Set<String> x = parole(a);
        x.retainAll(parole(b));
        return x.size() >= 2;
    }

    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        SharedPreferences p = c.getSharedPreferences("avvisi", Context.MODE_PRIVATE);
        if (!p.getBoolean("accesi", false)) return Result.success();
        long ora = System.currentTimeMillis();
        List<String> gia = new ArrayList<>(); // righe "momento|titolo" delle ultime 12 ore
        for (String r : p.getString("gia", "").split("\n")) {
            int i = r.indexOf('|');
            if (i > 0 && ora - Long.parseLong(r.substring(0, i)) < 12 * 3600000L) gia.add(r);
        }
        int lette = 0, mandate = 0;
        for (String f : FEED) {
            try {
                for (String[] n : leggi("https://www.ansa.it/sito/notizie/" + f + "/" + f + "_rss.xml")) {
                    long minuti = (ora - Long.parseLong(n[1])) / 60000L;
                    if (mandate >= 2 || !urgente(n[0], minuti)) continue;
                    String t = n[0].replace("++", "").trim();
                    boolean nota = false;
                    for (String r : gia) if (stessaStoria(t, r.substring(r.indexOf('|') + 1))) nota = true;
                    if (nota || t.isEmpty()) continue;
                    gia.add(ora + "|" + t.replace('\n', ' '));
                    mostra(c, (int) (ora / 1000) + mandate, "Ultim'ora", t, true);
                    mandate++;
                }
                lette++;
            } catch (Exception e) {
                android.util.Log.w("NewsRealTime", f + ": " + e);
            }
        }
        p.edit().putString("gia", String.join("\n", gia)).apply();
        return lette > 0 ? Result.success() : Result.retry();
    }

    private List<String[]> leggi(String indirizzo) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(indirizzo).openConnection();
        h.setConnectTimeout(12000);
        h.setReadTimeout(15000);
        h.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) NewsRealTime");
        List<String[]> l = new ArrayList<>();
        try (InputStream in = h.getInputStream()) {
            XmlPullParser x = Xml.newPullParser();
            x.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false);
            x.setInput(in, null);
            SimpleDateFormat d = new SimpleDateFormat("EEE, d MMM yyyy HH:mm:ss Z", Locale.US);
            String titolo = null;
            long quando = 0;
            boolean dentro = false;
            for (int e = x.next(); e != XmlPullParser.END_DOCUMENT; e = x.next()) {
                String nome = x.getName();
                if (e == XmlPullParser.START_TAG) {
                    if ("item".equals(nome)) { dentro = true; titolo = null; quando = 0; }
                    else if (dentro && "title".equals(nome)) titolo = x.nextText().trim();
                    else if (dentro && "pubDate".equals(nome)) { try { quando = d.parse(x.nextText().trim()).getTime(); } catch (java.text.ParseException ignora) { } }
                } else if (e == XmlPullParser.END_TAG && "item".equals(nome)) {
                    dentro = false;
                    if (titolo != null && quando > 0) l.add(new String[] { titolo, String.valueOf(quando) });
                }
            }
        } finally {
            h.disconnect();
        }
        return l;
    }

    static void mostra(Context c, int id, String titolo, String testo, boolean suona) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean muta = !suona || h >= 23 || h < 7;
        String canale = muta ? "muti" : "ultimora";
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel("ultimora", "Ultim'ora", NotificationManager.IMPORTANCE_HIGH));
            nm.createNotificationChannel(new NotificationChannel("muti", "Ultim'ora di notte (senza suono)", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(c, canale);
        } else {
            b = new Notification.Builder(c);
            if (!muta) b.setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH);
        }
        Intent apri = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        b.setSmallIcon(R.drawable.ic_lampo)
            .setColor(0xFFD4001A)
            .setContentTitle(titolo)
            .setContentText(testo)
            .setStyle(new Notification.BigTextStyle().bigText(testo))
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, id, apri, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        nm.notify(id, b.build());
    }
}
