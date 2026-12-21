package com.stellafamily.schoolhub;

import android.content.Intent;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.util.HashSet;
import java.util.Set;

/** JS에서 학교 앱 알림 보관함을 다루는 통로 */
@CapacitorPlugin(name = "SchoolNotices")
public class SchoolNoticesPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("enabled", NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName()));
        try {
            r.put("pending", SchoolNoticeListener.read(getContext()).length());
        } catch (Exception e) {
            r.put("pending", 0);
        }
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        try {
            JSONArray arr = SchoolNoticeListener.read(getContext());
            JSObject r = new JSObject();
            r.put("items", new JSArray(arr.toString()));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("알림 보관함을 읽지 못했어요: " + e.getMessage());
        }
    }

    @PluginMethod
    public void ack(PluginCall call) {
        try {
            JSArray ids = call.getArray("ids", new JSArray());
            Set<String> set = new HashSet<>();
            for (int i = 0; i < ids.length(); i++) set.add(ids.getString(i));
            SchoolNoticeListener.remove(getContext(), set);
            call.resolve();
        } catch (Exception e) {
            call.reject("알림 보관함을 정리하지 못했어요: " + e.getMessage());
        }
    }
}
