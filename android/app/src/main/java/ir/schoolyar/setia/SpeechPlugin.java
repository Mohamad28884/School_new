package ir.schoolyar.setia;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * Speech-to-text for the Android app. A WebView has no Web Speech API, so the microphone button
 * in the assistant calls this plugin. Order of attempts (2.8.5): 1) Google's online recogniser (works like the
 * web version, no language pack needed), 2) the on-device recogniser with the offline Persian pack (EXTRA_PREFER_OFFLINE)
 * when there is no internet, 3) the system voice dialog. If nothing exists the page focuses the text box so the
 * keyboard's own voice typing can be used.
 */
@CapacitorPlugin(
    name = "SchoolyarSpeech",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class SpeechPlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private PluginCall activeCall;
    private String lang = "fa-IR";
    private boolean finished = false;
    /** 0 = online service, 1 = offline service (language pack), 2 = system dialog */
    private int attempt = 0;

    private boolean serviceAvailable() {
        return SpeechRecognizer.isRecognitionAvailable(getContext());
    }

    private Intent recognizerIntent(boolean offline) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, offline);
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        return i;
    }

    private boolean dialogAvailable() {
        return recognizerIntent(false).resolveActivity(getContext().getPackageManager()) != null;
    }

    @PluginMethod
    public void available(PluginCall call) {
        boolean service = serviceAvailable();
        boolean dialog = dialogAvailable();
        JSObject r = new JSObject();
        r.put("available", service || dialog);
        r.put("service", service);
        r.put("dialog", dialog);
        call.resolve(r);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (activeCall != null) {
            call.reject("busy");
            return;
        }
        String l = call.getString("lang");
        if (l != null && !l.isEmpty()) lang = l;
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) begin(call);
        else call.reject("permission-denied");
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            if (recognizer != null) {
                try { recognizer.stopListening(); } catch (Exception ignored) { }
            }
        });
        call.resolve();
    }

    private void begin(PluginCall call) {
        attempt = 0;
        if (serviceAvailable()) {
            startService(call);
        } else if (dialogAvailable()) {
            startDialog(call);
        } else {
            call.reject("unavailable");
        }
    }

    private void startDialog(PluginCall call) {
        try {
            attempt = 2;
            startActivityForResult(call, recognizerIntent(false), "dialogResult");
        } catch (Exception e) {
            call.reject("unavailable");
        }
    }

    @ActivityCallback
    private void dialogResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String text = "";
        if (result != null && result.getData() != null) {
            ArrayList<String> list = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (list != null && !list.isEmpty()) text = list.get(0);
        }
        JSObject r = new JSObject();
        r.put("text", text);
        call.resolve(r);
    }

    private void startService(PluginCall call) {
        activeCall = call;
        finished = false;
        main.post(() -> {
            try {
                destroyRecognizer();
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) { }
                    @Override public void onBeginningOfSpeech() { }
                    @Override public void onRmsChanged(float rmsdB) { }
                    @Override public void onBufferReceived(byte[] buffer) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onEvent(int eventType, Bundle params) { }

                    @Override
                    public void onPartialResults(Bundle partial) {
                        String t = first(partial);
                        if (t.isEmpty()) return;
                        JSObject o = new JSObject();
                        o.put("text", t);
                        notifyListeners("partial", o);
                    }

                    @Override
                    public void onResults(Bundle results) {
                        JSObject r = new JSObject();
                        r.put("text", first(results));
                        finish(r, null);
                    }

                    @Override
                    public void onError(int error) {
                        if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                            JSObject r = new JSObject();
                            r.put("text", "");
                            finish(r, null);
                        } else if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                            finish(null, "permission-denied");
                        } else if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY) {
                            finish(null, "busy");
                        } else if (error == SpeechRecognizer.ERROR_CLIENT) {
                            finish(null, "cancelled");
                        } else {
                            // network / server / language-not-supported: online -> offline pack -> system dialog -> report
                            PluginCall c = activeCall;
                            if (!finished && c != null && attempt == 0) {
                                attempt = 1;
                                destroyRecognizer();
                                startService(c);
                            } else if (!finished && c != null && dialogAvailable()) {
                                finished = true;
                                activeCall = null;
                                destroyRecognizer();
                                startDialog(c);
                            } else {
                                finish(null, "error-" + error);
                            }
                        }
                    }
                });
                recognizer.startListening(recognizerIntent(attempt == 1));
            } catch (Exception e) {
                finish(null, "error");
            }
        });
    }

    private static String first(Bundle b) {
        if (b == null) return "";
        ArrayList<String> list = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return (list != null && !list.isEmpty() && list.get(0) != null) ? list.get(0) : "";
    }

    private void finish(JSObject ok, String error) {
        if (finished) return;
        finished = true;
        PluginCall c = activeCall;
        activeCall = null;
        destroyRecognizer();
        if (c == null) return;
        if (error != null) c.reject(error);
        else c.resolve(ok);
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            try { recognizer.destroy(); } catch (Exception ignored) { }
            recognizer = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        main.post(this::destroyRecognizer);
        super.handleOnDestroy();
    }
}
