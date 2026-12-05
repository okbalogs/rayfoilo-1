package com.rayfolio.app.detect;

import android.app.Notification;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Watches posted notifications for bank / fintech transaction alerts, including
 * bank SMS alerts shown by the Messages app (so no SMS permission is needed).
 *
 * Privacy: a notification is kept only if it contains BOTH a money amount and a
 * transaction word. Everything else is dropped here, in memory, immediately.
 * Chat and social apps are never read. Kept alerts stay on the device until the
 * RAYFOLIO app imports them, where the user confirms or dismisses each one.
 */
public class BankNotificationService extends NotificationListenerService {

    /** Apps whose notifications are personal conversations, never inspected. */
    private static final Set<String> NEVER = new HashSet<>(Arrays.asList(
        "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thoughtcrime.securesms",
        "com.facebook.orca", "com.facebook.katana", "com.instagram.android", "com.snapchat.android",
        "com.twitter.android", "com.zhiliaoapp.musically", "com.google.android.gm", "com.microsoft.office.outlook",
        "com.google.android.apps.dynamite", "com.discord", "com.slack"
    ));

    private static final Pattern AMOUNT = Pattern.compile("(?i)(NGN|₦|\\bN(?=\\s?\\d)|\\bamt\\b|\\bamount\\b)\\s*[:=]?\\s*\\d");
    private static final Pattern WORD = Pattern.compile(
        "(?i)\\b(debit(ed)?|credit(ed)?|dr|cr|sent|received|paid|payment|purchase|withdrawal|transfer(red)?|deposit(ed)?|alert|spent|charged|refund)\\b"
    );

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            handle(sbn);
        } catch (Exception ignored) {
            // A malformed notification must never crash the listener.
        }
    }

    private void handle(StatusBarNotification sbn) throws JSONException {
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName()) || isExcluded(pkg)) return;
        if (AlertStore.muted(this).contains(pkg)) return;

        Notification n = sbn.getNotification();
        if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle x = n.extras;
        if (x == null) return;

        String title = str(x.getCharSequence(Notification.EXTRA_TITLE));
        CharSequence big = x.getCharSequence(Notification.EXTRA_BIG_TEXT);
        String text = str(big != null ? big : x.getCharSequence(Notification.EXTRA_TEXT));
        String all = title + " " + text;
        if (text.isEmpty() || !looksLikeTransaction(all)) return;

        JSONObject o = new JSONObject();
        // Same text re-posted within a minute (a notification update) counts once;
        // two identical payments a few minutes apart stay separate.
        o.put("id", pkg + ":" + Integer.toHexString(all.hashCode()) + ":" + (sbn.getPostTime() / 60000L));
        o.put("pkg", pkg);
        o.put("app", label(pkg));
        o.put("title", title);
        o.put("text", text);
        o.put("postedAt", sbn.getPostTime());
        AlertStore.add(this, o);
    }

    /** Cheap on-device gate: an amount AND a transaction word. The real parsing happens in the app (src/lib/detect.ts). */
    static boolean looksLikeTransaction(String s) {
        return s != null && AMOUNT.matcher(s).find() && WORD.matcher(s).find();
    }

    /** Conversations are never inspected. */
    static boolean isExcluded(String pkg) {
        return NEVER.contains(pkg);
    }

    private String label(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return String.valueOf(pm.getApplicationLabel(ai));
        } catch (Exception e) {
            return "";
        }
    }

    private static String str(CharSequence cs) {
        return cs == null ? "" : cs.toString().trim();
    }
}
