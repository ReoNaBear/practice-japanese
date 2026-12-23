package io.github.reonabear.nihongo;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** 把學習紀錄存到手機的「文件」資料夾,移除 App 也還在。只留最近 7 份,而且只會動到自己存的檔案。 */
@CapacitorPlugin(name = "Backup")
public class BackupPlugin extends Plugin {

    private static final String DIR = "Documents/日文時光備份/";
    private static final int KEEP = 7;

    @PluginMethod
    public void save(PluginCall call) {
        // 更舊的手機要另外給儲存權限,就用手動備份
        if (Build.VERSION.SDK_INT < 29) {
            call.reject("這支手機不支援自動備份");
            return;
        }
        String name = call.getString("name"), text = call.getString("text");
        if (name == null || text == null) {
            call.reject("沒有內容");
            return;
        }
        ContentResolver r = getContext().getContentResolver();
        Uri all = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), file = null, made = null;
        String mine = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.OWNER_PACKAGE_NAME + "=?";
        String[] who = { DIR, getContext().getPackageName() };
        try {
            try (Cursor c = r.query(all, new String[] { MediaStore.MediaColumns._ID }, mine + " AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?", new String[] { who[0], who[1], name }, null)) {
                if (c != null && c.moveToFirst()) file = ContentUris.withAppendedId(all, c.getLong(0));
            }
            if (file == null) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, DIR);
                file = made = r.insert(all, v);
            }
            try (OutputStream o = r.openOutputStream(file, "wt")) {
                o.write(text.getBytes(StandardCharsets.UTF_8));
            }
            made = null;
            try (Cursor c = r.query(all, new String[] { MediaStore.MediaColumns._ID }, mine, who, MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
                for (int i = 0; c != null && c.moveToNext(); i++) if (i >= KEEP) r.delete(ContentUris.withAppendedId(all, c.getLong(0)), null, null);
            }
            call.resolve(new JSObject().put("folder", "文件／日文時光備份"));
        } catch (Exception e) {
            // 寫到一半失敗的空檔案不要留著
            if (made != null) r.delete(made, null, null);
            call.reject("沒有存成功", e);
        }
    }
}
