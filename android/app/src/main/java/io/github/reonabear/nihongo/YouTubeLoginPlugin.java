package io.github.reonabear.nihongo;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.activity.ComponentDialog;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 在 App 裡登入 YouTube,讓內嵌的影片認得付費會員。
 * 打開的是 Google 自己的登入頁;這裡只看「有沒有登入」,不讀帳號密碼,也不把 cookie 交給網頁程式。
 * 不偽裝成別的瀏覽器,Google 不讓登入就照實回報。
 */
@CapacitorPlugin(name = "YouTubeLogin")
public class YouTubeLoginPlugin extends Plugin {

    private static final String LOGIN =
        "https://accounts.google.com/ServiceLogin?service=youtube&continue=" +
        Uri.encode("https://www.youtube.com/signin?action_handle_signin=true&app=m&next=%2F");

    private ComponentDialog dialog;

    @Override
    public void load() {
        // 影片是嵌在我們頁面裡的 YouTube,要允許它讀自己的登入狀態
        getActivity().runOnUiThread(() -> CookieManager.getInstance().setAcceptThirdPartyCookies(getBridge().getWebView(), true));
    }

    private static boolean signedIn() {
        String c = CookieManager.getInstance().getCookie("https://www.youtube.com");
        return c != null && c.contains("LOGIN_INFO=");
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("signedIn", signedIn()));
    }

    @PluginMethod
    public void logout(PluginCall call) {
        // 只清 cookie;學習紀錄不是存在 cookie,不受影響
        getActivity().runOnUiThread(() ->
            CookieManager.getInstance().removeAllCookies(ok -> {
                CookieManager.getInstance().flush();
                call.resolve(new JSObject().put("signedIn", signedIn()));
            })
        );
    }

    @PluginMethod
    public void open(PluginCall call) {
        getActivity().runOnUiThread(() -> show(call));
    }

    private void show(PluginCall call) {
        if (dialog != null) {
            call.reject("已經打開了");
            return;
        }
        final boolean[] rejected = { false };
        final float dp = getContext().getResources().getDisplayMetrics().density;
        final int pad = Math.round(12 * dp);

        final TextView host = new TextView(getActivity());
        host.setTextSize(16);
        host.setTextColor(Color.parseColor("#40524b"));
        host.setSingleLine(true);
        final Button done = new Button(getActivity());
        done.setText("完成");
        done.setTextSize(18);
        LinearLayout bar = new LinearLayout(getActivity());
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(pad, 0, pad, 0);
        bar.addView(host, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        bar.addView(done);

        final WebView web = new WebView(getActivity());
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(
            new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                    // 只走 https,不跳去別的 App
                    return !"https".equals(r.getUrl().getScheme());
                }

                @Override
                public void onPageStarted(WebView v, String url, Bitmap icon) {
                    look(url);
                }

                @Override
                public void doUpdateVisitedHistory(WebView v, String url, boolean reload) {
                    look(url);
                }

                private void look(String url) {
                    // 一直顯示目前的網站,讓人確認真的是 Google
                    host.setText(Uri.parse(url).getHost());
                    if (url.contains("/signin/rejected") || url.contains("disallowed_useragent")) rejected[0] = true;
                }
            }
        );

        LinearLayout root = new LinearLayout(getActivity());
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#f5f2e9"));
        root.addView(bar);
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        // 避開鏡頭、下方按鍵和鍵盤
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, in) -> {
            Insets i = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        final ComponentDialog d = new ComponentDialog(getActivity(), android.R.style.Theme_Material_Light_NoActionBar);
        dialog = d;
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        d.setContentView(root);
        d.getOnBackPressedDispatcher().addCallback(
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (web.canGoBack()) web.goBack();
                    else d.dismiss();
                }
            }
        );
        done.setOnClickListener(v -> d.dismiss());
        d.setOnDismissListener(x -> {
            dialog = null;
            CookieManager.getInstance().flush();
            root.removeView(web);
            web.destroy();
            call.resolve(new JSObject().put("signedIn", signedIn()).put("rejected", rejected[0]));
        });
        d.show();
        web.loadUrl(LOGIN);
    }

    @Override
    protected void handleOnDestroy() {
        if (dialog != null) dialog.dismiss();
    }
}
