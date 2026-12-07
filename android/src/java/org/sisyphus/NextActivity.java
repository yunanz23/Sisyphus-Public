package org.sisyphus.app;

import android.app.Activity;
import android.app.UiModeManager;
import android.content.res.Configuration;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;

public final class NextActivity extends Activity {
    private static final String ORIGIN = "http://127.0.0.1:18089";
    private static final int PICK_FILE = 31;
    private FrameLayout contentRoot;
    private WebView web;
    private boolean backFeedbackEnabled = true;
    private ValueCallback<Uri[]> picker;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);
        web.getSettings().setSupportMultipleWindows(false);
        if (Build.VERSION.SDK_INT >= 35) web.addJavascriptInterface(new StatusBarAppearance(), "SisyphusStatusBar");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (!url.startsWith(ORIGIN + "/")) return;
                view.evaluateJavascript("localStorage.getItem('sisyphus-back-feedback')!=='off'",
                        result -> backFeedbackEnabled = !"false".equals(result));
                if (Build.VERSION.SDK_INT < 35) return;
                String path = Uri.parse(url).getPath();
                if ("/".equals(path)) {
                    view.evaluateJavascript("(function(){"
                            + "const theme=document.querySelector('meta[name=theme-color]');"
                            + "if(!theme)return;"
                            + "const refresh=()=>SisyphusStatusBar.setDark(theme.content==='#141c25');"
                            + "refresh();new MutationObserver(refresh).observe(theme,{attributeFilter:['content']});"
                            + "})()", null);
                } else {
                    applyBarAppearance(false, "/pdf".equals(path) ? Color.WHITE : Color.rgb(237, 240, 243));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest request) {
                return !local(request);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest request) {
                if (!local(request)) return new WebResourceResponse("text/plain","utf-8",null);
                if (!"GET".equals(request.getMethod())) return null;
                String path=request.getUrl().getPath();
                String file="/".equals(path)?"home.html":"/capture".equals(path)?"capture.html":null;
                if (file==null) return null;
                try { return new WebResourceResponse("text/html","utf-8",getAssets().open("next/"+file)); }
                catch(IOException error) { return null; }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params) {
                if(picker!=null)picker.onReceiveValue(null);
                picker=callback;
                try {startActivityForResult(params.createIntent(),PICK_FILE);}
                catch(android.content.ActivityNotFoundException error){picker=null;callback.onReceiveValue(null);}
                return true;
            }
        });
        setWebContent();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
        web.loadUrl(ORIGIN+"/");
    }

    @Override public void onBackPressed() {
        navigateBack();
    }

    private void navigateBack() {
        if (web == null) return;
        web.evaluateJavascript("typeof window.sisyphusNavigateBack==='function' && "
                + "window.sisyphusNavigateBack() ? "
                + "(localStorage.getItem('sisyphus-back-feedback')==='off' ? 1 : 2) : 0", result -> {
            if (isFinishing() || isDestroyed()) return;
            if ("2".equals(result)) {
                web.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            } else if (!"1".equals(result)) {
                if (web.canGoBack()) {
                    web.goBack();
                    if (backFeedbackEnabled) web.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                } else {
                    finish();
                }
            }
        });
    }

    private void setWebContent() {
        if (Build.VERSION.SDK_INT < 35) {
            setContentView(web);
            return;
        }
        // Edge-to-edge is enforced on newer Android versions. Keep the WebView
        // inside the usable screen so all routes clear the system status bar.
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setStatusBarContrastEnforced(false);
        contentRoot = new FrameLayout(this);
        applyBarAppearance(false, Color.rgb(237, 240, 243));
        contentRoot.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        contentRoot.setOnApplyWindowInsetsListener((view, insets) -> {
            Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            int keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
            view.setPadding(safe.left, safe.top, safe.right, Math.max(safe.bottom, keyboard));
            return WindowInsets.CONSUMED;
        });
        setContentView(contentRoot);
        // The controller becomes available when the window is attached.
        contentRoot.post(() -> applyBarAppearance(false, Color.rgb(237, 240, 243)));
        contentRoot.requestApplyInsets();
    }

    private void applyBarAppearance(boolean dark, int background) {
        if (contentRoot == null) return;
        contentRoot.setBackgroundColor(background);
        boolean systemDark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        if (systemDark != dark) {
            UiModeManager manager = getSystemService(UiModeManager.class);
            if (manager != null) {
                manager.setApplicationNightMode(dark ? UiModeManager.MODE_NIGHT_YES : UiModeManager.MODE_NIGHT_NO);
            }
        }
        WindowInsetsController controller = getWindow().getInsetsController();
        if (controller == null) return;
        controller.show(WindowInsets.Type.statusBars());
        int lightBars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        controller.setSystemBarsAppearance(dark ? 0 : lightBars, lightBars);
    }

    public final class StatusBarAppearance {
        @JavascriptInterface
        public void setDark(boolean dark) {
            runOnUiThread(() -> applyBarAppearance(dark,
                    dark ? Color.rgb(20, 28, 37) : Color.rgb(237, 240, 243)));
        }
    }

    private static boolean local(WebResourceRequest request) {
        Uri uri=request.getUrl();
        return "http".equals(uri.getScheme())&&"127.0.0.1".equals(uri.getHost())&&uri.getPort()==18089&&uri.getUserInfo()==null;
    }

    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==PICK_FILE&&picker!=null){
            ValueCallback<Uri[]> callback=picker;
            picker=null;
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode,data));
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('online'))",null);
    }

    @Override protected void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override protected void onDestroy() {
        if(picker!=null)picker.onReceiveValue(null);
        if(web!=null)web.destroy();
        super.onDestroy();
    }
}
