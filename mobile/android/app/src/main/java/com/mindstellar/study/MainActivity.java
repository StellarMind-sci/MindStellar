package com.mindstellar.study;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceNotificationsPlugin.class);
        registerPlugin(AdvisorPlugin.class);
        registerPlugin(LocalDirectoryPlugin.class);
        registerPlugin(TimetableFilesPlugin.class);
        registerPlugin(AcademicBrowserPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
