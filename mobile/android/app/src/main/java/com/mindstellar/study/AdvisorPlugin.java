package com.mindstellar.study;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** Register AdvisorPlugin.class in MainActivity; JS registerName is MindStellarAdvisor. */
@CapacitorPlugin(name="MindStellarAdvisor",permissions={@Permission(alias="advisorNotifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public class AdvisorPlugin extends Plugin {
    private final ExecutorService requests=Executors.newFixedThreadPool(3);
    private final ExecutorService controls=Executors.newSingleThreadExecutor();
    private final Set<String> ownRequests=ConcurrentHashMap.newKeySet();
    private AdvisorVault vault;
    @Override public void load(){vault=new AdvisorVault(getContext());}

    @PluginMethod public void request(PluginCall call){
        String action=call.getString("action","");
        JSObject payload=call.getObject("payload",new JSObject());
        if(action.equals("requestNotificationPermission")){
            if(Build.VERSION.SDK_INT<33||getPermissionState("advisorNotifications")==PermissionState.GRANTED)permissionResult(call);
            else getActivity().runOnUiThread(()->requestPermissionForAlias("advisorNotifications",call,"permissionResult"));
            return;
        }
        if(action.equals("status")&&payload.has("cancelRequestId"))AdvisorHttp.cancel(payload.optString("cancelRequestId"));
        String id=payload.optString("requestId",UUID.randomUUID().toString());ownRequests.add(id);
        boolean control=action.matches("status|configure|disconnect|uninstall|syncBackground|pollBackground");
        (control?controls:requests).execute(()->{
            try{
                JSONObject result=handle(action,payload,id);
                call.resolve(JSObject.fromJSONObject(result));
            }catch(Exception exception){
                String code=exception instanceof AdvisorHttp.Failure?((AdvisorHttp.Failure)exception).code:exception.getMessage();
                if(code==null||!code.matches("ADVISOR_[A-Z_]+|HTTP_[0-9]{3}"))code="ADVISOR_REQUEST_FAILED";
                // Never pass the exception/cause, HTTP body, endpoint or credential into Capacitor.
                call.reject("Native advisor request failed",code);
            }finally{ownRequests.remove(id);}
        });
    }

    @PermissionCallback private void permissionResult(PluginCall call){
        JSObject result=new JSObject();boolean permission=Build.VERSION.SDK_INT<33||getPermissionState("advisorNotifications")==PermissionState.GRANTED;
        result.put("granted",permission&&AdvisorNotifier.allowed(getContext())).put("permissionGranted",permission).put("notificationsEnabled",AdvisorNotifier.allowed(getContext()));
        call.resolve(result);
    }

    @Override protected void handleOnDestroy(){
        for(String id:ownRequests)AdvisorHttp.cancel(id);
        requests.shutdownNow();controls.shutdownNow();
        // An activity going away is not an uninstall: persisted WorkManager jobs continue.
    }

    private JSONObject status(JSONObject state) throws Exception {
        JSONObject result=new JSONObject().put("available",true).put("installed",state.optBoolean("installed")).put("enabled",state.optBoolean("enabled"))
            .put("configured",state.has("config")).put("connected",state.optBoolean("connected")).put("credentialStored",!state.optString("credential").isEmpty())
            .put("sttCredentialStored",!state.optString("sttCredential").isEmpty()).put("backgroundRunning",state.optBoolean("enabled")&&AdvisorScheduler.object(state,"background").optBoolean("enabled"))
            .put("notificationPermissionGranted",AdvisorNotifier.allowed(getContext())).put("backgroundMode","workmanager-scheduled")
            .put("capabilities",new JSONObject().put("background",true).put("minimumPeriodicMinutes",15).put("exactTiming",false).put("secureStorage","android-keystore-aes-gcm").put("stt","multipart-endpoint"));
        if(state.has("config"))result.put("config",AdvisorVault.publicValue(state.opt("config"),state.optString("credential"),state.optString("sttCredential")));
        return result;
    }
    private static String incoming(Object value,String field) throws Exception {
        if(value==null||value==JSONObject.NULL)return "";
        String result;
        if(value instanceof String)result=field.equals("apiKey")?(String)value:"";
        else if(value instanceof JSONObject){Object item=((JSONObject)value).opt(field);if(item==null||item==JSONObject.NULL)return "";if(!(item instanceof String))throw new AdvisorHttp.Failure("ADVISOR_INVALID_CREDENTIAL");result=(String)item;}
        else throw new AdvisorHttp.Failure("ADVISOR_INVALID_CREDENTIAL");
        if(result.length()>4096||result.indexOf('\r')>=0||result.indexOf('\n')>=0)throw new AdvisorHttp.Failure("ADVISOR_INVALID_CREDENTIAL");
        return result;
    }
    private static boolean same(JSONObject first,JSONObject second,String... fields){if(first==null||second==null)return false;for(String field:fields)if(!first.optString(field).equals(second.optString(field)))return false;return true;}
    private static void clearSensitiveResults(JSONObject saved) throws Exception {saved.put("queue",new JSONArray()).put("snapshots",new JSONObject());}

    private JSONObject configure(JSONObject payload) throws Exception {
        JSONObject input=payload.optJSONObject("config");if(input==null)throw new AdvisorHttp.Failure("ADVISOR_INVALID_CONFIG");
        JSONObject config=AdvisorHttp.normalizeConfig(input);Object credential=payload.opt("credential");
        synchronized(AdvisorScheduler.LOCK){
            JSONObject saved;
            synchronized(AdvisorVault.LOCK){
                saved=vault.read();JSONObject previous=saved.optJSONObject("config");
                boolean sameProvider=same(config,previous,"providerId","baseUrl","protocol","region")&&AdvisorPolicy.sameCredentialDestination(AdvisorHttp.plainObject(config),AdvisorHttp.plainObject(previous));
                String main=AdvisorPolicy.retainCredential(sameProvider,incoming(credential,"apiKey"),saved.optString("credential"));
                boolean sameStt=sameProvider&&same(AdvisorScheduler.object(config,"stt"),AdvisorScheduler.object(previous,"stt"),"endpoint");
                String stt=AdvisorPolicy.retainCredential(sameStt,incoming(credential,"sttApiKey"),saved.optString("sttCredential"));
                AdvisorPolicy.validateEndpoint(config.getString("baseUrl"),config.optBoolean("allowInsecureLocal"),main);
                if(config.has("stt"))AdvisorPolicy.validateEndpoint(config.getJSONObject("stt").getString("endpoint"),config.optBoolean("allowInsecureLocal"),stt);
                if(!AdvisorVault.publicValue(config,main,stt).toString().equals(config.toString()))throw new AdvisorHttp.Failure("ADVISOR_SECRET_IN_CONFIG");
                saved.put("config",config).put("credential",main).put("sttCredential",stt).put("installed",true).put("enabled",true).put("connected",false)
                    .put("epoch",UUID.randomUUID().toString()).put("backgroundRevision",UUID.randomUUID().toString());
                saved.remove("background");saved.remove("scheduleSignature");clearSensitiveResults(saved);vault.write(saved);
            }
            AdvisorHttp.cancelAll();AdvisorScheduler.stop(getContext());
            return status(saved);
        }
    }

    private JSONObject stop(boolean uninstall) throws Exception {
        synchronized(AdvisorScheduler.LOCK){
            synchronized(AdvisorVault.LOCK){
                JSONObject saved=vault.read();saved.remove("credential");saved.remove("sttCredential");saved.remove("background");saved.remove("scheduleSignature");
                saved.put("enabled",false).put("connected",false).put("epoch",UUID.randomUUID().toString()).put("backgroundRevision",UUID.randomUUID().toString());
                clearSensitiveResults(saved);
                if(uninstall){saved.put("installed",false).put("queue",new JSONArray()).put("snapshots",new JSONObject());saved.remove("marks");saved.remove("daily");}
                vault.write(saved);
            }
            AdvisorHttp.cancelAll();AdvisorScheduler.stop(getContext());AdvisorNotifier.cancel(getContext());
        }
        return new JSONObject().put("connected",false).put("uninstalled",uninstall).put("credentialsCleared",true).put("revokedLocally",true).put("remoteRevocation",false);
    }

    private static boolean revoked(JSONObject oldState,JSONObject newState){
        JSONObject previous=AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(oldState,"aiAdvisor"),"config"),"permissions");
        JSONObject next=AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(newState,"aiAdvisor"),"config"),"permissions");
        Iterator<String> keys=previous.keys();while(keys.hasNext()){String key=keys.next();if(previous.optBoolean(key)&&!next.optBoolean(key))return true;}return false;
    }
    private static String canonical(Object value) throws Exception {
        if(value instanceof JSONObject){JSONObject object=(JSONObject)value;java.util.ArrayList<String> keys=new java.util.ArrayList<>();Iterator<String> iterator=object.keys();while(iterator.hasNext())keys.add(iterator.next());java.util.Collections.sort(keys);StringBuilder text=new StringBuilder("{");for(String key:keys)text.append(JSONObject.quote(key)).append(':').append(canonical(object.opt(key))).append(',');return text.append('}').toString();}
        if(value instanceof JSONArray){StringBuilder text=new StringBuilder("[");JSONArray array=(JSONArray)value;for(int i=0;i<array.length();i++)text.append(canonical(array.opt(i))).append(',');return text.append(']').toString();}
        JSONArray scalar=new JSONArray().put(value);String serialized=scalar.toString();return serialized.substring(1,serialized.length()-1);
    }
    private static JSONArray mergePendingEvents(JSONObject previous,JSONArray incoming,JSONObject marks,boolean withdrawn) throws Exception {
        HashSet<String> done=new HashSet<>();Iterator<String> keys=marks.keys();while(keys.hasNext()){String id=keys.next();if(AdvisorScheduler.object(marks,id).optString("status").equals("done"))done.add(id);}
        JSONArray old=withdrawn?new JSONArray():AdvisorScheduler.array(previous,"events");
        return new JSONArray(AdvisorProtocol.mergePendingEvents(AdvisorHttp.plainArray(old),AdvisorHttp.plainArray(incoming),done));
    }

    private JSONObject sync(JSONObject payload) throws Exception {
        synchronized(AdvisorScheduler.LOCK){
            JSONObject saved;boolean replace,withdrawn;
            synchronized(AdvisorVault.LOCK){
                saved=vault.read();if(!saved.optBoolean("installed")||!saved.has("config"))throw new AdvisorHttp.Failure("ADVISOR_NOT_CONFIGURED");
                new AdvisorHttp(vault,new JSONObject(saved.toString()).put("enabled",true),"sync-validation",()->false).assertSameConnection(payload.optJSONObject("config"));
                JSONObject state=payload.optJSONObject("state");if(state==null)throw new AdvisorHttp.Failure("ADVISOR_SNAPSHOT_REQUIRED");
                JSONObject background=new JSONObject().put("enabled",payload.optBoolean("enabled")).put("state",state).put("jobs",AdvisorScheduler.array(payload,"jobs")).put("events",AdvisorScheduler.array(payload,"events")).put("syncedAt",AdvisorWorker.iso(System.currentTimeMillis()));
                AdvisorScheduler.validate(background);
                JSONObject previous=AdvisorScheduler.object(AdvisorScheduler.object(saved,"background"),"state");withdrawn=revoked(previous,state);
                background.put("events",mergePendingEvents(AdvisorScheduler.object(saved,"background"),AdvisorScheduler.array(payload,"events"),AdvisorScheduler.object(saved,"marks"),withdrawn));
                JSONObject domain=AdvisorScheduler.object(AdvisorScheduler.object(state,"aiAdvisor"),"config");
                JSONObject signature=new JSONObject().put("enabled",background.optBoolean("enabled")).put("jobs",background.opt("jobs")).put("permissions",AdvisorScheduler.object(domain,"permissions")).put("capabilities",AdvisorScheduler.array(domain,"capabilities")).put("autonomy",AdvisorScheduler.object(domain,"autonomy")).put("notifications",AdvisorScheduler.object(domain,"notifications"));
                String serialized=canonical(signature);replace=!serialized.equals(saved.optString("scheduleSignature"));
                if(withdrawn||!background.optBoolean("enabled"))clearSensitiveResults(saved);
                if(withdrawn)saved.put("epoch",UUID.randomUUID().toString());
                if(replace)saved.put("backgroundRevision",UUID.randomUUID().toString());
                saved.put("scheduleSignature",serialized).put("background",background);vault.write(saved);
            }
            if(withdrawn||!saved.optBoolean("enabled")){AdvisorHttp.cancelAll();AdvisorNotifier.cancel(getContext());}
            if(!AdvisorScheduler.object(saved,"background").optBoolean("enabled")){AdvisorHttp.cancelBackground();AdvisorNotifier.cancel(getContext());}
            JSONObject domain=AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(saved,"background"),"state"),"aiAdvisor"),"config");
            if(!AdvisorScheduler.object(domain,"notifications").optBoolean("enabled",false))AdvisorNotifier.cancel(getContext());
            AdvisorScheduler.reconcile(getContext(),saved,replace);
            JSONObject autonomy=AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(AdvisorScheduler.object(saved,"background"),"state"),"aiAdvisor").optJSONObject("config"),"autonomy");
            return new JSONObject().put("synced",true).put("backgroundRunning",saved.optBoolean("enabled")&&AdvisorScheduler.object(saved,"background").optBoolean("enabled")).put("backgroundMode","workmanager-scheduled").put("minimumPeriodicMinutes",15).put("effectiveAutonomyIntervalMinutes",AdvisorPolicy.periodicMinutes(autonomy.optLong("intervalMinutes",60))).put("sensitiveResultsCleared",withdrawn||!AdvisorScheduler.object(saved,"background").optBoolean("enabled"));
        }
    }

    private JSONObject poll(JSONObject payload) throws Exception {
        synchronized(AdvisorVault.LOCK){
            JSONObject saved=vault.read();JSONArray queue=AdvisorScheduler.array(saved,"queue"),retained=new JSONArray();JSONObject snapshots=AdvisorScheduler.object(saved,"snapshots");
            if(payload.has("ackIds")){
                JSONArray acknowledged=payload.optJSONArray("ackIds");if(acknowledged==null)throw new AdvisorHttp.Failure("ADVISOR_INVALID_ACK");
                HashSet<String> ids=new HashSet<>();for(int i=0;i<acknowledged.length();i++){Object value=acknowledged.opt(i);if(!(value instanceof String)||((String)value).length()>128)throw new AdvisorHttp.Failure("ADVISOR_INVALID_ACK");ids.add((String)value);}
                for(int i=0;i<queue.length();i++){JSONObject item=queue.getJSONObject(i);if(!ids.contains(item.optString("id")))retained.put(item);}
                HashSet<String> referenced=new HashSet<>();for(int i=0;i<retained.length();i++)referenced.add(retained.getJSONObject(i).optString("snapshotRef"));
                Iterator<String> keys=snapshots.keys();while(keys.hasNext())if(!referenced.contains(keys.next()))keys.remove();
                saved.put("queue",retained).put("snapshots",snapshots);vault.write(saved);queue=retained;
            }
            JSONArray results=new JSONArray();
            for(int i=0;i<Math.min(10,queue.length());i++){JSONObject item=new JSONObject(queue.getJSONObject(i).toString());String reference=item.optString("snapshotRef");item.remove("snapshotRef");if(snapshots.has(reference))item.put("snapshot",snapshots.opt(reference));results.put(AdvisorVault.publicValue(item,saved.optString("credential"),saved.optString("sttCredential")));}
            return new JSONObject().put("results",results).put("pendingCount",queue.length()).put("backgroundRunning",saved.optBoolean("enabled")&&AdvisorScheduler.object(saved,"background").optBoolean("enabled")).put("backgroundMode","workmanager-scheduled");
        }
    }

    private JSONObject handle(String action,JSONObject payload,String id) throws Exception {
        switch(action){
            case "status":return status(vault.read());
            case "configure":return configure(payload);
            case "syncBackground":return sync(payload);
            case "pollBackground":return poll(payload);
            case "disconnect":{
                JSONObject saved=vault.read();if(saved.has("config"))new AdvisorHttp(vault,new JSONObject(saved.toString()).put("enabled",true),"disconnect-validation",()->false).assertSameConnection(payload.optJSONObject("config"));return stop(false);
            }
            case "uninstall":return stop(true);
            default:break;
        }
        JSONObject before=vault.read();AdvisorHttp http=new AdvisorHttp(vault,before,id,()->Thread.currentThread().isInterrupted());http.assertSameConnection(payload.optJSONObject("config"));
        JSONObject result;
        switch(action){
            case "listModels":result=new JSONObject().put("models",http.listModels());break;
            case "testConnection":result=http.testConnection();break;
            case "chat":result=http.chat(payload);break;
            case "usage":result=http.usage();break;
            case "transcribe":result=http.transcribe(payload);break;
            default:throw new AdvisorHttp.Failure("ADVISOR_UNSUPPORTED_ACTION");
        }
        synchronized(AdvisorVault.LOCK){
            http.check();JSONObject current=vault.read();
            if(action.equals("chat")||action.equals("testConnection")){current.put("connected",true);AdvisorWorker.addUsage(current,result.optJSONObject("usage"),System.currentTimeMillis());vault.write(current);}
            return (JSONObject)AdvisorVault.publicValue(result,before.optString("credential"),before.optString("sttCredential"));
        }
    }
}
