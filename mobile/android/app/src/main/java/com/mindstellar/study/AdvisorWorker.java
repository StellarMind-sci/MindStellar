package com.mindstellar.study;

import android.content.Context;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/** Reads encrypted snapshots; emits analysis/tool-call candidates, never business edits. */
public class AdvisorWorker extends Worker {
    private static final Object RUN_LOCK=new Object();
    private static final long LEASE_MS=15*60*1000;
    private volatile String requestId;
    public AdvisorWorker(Context context,WorkerParameters parameters){super(context,parameters);}
    @Override public void onStopped(){super.onStopped();String id=requestId;if(id!=null)AdvisorHttp.cancel(id);}
    static String iso(long instant){SimpleDateFormat format=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.US);format.setTimeZone(TimeZone.getTimeZone("UTC"));return format.format(new Date(instant));}
    static String day(long instant){return new SimpleDateFormat("yyyy-MM-dd",Locale.US).format(new Date(instant));}
    private static long time(Object value){try{return value instanceof Number?((Number)value).longValue():AdvisorScheduler.instant(String.valueOf(value));}catch(Exception ignored){return 0;}}
    private static JSONObject obj(JSONObject parent,String key){return AdvisorScheduler.object(parent,key);}
    private static JSONArray arr(JSONObject parent,String key){return AdvisorScheduler.array(parent,key);}
    private static boolean contains(JSONArray array,String value){for(int i=0;i<array.length();i++)if(value.equals(array.optString(i)))return true;return false;}
    private static boolean seen(JSONObject marks,String id,long now){JSONObject mark=marks.optJSONObject(id);return mark!=null&&(mark.optString("status").equals("done")||now-mark.optLong("at")<LEASE_MS);}
    private static JSONObject plan(String id,String kind,String prompt,String jobId) throws Exception {return new JSONObject().put("id",id).put("kind",kind).put("prompt",prompt).put("jobId",jobId==null?JSONObject.NULL:jobId);}

    private static JSONArray plans(JSONObject nativeState,String targetJob,long now) throws Exception {
        JSONObject background=obj(nativeState,"background"),state=obj(background,"state"),advisor=obj(state,"aiAdvisor"),config=obj(advisor,"config"),marks=obj(nativeState,"marks");
        JSONArray result=new JSONArray(),jobs=arr(background,"jobs"),activity=arr(advisor,"activity");
        String today=day(now);Calendar clock=Calendar.getInstance();clock.setTimeInMillis(now);
        int minute=clock.get(Calendar.HOUR_OF_DAY)*60+clock.get(Calendar.MINUTE),weekday=(clock.get(Calendar.DAY_OF_WEEK)+5)%7+1;
        for(int i=0;i<activity.length();i++){JSONObject row=activity.optJSONObject(i);if(row==null)continue;String id=row.optString("triggerId",row.optString("key",row.optString("id")));if(!id.isEmpty())marks.put(id,new JSONObject().put("status","done"));}
        for(int i=0;i<jobs.length();i++){
            JSONObject job=jobs.optJSONObject(i);if(job==null||!AdvisorScheduler.active(job)||(!targetJob.isEmpty()&&!targetJob.equals(job.optString("id"))))continue;
            JSONObject schedule=obj(job,"schedule");String type=schedule.optString("type"),id="";long last=time(job.opt("lastRunAt"));
            if(type.equals("once")){
                long due=AdvisorScheduler.instant(schedule.optString("at"));if(now<due||last>0)continue;
                id="job:"+job.optString("id")+":once:"+iso(due);
            }else{
                if(minute<AdvisorPolicy.minuteOfDay(schedule.optString("time"))||(last>0&&day(last).equals(today)))continue;
                if(type.equals("weekly")&&!contains(arr(schedule,"weekdays"),String.valueOf(weekday)))continue;
                id="job:"+job.optString("id")+":"+today;
            }
            if(!seen(marks,id,now))result.put(plan(id,"job",job.optString("prompt"),job.optString("id")));
        }
        if(!targetJob.isEmpty())return result;
        JSONObject autonomy=obj(config,"autonomy");if(!autonomy.optBoolean("enabled"))return result;
        JSONArray allowed=arr(autonomy,"capabilities"),capabilities=arr(config,"capabilities");boolean any=false;
        for(int i=0;i<allowed.length();i++)any |= AdvisorPolicy.allowTool(allowed.optString(i),AdvisorHttp.plainArray(capabilities),AdvisorHttp.plainArray(allowed),true,AdvisorHttp.plainObject(obj(config,"permissions")));if(!any)return result;
        JSONObject window=obj(autonomy,"timeWindow");
        if(!AdvisorPolicy.inWindow(window.optString("start","09:00"),window.optString("end","22:00"),minute))return result;
        JSONObject nativeDay=obj(obj(nativeState,"daily"),today),externalDay=obj(obj(obj(advisor,"usage"),"daily"),today),budget=obj(autonomy,"budget");
        long runs=nativeDay.optLong("autonomyRuns"),tokens=Math.max(nativeDay.optLong("totalTokens"),externalDay.optLong("totalTokens")),last=nativeDay.optLong("lastAutoAt");
        long externalRuns=0;
        for(int i=0;i<activity.length();i++){JSONObject row=activity.optJSONObject(i);if(row==null||!row.optString("type").equals("trigger")||row.optString("kind").equals("job")||(!row.isNull("jobId")&&row.has("jobId")))continue;long at=time(row.opt("createdAt"));last=Math.max(last,at);if(at>0&&day(at).equals(today))externalRuns++;}
        runs=Math.max(runs,externalRuns);
        long maxRuns=budget.isNull("maxRunsPerDay")?-1:budget.optLong("maxRunsPerDay",-1),maxTokens=budget.isNull("maxTokensPerDay")?-1:budget.optLong("maxTokensPerDay",-1);
        if(!AdvisorPolicy.withinBudget(maxRuns,maxTokens,runs,tokens))return result;
        long remaining=maxRuns<0?Long.MAX_VALUE:maxRuns-runs;
        String frequency=autonomy.optString("frequency","interval");
        if(frequency.equals("events")||frequency.equals("both")){
            JSONArray events=arr(background,"events"),eventTypes=arr(autonomy,"events");
            for(int i=0;i<events.length()&&remaining>0;i++){JSONObject event=events.optJSONObject(i);if(event==null||!contains(eventTypes,event.optString("type")))continue;
                Object eventAt=event.has("createdAt")?event.opt("createdAt"):event.opt("at");long at=time(eventAt);if(eventAt!=null&&eventAt!=JSONObject.NULL&&(at<=0||at>now))continue;
                String eventId=event.optString("id",eventAt==null?"":String.valueOf(eventAt));if(eventId.isEmpty())continue;
                String id="event:"+event.optString("type")+":"+eventId;if(!seen(marks,id,now)){result.put(plan(id,"event","响应事件 "+event.optString("type")+"；只分析获准信息，返回技能结构操作供宿主校验应用；校准及已有积累的目标修改须用户确认。后台只分析，不宣称已应用。",null));remaining--;}
            }
        }
        if(obj(config,"permissions").optBoolean("learning")){
            JSONArray conditions=arr(autonomy,"conditions"),sessions=arr(state,"sessions");double seconds=0;
            for(int i=0;i<sessions.length();i++){JSONObject session=sessions.optJSONObject(i);if(session==null)continue;String mode=session.optString("mode");long start=time(session.opt("startAt"));if((mode.startsWith("focus")||mode.equals("custom"))&&start>0&&day(start).equals(today))seconds+=Math.max(0,session.optDouble("durationSec",0));}
            double goal=obj(state,"goals").optDouble("dailyHours",0);
            for(int i=0;i<conditions.length()&&remaining>0;i++){JSONObject condition=conditions.getJSONObject(i);
                if(!condition.optString("type").equals("daily-goal-below")||minute>=AdvisorPolicy.minuteOfDay(condition.optString("before")))continue;
                double threshold=condition.optDouble("thresholdPercent",0);String id="condition:"+today+":"+i+":"+condition.optString("thresholdPercent")+":"+condition.optString("before");
                if(AdvisorPolicy.goalBelow(goal,seconds,threshold)&&!seen(marks,id,now)){result.put(plan(id,"condition","今日学习时长低于日目标 "+threshold+"%；提供支持，返回技能结构操作供宿主校验应用；校准及已有积累的目标修改须用户确认。后台只分析，不宣称已应用。",null));remaining--;}
            }
        }
        long requested=autonomy.optLong("intervalMinutes",60),interval=AdvisorPolicy.periodicMinutes(requested)*60000;
        if(remaining>0&&(frequency.equals("interval")||frequency.equals("both"))&&(last==0||now-last>=interval)){
            String id="interval:"+requested+":"+(now/(requested*60000));
            if(!seen(marks,id,now))result.put(plan(id,"interval","按自主行动设置检查获准信息；没有可行动变化时保持安静，返回技能结构操作供宿主校验应用；校准及已有积累的目标修改须用户确认。后台只分析，不宣称已应用。",null));
        }
        return result;
    }

    static void addUsage(JSONObject nativeState,JSONObject usage,long now) throws Exception {
        if(usage==null||!usage.optString("status").equals("available"))return;
        JSONObject daily=obj(nativeState,"daily"),record=obj(daily,day(now));
        record.put("totalTokens",record.optLong("totalTokens")+usage.optLong("totalTokens"));daily.put(day(now),record);nativeState.put("daily",daily);
    }
    private boolean current(JSONObject state,String revision){return !isStopped()&&state.optBoolean("installed")&&state.optBoolean("enabled")&&obj(state,"background").optBoolean("enabled")&&revision.equals(state.optString("backgroundRevision"));}

    @Override public Result doWork(){
        synchronized(RUN_LOCK){
            AdvisorVault vault=new AdvisorVault(getApplicationContext());
            try{
                String revision=getInputData().getString("revision"),target=getInputData().getString("jobId");if(revision==null)return Result.success();if(target==null)target="";
                JSONObject captured=vault.read();if(!current(captured,revision))return Result.success();
                JSONObject sourceState=obj(obj(captured,"background"),"state");
                JSONArray pending=plans(captured,target,System.currentTimeMillis());long started=System.currentTimeMillis();String snapshotId=UUID.randomUUID().toString();
                // A once job interrupted after reserving its trigger must retry until the lease expires, not be marked successful.
                if(pending.length()==0&&!target.isEmpty()){
                    JSONObject marks=obj(captured,"marks");java.util.Iterator<String> keys=marks.keys();
                    while(keys.hasNext()){String key=keys.next();JSONObject mark=marks.optJSONObject(key);if(key.startsWith("job:"+target+":once:")&&mark!=null&&mark.optString("status").equals("claimed"))return Result.retry();}
                }
                for(int i=0;i<pending.length();i++){
                    if(System.currentTimeMillis()-started>8*60*1000)return Result.retry();
                    JSONObject plan=pending.getJSONObject(i);String id=plan.getString("id"),kind=plan.getString("kind");boolean autonomous=!kind.equals("job");
                    JSONObject live;long remainingTokens=Long.MAX_VALUE;
                    synchronized(AdvisorVault.LOCK){
                        live=vault.read();if(!current(live,revision))return Result.success();
                        if(arr(live,"queue").length()>=100)return Result.retry();
                        JSONObject marks=obj(live,"marks");if(seen(marks,id,System.currentTimeMillis()))continue;
                        JSONObject domainConfig=obj(obj(sourceState,"aiAdvisor"),"config"),autonomy=obj(domainConfig,"autonomy"),budget=obj(autonomy,"budget");
                        JSONObject daily=obj(live,"daily"),today=obj(daily,day(System.currentTimeMillis()));
                        if(autonomous){long externalTokens=obj(obj(obj(obj(sourceState,"aiAdvisor"),"usage"),"daily"),day(System.currentTimeMillis())).optLong("totalTokens");
                            long tokens=Math.max(today.optLong("totalTokens"),externalTokens),maxRuns=budget.isNull("maxRunsPerDay")?-1:budget.optLong("maxRunsPerDay",-1),maxTokens=budget.isNull("maxTokensPerDay")?-1:budget.optLong("maxTokensPerDay",-1);
                            if(!AdvisorPolicy.withinBudget(maxRuns,maxTokens,today.optLong("autonomyRuns"),tokens))continue;
                            if(maxTokens>=0)remainingTokens=maxTokens-tokens;
                            today.put("autonomyRuns",today.optLong("autonomyRuns")+1).put("lastAutoAt",System.currentTimeMillis());daily.put(day(System.currentTimeMillis()),today);live.put("daily",daily);
                        }
                        marks.put(id,new JSONObject().put("status","claimed").put("at",System.currentTimeMillis()));live.put("marks",marks);vault.write(live);
                    }
                    JSONObject domainConfig=obj(obj(sourceState,"aiAdvisor"),"config");
                    JSONArray tools=arr(sourceState,"__advisorNativeTools");
                    JSONArray allowed=arr(obj(domainConfig,"autonomy"),"capabilities"),filtered=new JSONArray();
                    for(int j=0;j<tools.length();j++){JSONObject tool=tools.getJSONObject(j),fn=obj(tool,"function");if(AdvisorPolicy.allowTool(fn.optString("name"),AdvisorHttp.plainArray(arr(domainConfig,"capabilities")),AdvisorHttp.plainArray(allowed),autonomous,AdvisorHttp.plainObject(obj(domainConfig,"permissions"))))filtered.put(tool);}tools=filtered;
                    JSONArray messages=new JSONArray(AdvisorProtocol.backgroundMessages(AdvisorHttp.plainObject(domainConfig),AdvisorHttp.plainArray(arr(obj(sourceState,"aiAdvisor"),"messages")),plan.optString("prompt"),obj(sourceState,"__advisorNativeContext").toString()));
                    JSONObject response;requestId="background-"+UUID.randomUUID();
                    try{
                        JSONObject payload=new JSONObject().put("messages",messages).put("tools",tools).put("maxTokens",Math.min(16384,remainingTokens));
                        String model=domainConfig.optString("model");if(!model.isEmpty())payload.put("config",new JSONObject().put("model",model));
                        response=new AdvisorHttp(vault,live,requestId,this::isStopped).chat(payload);
                    }catch(Exception exception){
                        if(isStopped()||exception instanceof AdvisorHttp.Failure&&((AdvisorHttp.Failure)exception).code.equals("ADVISOR_ABORTED"))return Result.success();
                        String code=exception instanceof AdvisorHttp.Failure?((AdvisorHttp.Failure)exception).code:"ADVISOR_BACKGROUND_FAILED";
                        response=new JSONObject(AdvisorProtocol.failureResult(code));
                    }finally{requestId=null;}
                    synchronized(AdvisorVault.LOCK){
                        JSONObject latest=vault.read();if(!current(latest,revision))return Result.success();
                        long now=System.currentTimeMillis();JSONObject marks=obj(latest,"marks");marks.put(id,new JSONObject().put("status","done").put("at",now));latest.put("marks",marks);
                        boolean enqueue=AdvisorPolicy.shouldQueueResult(response.has("error"),response.optString("text"),arr(response,"toolCalls").length());
                        JSONObject result=new JSONObject(response.toString()).put("id",UUID.randomUUID().toString()).put("triggerId",id).put("kind",kind).put("jobId",plan.opt("jobId")).put("createdAt",iso(now)).put("requiresApproval",true);
                        if(kind.equals("job")){JSONObject background=obj(latest,"background");JSONArray jobs=arr(background,"jobs");for(int j=0;j<jobs.length();j++){JSONObject job=jobs.optJSONObject(j);if(job!=null&&job.optString("id").equals(plan.optString("jobId")))job.put("lastRunAt",iso(now));}latest.put("background",background);}
                        java.util.Map<String,Object> event=AdvisorProtocol.jobExecutedEvent(kind,id,iso(now));
                        if(event!=null){JSONObject background=obj(latest,"background");JSONArray events=arr(background,"events");boolean exists=false;for(int j=0;j<events.length();j++)exists|=String.valueOf(event.get("id")).equals(events.optJSONObject(j)==null?"":events.getJSONObject(j).optString("id"));if(!exists)events.put(new JSONObject(event));background.put("events",events);latest.put("background",background);}
                        else if(kind.equals("event")){JSONObject background=obj(latest,"background");JSONArray events=arr(background,"events"),retained=new JSONArray();for(int j=0;j<events.length();j++){JSONObject prior=events.optJSONObject(j);if(prior==null||!id.equals(AdvisorProtocol.eventTriggerId(AdvisorHttp.plainObject(prior))))retained.put(events.opt(j));}background.put("events",retained);latest.put("background",background);}
                        if(enqueue){JSONObject snapshots=obj(latest,"snapshots");snapshots.put(snapshotId,AdvisorVault.publicValue(sourceState,latest.optString("credential"),latest.optString("sttCredential")));latest.put("snapshots",snapshots);result.put("snapshotRef",snapshotId);JSONArray queue=arr(latest,"queue");queue.put(result);latest.put("queue",queue);}
                        addUsage(latest,response.optJSONObject("usage"),now);vault.write(latest);
                        if(enqueue)AdvisorNotifier.post(getApplicationContext(),latest,result,revision);
                    }
                    if(kind.equals("job"))AdvisorScheduler.afterJob(getApplicationContext(),revision);
                }
                return Result.success();
            }catch(Exception exception){return getRunAttemptCount()<3?Result.retry():Result.failure();}
        }
    }
}
