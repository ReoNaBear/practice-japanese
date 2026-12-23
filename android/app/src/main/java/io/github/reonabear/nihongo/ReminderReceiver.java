package io.github.reonabear.nihongo;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** 時間到了顯示提醒,再排明天的。重新開機、更新 App 或改時間之後也要重排。 */
public class ReminderReceiver extends BroadcastReceiver {

    static final int ID = 1;
    private static final String FIRE = "io.github.reonabear.nihongo.REMIND", CHANNEL = "daily";

    static SharedPreferences store(Context c) {
        return c.getSharedPreferences("reminder", Context.MODE_PRIVATE);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (FIRE.equals(i.getAction()) && store(c).getInt("hour", -1) >= 0 && !LocalDate.now().toString().equals(store(c).getString("done", ""))) show(c);
        schedule(c);
    }

    static void schedule(Context c) {
        AlarmManager alarm = c.getSystemService(AlarmManager.class);
        PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, ReminderReceiver.class).setAction(FIRE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int hour = store(c).getInt("hour", -1);
        if (hour < 0) {
            alarm.cancel(p);
            return;
        }
        ZonedDateTime now = ZonedDateTime.now(), at = LocalDate.now().atTime(hour, 0).atZone(ZoneId.systemDefault());
        if (!at.isAfter(now)) at = at.plusDays(1);
        // 差幾分鐘沒關係,不用另外要「精準鬧鐘」的權限
        alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.toInstant().toEpochMilli(), p);
    }

    static void show(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, "每天提醒", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        m.notify(ID, new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_notify).setColor(0xFF3F6B59).setContentTitle("日文時光").setContentText("來複習一下吧，大約 5 分鐘就好").setContentIntent(open).setAutoCancel(true).build());
    }
}
