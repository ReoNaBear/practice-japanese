package io.github.reonabear.nihongo;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(TextScalePlugin.class);
        registerPlugin(YouTubeLoginPlugin.class);
        registerPlugin(ReminderPlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(HearPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
