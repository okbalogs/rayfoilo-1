package com.rayfolio.app.detect;

import android.content.ComponentName;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;

/** JS bridge: window.Capacitor.Plugins.TransactionDetector (see src/lib/native/detector.ts). */
@CapacitorPlugin(name = "TransactionDetector")
public class TransactionDetectorPlugin extends Plugin {

    @Override
    public void load() {
        AlertStore.setListener(alert -> {
            try {
                notifyListeners("alert", JSObject.fromJSONObject(alert));
            } catch (JSONException ignored) {}
        });
    }

    @Override
    protected void handleOnDestroy() {
        AlertStore.setListener(null);
    }

    @PluginMethod
    public void isEnabled(PluginCall call) {
        boolean on = NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName());
        JSObject r = new JSObject();
        r.put("enabled", on);
        call.resolve(r);
    }

    /** Opens the system screen where the user grants notification access. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
            i.putExtra(
                Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                new ComponentName(getContext(), BankNotificationService.class).flattenToString()
            );
        } else {
            i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(i);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(fallback);
        }
        call.resolve();
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject r = new JSObject();
        try {
            r.put("items", new JSArray(AlertStore.pending(getContext()).toString()));
        } catch (JSONException e) {
            r.put("items", new JSArray());
        }
        call.resolve(r);
    }

    @PluginMethod
    public void remove(PluginCall call) {
        AlertStore.remove(getContext(), toSet(call.getArray("ids")));
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        AlertStore.clear(getContext());
        call.resolve();
    }

    @PluginMethod
    public void setMuted(PluginCall call) {
        AlertStore.setMuted(getContext(), toSet(call.getArray("packages")));
        call.resolve();
    }

    private static Set<String> toSet(JSONArray a) {
        Set<String> s = new HashSet<>();
        if (a == null) return s;
        for (int i = 0; i < a.length(); i++) {
            String v = a.optString(i, null);
            if (v != null) s.add(v);
        }
        return s;
    }
}
