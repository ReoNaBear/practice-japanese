package io.github.reonabear.nihongo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 手機設定的「字型大小」。
 * 系統直接放大網頁文字時,按鈕和間距不會跟著變,字會擠出去;所以關掉它,把倍率交給網頁,整個版面一起放大。
 */
@CapacitorPlugin(name = "TextScale")
public class TextScalePlugin extends Plugin {

    @Override
    public void load() {
        getActivity().runOnUiThread(() -> getBridge().getWebView().getSettings().setTextZoom(100));
    }

    @PluginMethod
    public void get(PluginCall call) {
        call.resolve(new JSObject().put("scale", (double) getContext().getResources().getConfiguration().fontScale));
    }
}
