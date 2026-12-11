package com.mindstellar.study;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Only reads a file explicitly selected or shared by the user; never writes app state. */
@CapacitorPlugin(name="MindStellarTimetableFiles")
public class TimetableFilesPlugin extends Plugin {
    private final ExecutorService work=Executors.newSingleThreadExecutor();
    private JSObject pending;
    @Override public void load(){receive(getActivity().getIntent());}
    @Override protected void handleOnNewIntent(Intent intent){receive(intent);}
    @PluginMethod public void takePending(PluginCall call){synchronized(this){call.resolve(new JSObject().put("file",pending==null?org.json.JSONObject.NULL:pending));pending=null;}}
    @PluginMethod public void pick(PluginCall call){
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/json","text/plain","text/html","application/pdf","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.ms-excel","application/octet-stream"});
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{startActivityForResult(call,intent,"chosen");}catch(Exception error){call.reject("无法打开文件选择器，请从文件管理器分享课表到知星。","picker_unavailable");}
    }
    @ActivityCallback private void chosen(PluginCall call,ActivityResult result){
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){call.resolve(new JSObject().put("file",org.json.JSONObject.NULL));return;}
        work.execute(()->{try{call.resolve(new JSObject().put("file",read(result.getData().getData())));}catch(Exception error){call.reject("无法读取课表文件，请选择不超过 20 MB 的 JSON、HTML、PDF 或 Excel 文件。","file_read_failed");}});
    }
    private void receive(Intent intent){
        if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction()))return;
        Uri uri=intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if(uri==null&&intent.getClipData()!=null&&intent.getClipData().getItemCount()>0)uri=intent.getClipData().getItemAt(0).getUri();
        if(uri==null)return;
        final Uri fileUri=uri;
        // Mark this delivered intent so rotating/recreating the activity does not reimport it.
        intent.setAction(Intent.ACTION_MAIN);
        work.execute(()->{JSObject value;try{value=read(fileUri);}catch(Exception error){value=new JSObject().put("error","无法读取分享的课表，请从文件管理器重新分享不超过 20 MB 的课表文件。");}synchronized(this){pending=value;}notifyListeners("pending",new JSObject());});
    }
    private JSObject read(Uri uri)throws Exception{
        if(uri==null||!"content".equals(uri.getScheme()))throw new SecurityException();
        String name="课表",mime=getContext().getContentResolver().getType(uri);
        try(Cursor cursor=getContext().getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(cursor!=null&&cursor.moveToFirst())name=cursor.getString(0);}
        if(name==null||!name.toLowerCase(java.util.Locale.ROOT).matches(".*\\.(json|html?|pdf|xlsx?|csv)$"))throw new IllegalArgumentException();
        try(InputStream stream=getContext().getContentResolver().openInputStream(uri);ByteArrayOutputStream output=new ByteArrayOutputStream()){
            if(stream==null)throw new IllegalArgumentException();byte[] buffer=new byte[8192];int count;
            while((count=stream.read(buffer))!=-1){if(output.size()+count>20*1024*1024)throw new IllegalArgumentException();output.write(buffer,0,count);}
            return new JSObject().put("name",name).put("type",mime==null?"application/octet-stream":mime).put("base64",Base64.encodeToString(output.toByteArray(),Base64.NO_WRAP));
        }
    }
    @Override protected void handleOnDestroy(){work.shutdown();}
}
