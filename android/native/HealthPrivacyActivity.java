package io.github.muuaa.bettertogether;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** Health Connect's "why does this app want my data?" link: opens the privacy page. */
public class HealthPrivacyActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://muuaa.github.io/privacy.html#health")));
        } catch (Exception ignored) {
            // no browser
        }
        finish();
    }
}
