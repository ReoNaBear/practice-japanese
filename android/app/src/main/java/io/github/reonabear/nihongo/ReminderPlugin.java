package io.github.reonabear.nihongo;

import android.Manifest;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** 每天固定時間提醒一次。當天已經學過就不吵她。 */
@CapacitorPlugin(name = "Reminder", permissions = @Permission(alias = "notify", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class ReminderPlugin extends Plugin {

    private SharedPreferences store() {
        return ReminderReceiver.store(getContext());
    }

    private JSObject state() {
        return new JSObject().put("hour", store().getInt("hour", -1)).put("allowed", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
    }

    @PluginMethod
    public void get(PluginCall call) {
        call.resolve(state());
    }

    /** hour 是 0 到 23;-1 是不提醒 */
    @PluginMethod
    public void set(PluginCall call) {
        if (call.getInt("hour", -1) >= 0 && Build.VERSION.SDK_INT >= 33 && getPermissionState("notify") != PermissionState.GRANTED) requestPermissionForAlias("notify", call, "answered");
        else save(call);
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        save(call);
    }

    private void save(PluginCall call) {
        int hour = call.getInt("hour", -1);
        // 沒有同意通知就不要假裝已經設好
        if (hour >= 0 && !NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) hour = -1;
        store().edit().putInt("hour", hour).apply();
        ReminderReceiver.schedule(getContext());
        call.resolve(state());
    }

    /** 今天學過了,day 是 2026-12-23 這種寫法 */
    @PluginMethod
    public void done(PluginCall call) {
        store().edit().putString("done", call.getString("day", "")).apply();
        NotificationManagerCompat.from(getContext()).cancel(ReminderReceiver.ID);
        call.resolve();
    }

    @PluginMethod
    public void show(PluginCall call) {
        ReminderReceiver.show(getContext());
        call.resolve();
    }
}
