package io.github.reonabear.nihongo;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/** 用手機內建的語音辨識聽日文,把聽到的字傳回去。聲音不會存下來。 */
@CapacitorPlugin(name = "Hear", permissions = @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }))
public class HearPlugin extends Plugin {

    private SpeechRecognizer ear;
    private PluginCall now;

    @PluginMethod
    public void available(PluginCall call) {
        call.resolve(new JSObject().put("ok", SpeechRecognizer.isRecognitionAvailable(getContext())));
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "answered");
        else listen(call);
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) listen(call);
        else call.reject("沒有麥克風權限", "mic");
    }

    /** 提早說完,直接看結果 */
    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (ear != null) ear.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            fail("cancel");
            call.resolve();
        });
    }

    private void close() {
        if (ear != null) ear.destroy();
        ear = null;
        now = null;
    }

    private void fail(String code) {
        PluginCall c = now;
        close();
        if (c != null) c.reject("沒有聽到", code);
    }

    private void listen(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            fail("cancel");
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("這支手機沒有語音辨識", "none");
                return;
            }
            now = call;
            ear = SpeechRecognizer.createSpeechRecognizer(getContext());
            ear.setRecognitionListener(new RecognitionListener() {
                @Override
                public void onResults(Bundle b) {
                    ArrayList<String> xs = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    PluginCall c = now;
                    close();
                    if (c != null) c.resolve(new JSObject().put("texts", new JSArray(xs == null ? new ArrayList<String>() : xs)));
                }

                @Override
                public void onError(int e) {
                    fail(e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "quiet" : e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == SpeechRecognizer.ERROR_SERVER ? "net" : e == 12 || e == 13 ? "lang" : "other" + e);
                }

                public void onReadyForSpeech(Bundle b) {}

                public void onBeginningOfSpeech() {}

                public void onRmsChanged(float v) {}

                public void onBufferReceived(byte[] b) {}

                public void onEndOfSpeech() {}

                public void onPartialResults(Bundle b) {}

                public void onEvent(int t, Bundle b) {}
            });
            ear.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ja-JP").putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5));
        });
    }

    @Override
    protected void handleOnDestroy() {
        fail("cancel");
    }
}
