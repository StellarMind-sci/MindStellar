package com.mindstellar.study;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import java.util.Calendar;
import org.json.JSONObject;

/** No permission prompt here; only the explicit Plugin request may ask the user. */
final class AdvisorNotifier {
    private static final String TAG="MindStellarAdvisor";
    private static final String CHANNEL="mindstellar-advisor-results";
    private AdvisorNotifier() {}

    static boolean allowed(Context context) {
        NotificationManager manager=context.getSystemService(NotificationManager.class);
        return manager!=null&&manager.areNotificationsEnabled()&&(Build.VERSION.SDK_INT<33||context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED);
    }

    static void cancel(Context context) {
        NotificationManager manager=context.getSystemService(NotificationManager.class);if(manager==null)return;
        for(StatusBarNotification notification:manager.getActiveNotifications())if(TAG.equals(notification.getTag()))manager.cancel(TAG,notification.getId());
    }

    // Called only after AtomicFile commit, under the vault lock. No model/user content is shown on the lock screen.
    static void post(Context context,JSONObject nativeState,JSONObject result,String revision) {
        try{
            if(!nativeState.optBoolean("installed")||!nativeState.optBoolean("enabled")||!revision.equals(nativeState.optString("backgroundRevision"))||!allowed(context))return;
            JSONObject background=AdvisorScheduler.object(nativeState,"background");if(!background.optBoolean("enabled"))return;
            JSONObject domain=AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(background,"state"),"aiAdvisor"),"config");
            boolean enabled=AdvisorScheduler.object(domain,"notifications").optBoolean("enabled",false),failed=result.has("errorCode");
            int toolCalls=AdvisorScheduler.array(result,"toolCalls").length();
            if(!AdvisorPolicy.shouldNotify(enabled,failed,result.optString("text"),toolCalls))return;
            if(!result.optString("kind").equals("job")){
                JSONObject autonomy=AdvisorScheduler.object(domain,"autonomy"),window=AdvisorScheduler.object(autonomy,"timeWindow");
                Calendar now=Calendar.getInstance();if(!autonomy.optBoolean("enabled")||!AdvisorPolicy.inWindow(window.optString("start","09:00"),window.optString("end","22:00"),now.get(Calendar.HOUR_OF_DAY)*60+now.get(Calendar.MINUTE)))return;
            }
            NotificationManager manager=context.getSystemService(NotificationManager.class);
            if(Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(new NotificationChannel(CHANNEL,"学习顾问后台结果",NotificationManager.IMPORTANCE_DEFAULT));
            Intent launch=context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());if(launch==null)return;
            launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent intent=PendingIntent.getActivity(context,0,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(context,CHANNEL):new Notification.Builder(context);
            Notification notification=builder.setSmallIcon(context.getApplicationInfo().icon).setContentTitle("知星学习顾问")
                .setContentText(failed?"后台分析未成功，请打开应用检查连接。":toolCalls>0?"有待你批准的顾问提案。":"有新的顾问分析，请打开应用查看。")
                .setContentIntent(intent).setAutoCancel(true).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE).build();
            manager.notify(TAG,1,notification); // One advisor summary notification; never clear another plugin's notifications.
        }catch(RuntimeException ignored){/* OS/channel denial must not discard the committed queue result. */}
    }
}
