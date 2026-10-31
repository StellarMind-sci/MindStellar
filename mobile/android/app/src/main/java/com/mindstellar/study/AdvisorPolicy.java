package com.mindstellar.study;

import java.net.URI;
import java.net.InetAddress;
import java.net.URLEncoder;
import java.text.ParsePosition;
import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.HashSet;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.regex.Pattern;

/** Dependency-free validation shared by foreground HTTP and background workers. */
public final class AdvisorPolicy {
    private AdvisorPolicy() {}
    private static final Pattern SECRET = Pattern.compile("^(key|apikey|sttapikey|usageapikey|token|sessiontoken|accesstoken|refreshtoken|idtoken|credential|credentials|authorization|cookie|cookies|password|clientsecret|secret|secretkey)$");
    private static final Set<String> TOOLS=new HashSet<>(Arrays.asList("information_read","task_create","task_update","timetable_update_course","timetable_update_plan_block","sleep_create","sleep_update","sleep_delete","exercise_create","exercise_update","exercise_delete","keydate_create","keydate_update","keydate_delete","event_create","event_update","event_delete","plugin_install","report_annotate","reminder","jobs_create","jobs_update","jobs_cancel","trigger_config","knowledge_create_card","knowledge_update_card","skill_update_note","skill_tree_read","skill_tree_create","skill_tree_update","skill_tree_delete","skill_tree_restore","skill_domain_read","skill_domain_create","skill_domain_update","skill_domain_delete","skill_domain_restore","skill_node_read","skill_node_create","skill_node_update","skill_node_delete","skill_node_restore","skill_route_read","skill_route_create","skill_route_update","skill_route_delete","skill_route_restore","skill_calibrate","skill_phase_target"));

    public static boolean isSensitiveField(String field) { return field!=null&&SECRET.matcher(field.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]","")).matches(); }
    public static Map<String,Object> configFields(Map<String,?> input) {
        Map<String,Object> result=new LinkedHashMap<>();
        for(String key:input.keySet())if(isSensitiveField(key))throw new IllegalArgumentException("ADVISOR_SECRET_IN_CONFIG");
        for(String key:new String[]{"providerId","baseUrl","protocol","region","authMode","model","maxTokens"}){
            Object value=input.get(key);if(value==null)continue;
            if(key.equals("maxTokens")?!(value instanceof Number):!(value instanceof String))throw new IllegalArgumentException("ADVISOR_INVALID_CONFIG");
            result.put(key,value);
        }
        Object raw=input.get("stt");if(raw!=null){if(!(raw instanceof Map))throw new IllegalArgumentException("ADVISOR_INVALID_CONFIG");Map<?,?> stt=(Map<?,?>)raw;for(Object key:stt.keySet())if(isSensitiveField(String.valueOf(key)))throw new IllegalArgumentException("ADVISOR_SECRET_IN_CONFIG");Map<String,Object> selected=new LinkedHashMap<>();for(String key:new String[]{"endpoint","model"}){Object value=stt.get(key);if(value!=null){if(!(value instanceof String))throw new IllegalArgumentException("ADVISOR_INVALID_CONFIG");selected.put(key,value);}}result.put("stt",selected);}
        return result;
    }
    public static boolean sameCredentialDestination(Map<String,?> first,Map<String,?> second){
        if(first==null||second==null)return false;
        for(String key:new String[]{"providerId","baseUrl","protocol","region"})if(!java.util.Objects.equals(first.get(key),second.get(key)))return false;
        return true;
    }
    public static boolean foregroundAvailable(boolean installed,boolean connectionEnabled,boolean configured,boolean backgroundEnabled){return installed&&connectionEnabled&&configured;}
    public static boolean isKnownTool(String name){return TOOLS.contains(name);}
    public static boolean allowTool(String name,List<?> global,List<?> autonomy,boolean autonomous,Map<String,?> permissions){
        if(!isKnownTool(name)||!global.contains(name)||(autonomous&&!autonomy.contains(name)))return false;
        String category=name.startsWith("task_")?"learning":name.startsWith("timetable_")?"timetable":name.startsWith("sleep_")||name.startsWith("exercise_")?"health":name.startsWith("keydate_")||name.startsWith("event_")?"events":name.startsWith("knowledge_")||name.startsWith("skill_")||name.equals("plugin_install")?"plugins":null;
        return category==null||Boolean.TRUE.equals(permissions.get(category));
    }
    private static String host(String input){return input.toLowerCase(Locale.ROOT).replace("[","").replace("]","").replaceAll("\\.$","");}
    private static boolean loopbackHost(String host){return host.equals("localhost")||host.equals("::1")||host.matches("127\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}");}
    private static boolean forbiddenHost(String host){return host.equals("metadata")||host.equals("instance-data")||host.equals("metadata.google.internal")||host.endsWith(".internal")||host.endsWith(".local")||host.endsWith(".lan")||host.endsWith(".home");}
    private static boolean privateAddress(String address) {
        try{
            if(!address.matches("[0-9a-fA-F:.]+"))throw new IllegalArgumentException("ADVISOR_INVALID_DNS_ANSWER");
            InetAddress parsed=InetAddress.getByName(address);byte[] bytes=parsed.getAddress();
            if(parsed.isAnyLocalAddress()||parsed.isLoopbackAddress()||parsed.isLinkLocalAddress()||parsed.isSiteLocalAddress()||parsed.isMulticastAddress())return true;
            if(bytes.length==4){int a=bytes[0]&255,b=bytes[1]&255;return a==0||a==10||a==127||a==169&&b==254||a==172&&b>=16&&b<=31||a==192&&b==168||a==100&&b>=64&&b<=127||a>=224;}
            return (bytes[0]&254)==252||(bytes[0]&255)==255||bytes[0]==0x20&&bytes[1]==0x01&&(bytes[2]&255)==0x0d&&(bytes[3]&255)==0xb8;
        }catch(java.net.UnknownHostException exception){throw new IllegalArgumentException("ADVISOR_INVALID_DNS_ANSWER");}
    }
    public static void validateResolvedAddresses(String originalHost,String[] addresses){
        String normalized=host(originalHost);if(forbiddenHost(normalized)||addresses==null||addresses.length==0)throw new IllegalArgumentException("ADVISOR_FORBIDDEN_ENDPOINT");
        boolean local=loopbackHost(normalized);
        for(String address:addresses){try{boolean actualLoopback=InetAddress.getByName(address).isLoopbackAddress();if(local?!actualLoopback:privateAddress(address))throw new IllegalArgumentException("ADVISOR_FORBIDDEN_ENDPOINT");}catch(java.net.UnknownHostException exception){throw new IllegalArgumentException("ADVISOR_INVALID_DNS_ANSWER");}}
    }

    public static void validateEndpoint(String endpoint, boolean allowLan, String credential) {
        try {
            URI uri = new URI(endpoint);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (host == null || uri.getUserInfo() != null || uri.getRawQuery() != null || uri.getFragment() != null || uri.getPort() > 65535) throw new IllegalArgumentException("ADVISOR_INVALID_ENDPOINT");
            String normalized=host(host);boolean loopback=loopbackHost(normalized);
            if(forbiddenHost(normalized)||!loopback&&(normalized.contains(":")||normalized.matches("[0-9.]+"))&&privateAddress(normalized))throw new IllegalArgumentException("ADVISOR_FORBIDDEN_ENDPOINT");
            if ("https".equalsIgnoreCase(scheme)) return;
            if (!"http".equalsIgnoreCase(scheme) || (credential != null && !credential.isEmpty()) || !loopback) throw new IllegalArgumentException("ADVISOR_INSECURE_ENDPOINT");
        } catch(java.net.URISyntaxException exception) { throw new IllegalArgumentException("ADVISOR_INVALID_ENDPOINT"); }
    }

    public static long periodicMinutes(long requested) {
        if(requested<=0) throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        return Math.max(15,requested);
    }

    public static int minuteOfDay(String time) {
        if(time==null || !time.matches("\\d{2}:\\d{2}")) throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        int hour=Integer.parseInt(time.substring(0,2)),minute=Integer.parseInt(time.substring(3));
        if(hour>23||minute>59) throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        return hour*60+minute;
    }

    public static boolean inWindow(String start,String end,int now) {
        int first=minuteOfDay(start),last=minuteOfDay(end);
        if(now<0||now>=1440) throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        return first==last || (first<last ? now>=first&&now<last : now>=first||now<last);
    }

    public static void validateAudioMetadata(String filename,String mime) {
        if(filename==null || mime==null || !filename.matches("[A-Za-z0-9_.-]{1,100}") || !mime.matches("audio/[A-Za-z0-9.+-]+(;codecs=[A-Za-z0-9., -]+)?")) throw new IllegalArgumentException("ADVISOR_INVALID_AUDIO");
    }

    public static boolean withinBudget(long maxRuns,long maxTokens,long runs,long tokens) {
        return (maxRuns<0||runs<maxRuns)&&(maxTokens<0||tokens<maxTokens);
    }
    public static boolean goalBelow(double hours,double seconds,double threshold) {
        return Double.isFinite(hours)&&hours>0&&Double.isFinite(seconds)&&seconds>=0&&seconds/(hours*3600)*100<threshold;
    }
    public static String retainCredential(boolean sameDestination,String incoming,String previous) {
        if(incoming!=null&&!incoming.isEmpty())return incoming;
        return sameDestination&&previous!=null?previous:"";
    }
    public static boolean shouldNotify(boolean enabled,boolean failed,String text,int toolCalls) {
        if(!enabled)return false;
        String trimmed=text==null?"":text.trim();
        return failed||toolCalls>0||(!trimmed.isEmpty()&&!trimmed.equals("NO_ACTION"));
    }
    public static boolean shouldQueueResult(boolean failed,String text,int toolCalls){return shouldNotify(true,failed,text,toolCalls);}
    public static long instant(String timestamp) {
        if(timestamp==null||!timestamp.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,9})?(Z|[+-]\\d{2}:\\d{2})"))throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        boolean fractional=timestamp.charAt(19)=='.';
        if(fractional){int end=20;while(end<timestamp.length()&&Character.isDigit(timestamp.charAt(end)))end++;String millis=(timestamp.substring(20,end)+"000").substring(0,3);timestamp=timestamp.substring(0,20)+millis+timestamp.substring(end);}
        SimpleDateFormat format=new SimpleDateFormat(fractional?"yyyy-MM-dd'T'HH:mm:ss.SSSXXX":"yyyy-MM-dd'T'HH:mm:ssXXX",Locale.US);format.setLenient(false);
        ParsePosition position=new ParsePosition(0);java.util.Date value=format.parse(timestamp,position);
        if(value==null||position.getIndex()!=timestamp.length())throw new IllegalArgumentException("ADVISOR_INVALID_SCHEDULE");
        return value.getTime();
    }
    public static String redact(String text,String... secrets) {
        for(String secret:secrets)if(secret!=null&&!secret.isEmpty()){
            text=text.replace(secret,"[redacted]");
            try{String encoded=URLEncoder.encode(secret,"UTF-8");text=text.replace(encoded,"[redacted]").replace(encoded.replace("+","%20"),"[redacted]");}catch(java.io.UnsupportedEncodingException impossible){throw new AssertionError(impossible);}
        }
        return text;
    }
}
