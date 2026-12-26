package com.kolomkit;

import android.app.Activity;
import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import io.flutter.embedding.engine.plugins.FlutterPlugin;
import io.flutter.embedding.engine.plugins.activity.ActivityAware;
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding;
import io.flutter.plugin.common.MethodCall;
import io.flutter.plugin.common.MethodChannel;

import java.io.File;

/** Prints, and says where drafts can be kept. Everything else is in Dart. */
public class KolomkitPlugin implements FlutterPlugin, ActivityAware, MethodChannel.MethodCallHandler {
    private MethodChannel channel;
    private Context context;
    @Nullable private Activity activity;
    /** Android needs the page as long as its print window is open. */
    @Nullable private WebView page;

    @Override
    public void onAttachedToEngine(@NonNull FlutterPluginBinding binding) {
        context = binding.getApplicationContext();
        channel = new MethodChannel(binding.getBinaryMessenger(), "kolomkit");
        channel.setMethodCallHandler(this);
    }

    @Override
    public void onDetachedFromEngine(@NonNull FlutterPluginBinding binding) {
        channel.setMethodCallHandler(null);
    }

    @Override
    public void onMethodCall(@NonNull MethodCall call, @NonNull MethodChannel.Result result) {
        switch (call.method) {
            case "draftsFolder":
                // Not in the backup that Android makes in the cloud.
                result.success(new File(context.getNoBackupFilesDir(), "kolomkit").getPath());
                break;
            case "print":
                print(call, result);
                break;
            default:
                result.notImplemented();
        }
    }

    private void print(MethodCall call, MethodChannel.Result result) {
        String html = call.argument("html");
        String title = call.argument("title");
        if (activity == null || html == null || title == null) {
            result.error("print", "There is nothing to print, or no screen to show it on.", null);
            return;
        }
        PrintManager printer = (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
        if (printer == null) {
            result.error("print", "This device cannot print.", null);
            return;
        }
        WebView view = new WebView(activity);
        WebSettings settings = view.getSettings();
        // The text has no scripts, and needs no files of the device.
        settings.setJavaScriptEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            private boolean isDone;

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (isDone) return;
                isDone = true;
                try {
                    printer.print(title, view.createPrintDocumentAdapter(title), new PrintAttributes.Builder().build());
                    result.success(null);
                } catch (RuntimeException error) {
                    result.error("print", error.getMessage(), null);
                }
            }
        });
        page = view;
        String withMargins = html.replaceFirst("</head>", "<style>@page { margin: 18mm; }</style></head>");
        view.loadDataWithBaseURL(call.argument("baseUrl"), withMargins, "text/html", "utf-8", null);
    }

    @Override
    public void onAttachedToActivity(@NonNull ActivityPluginBinding binding) {
        activity = binding.getActivity();
    }

    @Override
    public void onReattachedToActivityForConfigChanges(@NonNull ActivityPluginBinding binding) {
        activity = binding.getActivity();
    }

    @Override
    public void onDetachedFromActivityForConfigChanges() {
        activity = null;
        page = null;
    }

    @Override
    public void onDetachedFromActivity() {
        activity = null;
        page = null;
    }
}
