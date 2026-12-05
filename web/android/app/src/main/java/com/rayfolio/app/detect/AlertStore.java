package com.rayfolio.app.detect;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * On-device queue of transaction-like notifications waiting for the app to
 * pick them up. Nothing leaves the phone. Capped so it can never grow unbounded.
 */
final class AlertStore {

    private static final String PREFS = "rayfolio_detector";
    private static final String KEY_ITEMS = "pending";
    private static final String KEY_MUTED = "muted";
    private static final int MAX_ITEMS = 200;

    /** Set by the plugin while the app is running so new alerts are pushed live. */
    interface Listener {
        void onAlert(JSONObject alert);
    }

    private static Listener listener;

    static synchronized void setListener(Listener l) {
        listener = l;
    }

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized JSONArray pending(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY_ITEMS, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized void add(Context c, JSONObject alert) {
        JSONArray items = pending(c);
        String id = alert.optString("id");
        for (int i = 0; i < items.length(); i++) {
            if (id.equals(items.optJSONObject(i).optString("id"))) return; // already queued
        }
        JSONArray next = new JSONArray();
        int start = Math.max(0, items.length() - (MAX_ITEMS - 1));
        for (int i = start; i < items.length(); i++) next.put(items.opt(i));
        next.put(alert);
        prefs(c).edit().putString(KEY_ITEMS, next.toString()).apply();
        if (listener != null) listener.onAlert(alert);
    }

    static synchronized void remove(Context c, Set<String> ids) {
        JSONArray items = pending(c);
        JSONArray next = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject o = items.optJSONObject(i);
            if (o != null && !ids.contains(o.optString("id"))) next.put(o);
        }
        prefs(c).edit().putString(KEY_ITEMS, next.toString()).apply();
    }

    static synchronized void clear(Context c) {
        prefs(c).edit().putString(KEY_ITEMS, "[]").apply();
    }

    static synchronized Set<String> muted(Context c) {
        return new HashSet<>(prefs(c).getStringSet(KEY_MUTED, new HashSet<>()));
    }

    static synchronized void setMuted(Context c, Set<String> pkgs) {
        prefs(c).edit().putStringSet(KEY_MUTED, new HashSet<>(pkgs)).apply();
    }
}
