package com.mindstellar.study;

import android.content.Context;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/** WorkManager stores only opaque IDs/revisions, never business snapshots or keys. */
final class AdvisorScheduler {
    static final Object LOCK=new Object();
    static final String TAG="MindStellarAdvisor";
    private static final String TICK="MindStellarAdvisor:periodic";
    private static final String NOW="MindStellarAdvisor:sync";

    static long instant(String timestamp) {
        return AdvisorPolicy.instant(timestamp);
    }
    static boolean active(JSONObject job){return job.optBoolean("enabled",true)&&job.optString("status","active").equals("active");}
    static JSONArray array(JSONObject object,String key){JSONArray result=object==null?null:object.optJSONArray(key);return result==null?new JSONArray():result;}
    static JSONObject object(JSONObject parent,String key){JSONObject result=parent==null?null:parent.optJSONObject(key);return result==null?new JSONObject():result;}

    static void validate(JSONObject background) throws Exception {
        AdvisorVault.requireNonSecret(background);
        JSONArray jobs=array(background,"jobs");
        for(int i=0;i<jobs.length();i++){
            JSONObject job=jobs.getJSONObject(i);if(!active(job))continue;
            if(job.optString("id").isEmpty()||job.optString("id").length()>128||job.optString("prompt").isEmpty())throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
            JSONObject schedule=object(job,"schedule");String type=schedule.optString("type");
            if(type.equals("once"))instant(schedule.optString("at"));
            else if(type.equals("daily")||type.equals("weekly")){
                AdvisorPolicy.minuteOfDay(schedule.optString("time"));
                if(type.equals("weekly")){JSONArray days=array(schedule,"weekdays");if(days.length()==0)throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");for(int j=0;j<days.length();j++)if(days.getInt(j)<1||days.getInt(j)>7)throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");}
            }else throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        }
        JSONObject config=object(object(background,"state"),"aiAdvisor").optJSONObject("config");
        JSONObject autonomy=object(config,"autonomy");
        if(autonomy.optBoolean("enabled")){
            AdvisorPolicy.periodicMinutes(autonomy.optLong("intervalMinutes",60));
            JSONObject window=object(autonomy,"timeWindow");String start=window.optString("start","09:00"),end=window.optString("end","22:00");
            AdvisorPolicy.minuteOfDay(start);AdvisorPolicy.minuteOfDay(end);if(start.equals(end))throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
            if(!autonomy.optString("frequency","interval").matches("interval|events|both"))throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
            JSONArray conditions=array(autonomy,"conditions");for(int i=0;i<conditions.length();i++){JSONObject condition=conditions.getJSONObject(i);if(!condition.optString("type").equals("daily-goal-below"))throw new IllegalArgumentException("ADVISOR_INVALID_CONDITION");AdvisorPolicy.minuteOfDay(condition.optString("before"));double threshold=condition.optDouble("thresholdPercent",-1);if(threshold<0||threshold>100)throw new IllegalArgumentException("ADVISOR_INVALID_CONDITION");}
            JSONObject budget=object(autonomy,"budget");for(String key:new String[]{"maxRunsPerDay","maxTokensPerDay"})if(budget.has(key)&&!budget.isNull(key)&&budget.optLong(key,0)<1)throw new IllegalArgumentException("ADVISOR_INVALID_BUDGET");
        }
    }

    static void stop(Context context) throws Exception {
        AdvisorHttp.cancelBackground();
        WorkManager.getInstance(context).cancelAllWorkByTag(TAG).getResult().get(10,TimeUnit.SECONDS);
    }
    static void afterJob(Context context,String revision) {
        Data input=new Data.Builder().putString("revision",revision).build();
        Constraints constraints=new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager.getInstance(context).enqueueUniqueWork(TAG+":job-event",ExistingWorkPolicy.KEEP,
            new OneTimeWorkRequest.Builder(AdvisorWorker.class).setInputData(input).setConstraints(constraints).addTag(TAG).build());
    }

    static void reconcile(Context context,JSONObject state,boolean replace) throws Exception {
        synchronized(LOCK){
            JSONObject background=object(state,"background");
            if(replace||!state.optBoolean("enabled")||!background.optBoolean("enabled"))stop(context);
            if(!state.optBoolean("installed")||!state.optBoolean("enabled")||!background.optBoolean("enabled"))return;
            String revision=state.optString("backgroundRevision");
            Constraints constraints=new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
            JSONArray jobs=array(background,"jobs");boolean periodic=false;
            for(int i=0;i<jobs.length();i++){JSONObject job=jobs.getJSONObject(i);if(!active(job))continue;JSONObject schedule=object(job,"schedule");
                if(schedule.optString("type").equals("once")){
                    if(!job.isNull("lastRunAt")&&job.has("lastRunAt"))continue;
                    Data input=new Data.Builder().putString("revision",revision).putString("jobId",job.getString("id")).build();
                    long delay=Math.max(0,instant(schedule.getString("at"))-System.currentTimeMillis());
                    String name=TAG+":once:"+java.util.UUID.nameUUIDFromBytes(job.getString("id").getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    WorkManager.getInstance(context).enqueueUniqueWork(name,replace?ExistingWorkPolicy.REPLACE:ExistingWorkPolicy.KEEP,new OneTimeWorkRequest.Builder(AdvisorWorker.class).setInputData(input).setConstraints(constraints).setInitialDelay(delay,TimeUnit.MILLISECONDS).addTag(TAG).build());
                }else periodic=true;
            }
            JSONObject autonomy=object(object(object(background,"state"),"aiAdvisor").optJSONObject("config"),"autonomy");
            periodic |= autonomy.optBoolean("enabled");
            Data input=new Data.Builder().putString("revision",revision).build();
            if(periodic){
                WorkManager.getInstance(context).enqueueUniquePeriodicWork(TICK,ExistingPeriodicWorkPolicy.KEEP,new PeriodicWorkRequest.Builder(AdvisorWorker.class,15,TimeUnit.MINUTES).setInputData(input).setConstraints(constraints).addTag(TAG).build());
            }
            // Immediate evaluation after explicit synchronization; recurring runs stay OS-scheduled.
            WorkManager.getInstance(context).enqueueUniqueWork(NOW,ExistingWorkPolicy.KEEP,new OneTimeWorkRequest.Builder(AdvisorWorker.class).setInputData(input).setConstraints(constraints).addTag(TAG).build());
        }
    }
}
