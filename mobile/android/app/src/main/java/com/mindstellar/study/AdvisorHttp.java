package com.mindstellar.study;

import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.BooleanSupplier;
import org.json.JSONArray;
import org.json.JSONObject;

/** Native-only credential use. No WebView evaluation, JS HTTP or credential forwarding. */
final class AdvisorHttp {
    static final class Failure extends Exception {
        final String code;
        Failure(String code){super(code);this.code=code;}
    }
    private static final Object REQUEST_LOCK=new Object();
    private static final ConcurrentHashMap<String,HttpURLConnection> ACTIVE=new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String,AdvisorTls> TLS_ACTIVE=new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String,Long> CANCELLED=new ConcurrentHashMap<>();
    final JSONObject config;
    private final AdvisorVault vault;
    private final String epoch,credential,sttCredential,requestId;
    private final BooleanSupplier stopped;

    AdvisorHttp(AdvisorVault vault,JSONObject state,String id,BooleanSupplier stopped) throws Exception {
        this.vault=vault;this.epoch=state.optString("epoch");
        this.config=state.optJSONObject("config");
        if(!AdvisorPolicy.foregroundAvailable(state.optBoolean("installed"),state.optBoolean("enabled"),config!=null,AdvisorScheduler.object(state,"background").optBoolean("enabled")))throw new Failure("ADVISOR_NOT_CONFIGURED");
        this.credential=state.optString("credential","");this.sttCredential=state.optString("sttCredential","");
        this.requestId=id==null||id.isEmpty()?UUID.randomUUID().toString():id;this.stopped=stopped;
    }

    static void cancel(String id) {
        synchronized(REQUEST_LOCK){
            CANCELLED.put(id,System.currentTimeMillis());
            AdvisorTls tls=TLS_ACTIVE.remove(id);if(tls!=null)tls.close();
            HttpURLConnection connection=ACTIVE.remove(id);if(connection!=null)connection.disconnect();
        }
    }
    static void cancelAll(){
        synchronized(REQUEST_LOCK){for(String id:ACTIVE.keySet())cancel(id);}
    }
    static void cancelBackground(){
        synchronized(REQUEST_LOCK){for(String id:ACTIVE.keySet())if(id.startsWith("background-"))cancel(id);}
    }
    void check() throws Exception {
        if(stopped.getAsBoolean()||CANCELLED.containsKey(requestId))throw new Failure("ADVISOR_ABORTED");
        JSONObject current=vault.read();
        if(!current.optBoolean("installed")||!current.optBoolean("enabled")||!epoch.equals(current.optString("epoch")))throw new Failure("ADVISOR_ABORTED");
    }

    static JSONObject normalizeConfig(JSONObject input) throws Exception {
        AdvisorVault.requireNonSecret(input);
        String provider=input.optString("providerId",input.optString("provider"));
        String official=null,protocol="openai";
        switch(provider){
            case "openai": official="https://api.openai.com/v1";break;
            case "anthropic": official="https://api.anthropic.com/v1";protocol="anthropic";break;
            case "deepseek": official="https://api.deepseek.com";break;
            case "zai": official=input.optString("region","global").equals("cn")?"https://open.bigmodel.cn/api/paas/v4":"https://api.z.ai/api/paas/v4";break;
            case "google": official="https://generativelanguage.googleapis.com/v1beta";protocol="google";break;
            case "openrouter": official="https://openrouter.ai/api/v1";break;
            case "ollama":break;
            case "lmstudio":break;
            case "vllm":break;
            case "custom-openai":protocol=input.optString("protocol","openai");break;
            case "custom-anthropic":protocol="anthropic";break;
            case "custom":protocol=input.optString("protocol","openai");break;
            default:throw new Failure("ADVISOR_UNSUPPORTED_PROVIDER");
        }
        String auth=input.optString("authMode","apiKey");
        if(!auth.equals("apiKey")&&!auth.equals("api-key")&&!auth.equals("local"))throw new Failure("ADVISOR_SUBSCRIPTION_UNAVAILABLE");
        if(provider.equals("zai")&&!input.optString("region","global").matches("global|cn"))throw new Failure("ADVISOR_INVALID_CONFIG");
        String base=input.optString("baseUrl",official==null?"":official).replaceAll("/+$","");
        if(base.isEmpty()){base=provider.equals("ollama")?"http://127.0.0.1:11434/v1":provider.equals("lmstudio")?"http://127.0.0.1:1234/v1":provider.equals("vllm")?"http://127.0.0.1:8000/v1":"";}
        if(official!=null&&!base.equals(official))throw new Failure("ADVISOR_OFFICIAL_ENDPOINT_FIXED");
        if(!protocol.matches("openai|anthropic|google|responses|openai-responses"))throw new Failure("ADVISOR_UNSUPPORTED_PROTOCOL");
        AdvisorPolicy.validateEndpoint(base,input.optBoolean("allowInsecureLocal"),"");
        String model=input.optString("model",input.optString("modelId",input.optString("selectedModelId","")));
        if(model.length()>256||model.matches("(?s).*?[\\r\\n?#\\\\].*"))throw new Failure("ADVISOR_INVALID_MODEL");
        JSONObject result=new JSONObject(AdvisorPolicy.configFields(plainObject(input))).put("providerId",provider).put("protocol",protocol).put("baseUrl",base).put("model",model).put("region",input.optString("region","global")).put("authMode",auth);
        result.put("maxTokens",Math.min(16384,Math.max(1,input.optInt("maxTokens",1024))));
        JSONObject stt=result.optJSONObject("stt");
        if(stt!=null){AdvisorPolicy.validateEndpoint(stt.optString("endpoint"),result.optBoolean("allowInsecureLocal"),"");}
        return result;
    }

    void assertSameConnection(JSONObject requested) throws Exception {
        if(requested==null)return;
        for(String field:new String[]{"providerId","provider","baseUrl","region","protocol"}){
            if(!requested.has(field))continue;
            String actual=field.equals("provider")?config.optString("providerId"):config.optString(field);
            if(!actual.equals(requested.optString(field)))throw new Failure("ADVISOR_CONFIGURE_REQUIRED");
        }
    }

    private JSONObject exchange(String endpoint,String method,byte[] body,String contentType,String secret,String protocol) throws Exception {
        URI uri=new URI(endpoint);
        AdvisorPolicy.validateEndpoint(new URI(uri.getScheme(),null,uri.getHost(),uri.getPort(),uri.getPath(),null,null).toString(),config.optBoolean("allowInsecureLocal"),secret);
        if(secret.indexOf('\r')>=0||secret.indexOf('\n')>=0)throw new Failure("ADVISOR_INVALID_CREDENTIAL");
        java.net.InetAddress[] resolved=java.net.InetAddress.getAllByName(uri.getHost().replace("[","").replace("]",""));
        String[] addresses=new String[resolved.length];for(int i=0;i<resolved.length;i++)addresses[i]=resolved[i].getHostAddress();
        AdvisorPolicy.validateResolvedAddresses(uri.getHost(),addresses);
        HttpURLConnection connection=(HttpURLConnection)uri.toURL().openConnection(java.net.Proxy.NO_PROXY);
        AdvisorTls pinnedTls=null;
        if(connection instanceof javax.net.ssl.HttpsURLConnection){
            javax.net.ssl.HttpsURLConnection https=(javax.net.ssl.HttpsURLConnection)connection;
            int port=uri.getPort()<0?443:uri.getPort();
            pinnedTls=new AdvisorTls(https.getSSLSocketFactory(),uri.getHost(),port,resolved,15000,60000);
            pinnedTls.installOn(https);
        }
        connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(15000);connection.setReadTimeout(60000);
        connection.setUseCaches(false);connection.setRequestMethod(method);connection.setRequestProperty("Accept","application/json");
        if(!secret.isEmpty()){
            if(protocol.equals("anthropic"))connection.setRequestProperty("x-api-key",secret);
            else if(protocol.equals("google"))connection.setRequestProperty("x-goog-api-key",secret);
            else connection.setRequestProperty("Authorization","Bearer "+secret);
        }
        if(protocol.equals("anthropic"))connection.setRequestProperty("anthropic-version","2023-06-01");
        synchronized(REQUEST_LOCK){
            CANCELLED.entrySet().removeIf(entry->System.currentTimeMillis()-entry.getValue()>300000);
            check();ACTIVE.put(requestId,connection);if(pinnedTls!=null)TLS_ACTIVE.put(requestId,pinnedTls);
        }
        try{
            check();
            if(body!=null){connection.setDoOutput(true);connection.setRequestProperty("Content-Type",contentType);connection.setFixedLengthStreamingMode(body.length);
                try(OutputStream output=connection.getOutputStream()){output.write(body);}
            }
            int status=connection.getResponseCode();
            if(status<200||status>=300)throw new Failure("HTTP_"+status);
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            try(InputStream input=connection.getInputStream()){byte[] buffer=new byte[8192];int count;while((count=input.read(buffer))!=-1){if(stopped.getAsBoolean()||CANCELLED.containsKey(requestId))throw new Failure("ADVISOR_ABORTED");if(bytes.size()+count>4*1024*1024)throw new Failure("ADVISOR_RESPONSE_TOO_LARGE");bytes.write(buffer,0,count);}}
            check();
            Object safe=AdvisorVault.publicValue(new JSONObject(bytes.toString("UTF-8")),credential,sttCredential);
            return (JSONObject)safe;
        }finally{
            ACTIVE.remove(requestId,connection);
            AdvisorTls tls=TLS_ACTIVE.remove(requestId);if(tls!=null)tls.close();
            connection.disconnect();
        }
    }
    private JSONObject json(String path,JSONObject body) throws Exception {
        byte[] bytes=body==null?null:AdvisorVault.publicValue(body,credential,sttCredential).toString().getBytes(StandardCharsets.UTF_8);
        if(bytes!=null&&bytes.length>4*1024*1024)throw new Failure("ADVISOR_REQUEST_TOO_LARGE");
        return exchange(config.getString("baseUrl")+path,body==null?"GET":"POST",bytes,"application/json",credential,config.getString("protocol"));
    }

    JSONArray listModels() throws Exception {
        JSONObject response=json("/models",null);
        JSONArray source=response.optJSONArray(config.optString("protocol").equals("google")?"models":"data");
        if(source==null)throw new Failure("ADVISOR_INVALID_RESPONSE");
        JSONArray models=new JSONArray();
        for(int i=0;i<source.length();i++){
            JSONObject row=source.optJSONObject(i);if(row==null)continue;
            String id=row.optString("id",row.optString("name","")).replaceFirst("^models/","");
            if(!id.isEmpty())models.put(new JSONObject().put("id",id).put("name",row.optString("display_name",row.optString("displayName",id))));
        }
        return models;
    }

    JSONObject testConnection() throws Exception {
        try{return new JSONObject().put("connected",true).put("modelCount",listModels().length()).put("source","models");}
        catch(Failure failure){
            if(!(failure.code.equals("HTTP_404")||failure.code.equals("HTTP_405"))||config.optString("model").isEmpty())throw failure;
            JSONObject result=chat(new JSONObject().put("messages",new JSONArray().put(new JSONObject().put("role","user").put("content","Reply OK"))).put("maxTokens",1));
            return new JSONObject().put("connected",true).put("source","minimal-inference").put("usage",result.opt("usage"));
        }
    }

    private static String content(Object value) throws Exception {
        if(value==null||value==JSONObject.NULL)return "";
        if(value instanceof String)return (String)value;
        if(value instanceof JSONArray){StringBuilder text=new StringBuilder();JSONArray array=(JSONArray)value;
            for(int i=0;i<array.length();i++){JSONObject part=array.optJSONObject(i);if(part==null||!part.optString("type").equals("text"))throw new Failure("ADVISOR_UNSUPPORTED_CONTENT");text.append(part.optString("text"));}return text.toString();}
        throw new Failure("ADVISOR_UNSUPPORTED_CONTENT");
    }
    private static JSONObject arguments(Object value) throws Exception {
        if(value instanceof JSONObject)return (JSONObject)value;
        if(value instanceof String)return new JSONObject(((String)value).isEmpty()?"{}":(String)value);
        if(value==null||value==JSONObject.NULL)return new JSONObject();
        throw new Failure("ADVISOR_INVALID_RESPONSE");
    }
    private static JSONObject function(JSONObject tool) {JSONObject nested=tool.optJSONObject("function");return nested==null?tool:nested;}
    private static JSONObject toolCall(String id,String name,Object args) throws Exception {return new JSONObject().put("id",id).put("name",name).put("arguments",arguments(args));}
    private static Object plain(Object value) throws Exception {
        if(value instanceof JSONObject){java.util.Map<String,Object> result=new java.util.LinkedHashMap<>();JSONObject object=(JSONObject)value;Iterator<String> keys=object.keys();while(keys.hasNext()){String key=keys.next();result.put(key,plain(object.opt(key)));}return result;}
        if(value instanceof JSONArray){java.util.List<Object> result=new java.util.ArrayList<>();JSONArray array=(JSONArray)value;for(int i=0;i<array.length();i++)result.add(plain(array.opt(i)));return result;}
        return value==JSONObject.NULL?null:value;
    }
    @SuppressWarnings("unchecked") static java.util.Map<String,Object> plainObject(JSONObject value) throws Exception {
        return value==null?null:(java.util.Map<String,Object>)plain(value);
    }
    @SuppressWarnings("unchecked") static java.util.List<?> plainArray(JSONArray value) throws Exception {return (java.util.List<?>)plain(value);}
    private static JSONArray parsedMessages(JSONArray input) throws Exception {
        JSONArray result=new JSONArray(input.toString());
        for(int i=0;i<result.length();i++){JSONObject message=result.getJSONObject(i);JSONArray previous=message.optJSONArray("tool_calls");if(previous==null)previous=message.optJSONArray("toolCalls");
            if(previous!=null)for(int j=0;j<previous.length();j++){JSONObject fn=function(previous.getJSONObject(j));fn.put("arguments",arguments(fn.opt("arguments")));}}
        return result;
    }

    JSONObject chat(JSONObject payload) throws Exception {
        assertSameConnection(payload.optJSONObject("config"));
        String model=config.optString("model");JSONObject requested=payload.optJSONObject("config");
        if(requested!=null)model=requested.optString("model",requested.optString("modelId",requested.optString("selectedModelId",model)));
        if(model.isEmpty()||model.length()>256||model.matches("(?s).*?[\\r\\n?#\\\\].*"))throw new Failure("ADVISOR_MODEL_REQUIRED");
        JSONArray messages=payload.optJSONArray("messages");if(messages==null||messages.length()==0)throw new Failure("ADVISOR_MESSAGES_REQUIRED");
        AdvisorVault.requireNonSecret(messages);JSONArray tools=payload.optJSONArray("tools");if(tools==null)tools=new JSONArray();AdvisorVault.requireNonSecret(tools);
        String protocol=config.optString("protocol");int maxTokens=Math.min(config.optInt("maxTokens",1024),Math.max(1,payload.optInt("maxTokens",config.optInt("maxTokens",1024))));
        JSONObject body=new JSONObject(AdvisorProtocol.build(protocol,config.optString("providerId"),model,plainArray(parsedMessages(messages)),plainArray(tools),maxTokens));
        String path=protocol.equals("anthropic")?"/messages":protocol.equals("google")?"/models/"+URLEncoder.encode(model.replaceFirst("^models/",""),"UTF-8").replace("+","%20")+":generateContent":protocol.equals("responses")||protocol.equals("openai-responses")?"/responses":"/chat/completions";
        JSONObject response=json(path,body);StringBuilder text=new StringBuilder();JSONArray calls=new JSONArray();
        if(protocol.equals("anthropic")){
            JSONArray parts=response.optJSONArray("content");if(parts==null)throw new Failure("ADVISOR_INVALID_RESPONSE");
            for(int i=0;i<parts.length();i++){JSONObject part=parts.getJSONObject(i);if(part.optString("type").equals("text"))text.append(part.optString("text"));if(part.optString("type").equals("tool_use"))calls.put(toolCall(part.optString("id"),part.optString("name"),part.opt("input")));}
        }else if(protocol.equals("google")){
            JSONArray candidates=response.optJSONArray("candidates");if(candidates==null||candidates.length()==0)throw new Failure("ADVISOR_INVALID_RESPONSE");
            JSONObject first=candidates.getJSONObject(0).optJSONObject("content");JSONArray parts=first==null?null:first.optJSONArray("parts");if(parts==null)throw new Failure("ADVISOR_INVALID_RESPONSE");
            for(int i=0;i<parts.length();i++){JSONObject part=parts.getJSONObject(i);if(!part.optBoolean("thought"))text.append(part.optString("text"));JSONObject call=part.optJSONObject("functionCall");if(call!=null){JSONObject candidate=toolCall(call.optString("id",UUID.randomUUID().toString()),call.optString("name"),call.opt("args"));if(part.opt("thoughtSignature") instanceof String)candidate.put("thoughtSignature",part.opt("thoughtSignature"));calls.put(candidate);}}
        }else if(protocol.equals("responses")||protocol.equals("openai-responses")){
            JSONArray output=response.optJSONArray("output");if(output==null)throw new Failure("ADVISOR_INVALID_RESPONSE");
            for(int i=0;i<output.length();i++){JSONObject row=output.getJSONObject(i);if(row.optString("type").equals("function_call"))calls.put(toolCall(row.optString("call_id",row.optString("id")),row.optString("name"),row.opt("arguments")));JSONArray parts=row.optJSONArray("content");if(parts!=null)for(int j=0;j<parts.length();j++)text.append(parts.getJSONObject(j).optString("text"));}
        }else{
            JSONArray choices=response.optJSONArray("choices");if(choices==null||choices.length()==0)throw new Failure("ADVISOR_INVALID_RESPONSE");
            JSONObject message=choices.getJSONObject(0).getJSONObject("message");text.append(content(message.opt("content")));JSONArray returned=message.optJSONArray("tool_calls");
            if(returned!=null)for(int i=0;i<returned.length();i++){JSONObject call=returned.getJSONObject(i),fn=function(call);calls.put(toolCall(call.optString("id",UUID.randomUUID().toString()),fn.optString("name"),fn.opt("arguments")));}
        }
        check();JSONObject usage=response.optJSONObject(protocol.equals("google")?"usageMetadata":"usage");
        return new JSONObject().put("text",text.toString()).put("toolCalls",calls).put("usage",new JSONObject(AdvisorProtocol.requestUsage(plainObject(usage),config.getString("baseUrl")+path)));
    }

    JSONObject usage() throws Exception {
        String provider=config.optString("providerId"),path=provider.equals("deepseek")?"/user/balance":provider.equals("openrouter")?"/key":"";
        JSONObject raw=path.isEmpty()?new JSONObject():json(path,null);
        return new JSONObject(AdvisorProtocol.accountUsage(provider,config.getString("baseUrl")+path,plainObject(raw)));
    }

    JSONObject transcribe(JSONObject payload) throws Exception {
        assertSameConnection(payload.optJSONObject("config"));
        JSONObject stt=config.optJSONObject("stt"),audio=payload.optJSONObject("audio");
        if(stt==null||audio==null)throw new Failure("ADVISOR_STT_NOT_CONFIGURED");
        String filename=audio.optString("filename"),mime=audio.optString("mimeType"),encoded=audio.optString("data");
        AdvisorPolicy.validateAudioMetadata(filename,mime);
        if(encoded.length()>27962028||!encoded.matches("(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?"))throw new Failure("ADVISOR_INVALID_AUDIO");
        byte[] bytes=Base64.decode(encoded,Base64.NO_WRAP);if(bytes.length<1||bytes.length>20*1024*1024)throw new Failure("ADVISOR_INVALID_AUDIO");
        String boundary="MindStellar-"+UUID.randomUUID();ByteArrayOutputStream body=new ByteArrayOutputStream();
        String model=stt.optString("model");if(model.indexOf('\r')>=0||model.indexOf('\n')>=0)throw new Failure("ADVISOR_INVALID_MODEL");
        body.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n"+model+"\r\n--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\""+filename+"\"\r\nContent-Type: "+mime+"\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        body.write(bytes);body.write(("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.UTF_8));
        JSONObject result=exchange(stt.getString("endpoint"),"POST",body.toByteArray(),"multipart/form-data; boundary="+boundary,sttCredential,"openai");
        if(!(result.opt("text") instanceof String))throw new Failure("ADVISOR_INVALID_RESPONSE");
        return new JSONObject().put("text",result.getString("text"));
    }
}
