package com.stellafamily.schoolhub;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 앱 안에서 만든 플러그인은 super.onCreate 전에 등록해야 합니다.
        registerPlugin(SchoolNoticesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
