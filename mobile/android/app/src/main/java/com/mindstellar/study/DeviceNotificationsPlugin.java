package com.mindstellar.study;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="MindStellarDeviceNotifications")
public class DeviceNotificationsPlugin extends Plugin {
    private static final String CHANNEL="mindstellar-reminders";
    private NotificationManager manager(){return getContext().getSystemService(NotificationManager.class);}
    private void createChannel(){
        if(Build.VERSION.SDK_INT>=26){
            NotificationChannel channel=new NotificationChannel(CHANNEL,"学习提醒",NotificationManager.IMPORTANCE_DEFAULT);
            channel.setSound(null,null);channel.enableVibration(false);
            manager().createNotificationChannel(channel);
        }
    }
    @PluginMethod public void status(PluginCall call){
        boolean enabled=AdvisorNotifier.allowed(getContext());
        call.resolve(new JSObject().put("state",enabled?"granted":"denied"));
    }
    @PluginMethod public void open(PluginCall call){
        try{
            createChannel();
            Intent intent=Build.VERSION.SDK_INT>=26?new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getContext().getPackageName()):new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.fromParts("package",getContext().getPackageName(),null));
            getActivity().startActivity(intent);call.resolve();
        }catch(RuntimeException e){call.reject("系统设置无法打开");}
    }
    @PluginMethod public void micStatus(PluginCall call){
        boolean granted=getContext().checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)==android.content.pm.PackageManager.PERMISSION_GRANTED;
        call.resolve(new JSObject().put("state",granted?"granted":"denied"));
    }
    @PluginMethod public void appSettings(PluginCall call){
        try{getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.fromParts("package",getContext().getPackageName(),null)));call.resolve();}
        catch(RuntimeException e){call.reject("系统设置无法打开");}
    }
    @PluginMethod public void show(PluginCall call){
        String title=call.getString("title","学习提醒");
        try{
            if(!AdvisorNotifier.allowed(getContext())){call.resolve(new JSObject().put("shown",false));return;}
            createChannel();
            if(Build.VERSION.SDK_INT>=26&&manager().getNotificationChannel(CHANNEL).getImportance()==NotificationManager.IMPORTANCE_NONE){call.resolve(new JSObject().put("shown",false));return;}
            Intent open=new Intent(getContext(),MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(getContext(),CHANNEL):new Notification.Builder(getContext());
            b.setSmallIcon(getContext().getApplicationInfo().icon).setContentTitle(title.substring(0,Math.min(120,title.length()))).setContentText("打开知星查看提醒")
                .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).setContentIntent(PendingIntent.getActivity(getContext(),4,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
            manager().notify("study-reminder",1,b.build());call.resolve(new JSObject().put("shown",true));
        }catch(RuntimeException e){call.resolve(new JSObject().put("shown",false));}
    }
}
