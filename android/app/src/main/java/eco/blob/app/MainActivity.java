package eco.blob.app;

import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import com.getcapacitor.BridgeActivity;
import android.view.ViewGroup;
import android.widget.FrameLayout;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WasteDetectionPlugin.class);
        registerPlugin(NativeCameraPlugin.class);
        registerPlugin(NativeLocationPlugin.class);
        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            android.webkit.WebView webView = getBridge().getWebView();
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);

            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);
            cookieManager.flush();

            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onCreateWindow(WebView source, boolean isDialog,
                                              boolean isUserGesture, android.os.Message resultMsg) {
                    WebView popup = new WebView(MainActivity.this);
                    popup.setLayoutParams(new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT));
                    popup.getSettings().setDomStorageEnabled(true);
                    popup.getSettings().setJavaScriptEnabled(true);
                    popup.getSettings().setDatabaseEnabled(true);
                    popup.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

                    CookieManager popupCookies = CookieManager.getInstance();
                    popupCookies.setAcceptCookie(true);
                    popupCookies.setAcceptThirdPartyCookies(popup, true);

                    popup.setWebViewClient(new WebViewClient());
                    popup.setWebChromeClient(new WebChromeClient() {
                        @Override
                        public void onCloseWindow(WebView window) {
                            ViewGroup parent = (ViewGroup) popup.getParent();
                            if (parent != null) parent.removeView(popup);
                            popup.destroy();
                        }
                    });

                    ViewGroup parent = (ViewGroup) source.getParent();
                    if (parent != null) parent.addView(popup);

                    WebView.WebViewTransport transport =
                            (WebView.WebViewTransport) resultMsg.obj;
                    transport.setWebView(popup);
                    resultMsg.sendToTarget();
                    return true;
                }
            });
        }
    }
}
