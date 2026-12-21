package com.stellafamily.schoolhub;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.regex.Pattern;

/**
 * 학교 앱(하이클래스·e알리미·키즈콜)의 알림만 골라 기기 안에 잠시 보관합니다.
 * 다른 앱의 알림은 읽지도 저장하지도 않습니다. 앱을 열면 JS 쪽에서 가져가 분석한 뒤 지웁니다.
 */
public class SchoolNoticeListener extends NotificationListenerService {
    static final String PREFS = "school_notices";
    static final String KEY = "pending";
    static final int MAX = 200;

    // 앱 이름으로 고릅니다. 하이클래스는 패키지 이름도 함께 확인합니다.
    private static final Pattern APP_NAME = Pattern.compile("(하이클래스|e알리미|이알리미|키즈콜)", Pattern.CASE_INSENSITIVE);
    private static final String HICLASS = "com.iscreammedia.app.hiclass.android";

    static String appLabel(Context ctx, String pkg) {
        try {
            PackageManager pm = ctx.getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return String.valueOf(pm.getApplicationLabel(ai));
        } catch (Exception e) {
            return "";
        }
    }

    static boolean isSchoolApp(Context ctx, String pkg) {
        if (HICLASS.equals(pkg)) return true;
        return APP_NAME.matcher(appLabel(ctx, pkg)).find();
    }

    private static String text(Bundle extras, String key) {
        CharSequence cs = extras.getCharSequence(key);
        return cs == null ? "" : cs.toString().trim();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(getPackageName()) || !isSchoolApp(this, pkg)) return;
            Notification n = sbn.getNotification();
            if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle ex = n.extras;
            String title = text(ex, Notification.EXTRA_TITLE);
            String body = text(ex, Notification.EXTRA_BIG_TEXT);
            if (body.isEmpty()) body = text(ex, Notification.EXTRA_TEXT);
            String sub = text(ex, Notification.EXTRA_SUB_TEXT);
            if (title.isEmpty() && body.isEmpty()) return;
            String label = appLabel(this, pkg);
            if (label.isEmpty() && HICLASS.equals(pkg)) label = "하이클래스";

            JSONObject item = new JSONObject();
            item.put("id", Integer.toHexString((pkg + "|" + title + "|" + body).hashCode()) + "-" + sbn.getPostTime());
            item.put("pkg", pkg);
            item.put("app", label);
            item.put("title", title);
            item.put("text", body.length() > 2000 ? body.substring(0, 2000) : body);
            item.put("sub", sub);
            item.put("time", sbn.getPostTime());
            append(this, item);
        } catch (Exception ignored) {
            // 알림 하나를 놓쳐도 앱이 멈추지 않도록 조용히 넘어갑니다.
        }
    }

    static synchronized void append(Context ctx, JSONObject item) throws Exception {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray arr = new JSONArray(prefs.getString(KEY, "[]"));
        // 같은 내용이 연달아 오면(업데이트 알림) 한 번만 보관합니다.
        String sig = item.getString("pkg") + "|" + item.getString("title") + "|" + item.getString("text");
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i);
            if ((o.optString("pkg") + "|" + o.optString("title") + "|" + o.optString("text")).equals(sig)) return;
        }
        arr.put(item);
        while (arr.length() > MAX) arr.remove(0);
        prefs.edit().putString(KEY, arr.toString()).apply();
    }

    static synchronized JSONArray read(Context ctx) throws Exception {
        return new JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]"));
    }

    static synchronized void remove(Context ctx, java.util.Set<String> ids) throws Exception {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray arr = new JSONArray(prefs.getString(KEY, "[]"));
        JSONArray keep = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.getJSONObject(i);
            if (!ids.contains(o.optString("id"))) keep.put(o);
        }
        prefs.edit().putString(KEY, keep.toString()).apply();
    }
}
