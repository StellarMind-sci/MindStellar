package com.mindstellar.study;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** SAF tree access only. No broad external-storage permission or arbitrary URI API. */
@CapacitorPlugin(name="MindStellarDirectory")
public class LocalDirectoryPlugin extends Plugin {
    private static final int MAX_BYTES=32*1024*1024;
    private final ExecutorService work=Executors.newSingleThreadExecutor();
    private final Map<String,Uri> roots=new HashMap<>();
    private SharedPreferences preferences;
    @Override public void load(){preferences=getContext().getSharedPreferences("mindstellar-directory",0);String id=preferences.getString("id",null),uri=preferences.getString("uri",null);if(id!=null&&uri!=null)roots.put(id,Uri.parse(uri));}
    @PluginMethod public void request(PluginCall call){
        String action=call.getString("action","");
        if(action.equals("choose")){
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            startActivityForResult(call,intent,"directoryChosen");return;
        }
        work.execute(()->{try{JSObject result=new JSObject();result.put("data",handle(action,call.getObject("payload",new JSObject())));call.resolve(result);}catch(SecurityException error){call.reject("目录权限已失效，请重新选择目录。","NotAllowedError");}catch(Exception error){call.reject("目录读写失败，请检查可用空间与目录权限后重试。","directory_failed");}});
    }
    @ActivityCallback private void directoryChosen(PluginCall call,ActivityResult result){
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null||result.getData().getData()==null){call.resolve(new JSObject().put("data",org.json.JSONObject.NULL));return;}
        try{
            Uri tree=result.getData().getData();int flags=result.getData().getFlags()&(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if((flags&Intent.FLAG_GRANT_WRITE_URI_PERMISSION)==0)throw new SecurityException();
            getContext().getContentResolver().takePersistableUriPermission(tree,flags);
            String id=UUID.randomUUID().toString();synchronized(roots){roots.put(id,tree);}
            call.resolve(new JSObject().put("data",info(id,tree)));
        }catch(Exception error){call.reject("无法获得目录权限，请重新选择可写目录。","NotAllowedError");}
    }
    private JSObject info(String id,Uri tree){return new JSObject().put("id",id).put("label",DocumentsContract.getTreeDocumentId(tree));}
    private Uri root(String id){Uri tree; synchronized(roots){tree=roots.get(id);}if(tree==null)throw new SecurityException();return tree;}
    private Uri document(Uri tree){return DocumentsContract.buildDocumentUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));}
    private boolean rolling(String name){return "知星数据.json".equals(name)||"知星数据（上一版）.json".equals(name)||"知星数据（暂存）.json".equals(name);}
    private boolean safe(String name){return rolling(name)||name!=null&&name.matches("mindstellar-(index|revision)-[0-9a-z-]+\\.json");}
    private Map<String,Uri> files(Uri tree)throws Exception{
        Map<String,Uri> result=new HashMap<>();Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
        try(Cursor cursor=getContext().getContentResolver().query(children,new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE},null,null,null)){
            if(cursor==null)throw new SecurityException();while(cursor.moveToNext()){String name=cursor.getString(1);if(safe(name)&&!DocumentsContract.Document.MIME_TYPE_DIR.equals(cursor.getString(2))){if(result.containsKey(name))throw new Exception("duplicate names");result.put(name,DocumentsContract.buildDocumentUriUsingTree(tree,cursor.getString(0)));}}
        }return result;
    }
    private Object handle(String action,JSObject payload)throws Exception{
        if(action.equals("status")){String id=preferences.getString("id",null);return id==null?org.json.JSONObject.NULL:info(id,root(id));}
        String id=payload.optString("id","");Uri tree=root(id);
        if(action.equals("use")){files(tree);if(!preferences.edit().putString("id",id).putString("uri",tree.toString()).commit())throw new Exception("config write failed");return info(id,tree);}
        Map<String,Uri> files=files(tree);
        if(action.equals("list")){JSArray result=new JSArray();for(String name:files.keySet())result.put(name);return result;}
        String name=payload.optString("name","");if(!safe(name))throw new SecurityException();Uri file=files.get(name);
        if(action.equals("write")){
            if(file!=null&&!rolling(name))throw new Exception("immutable file exists");String text=payload.getString("text");byte[] bytes=text.getBytes(StandardCharsets.UTF_8);if(bytes.length>MAX_BYTES)throw new Exception("too large");
            if(file==null)file=DocumentsContract.createDocument(getContext().getContentResolver(),document(tree),"application/json",name);
            if(file==null)throw new Exception("create failed");
            try(OutputStream stream=getContext().getContentResolver().openOutputStream(file,"wt")){if(stream==null)throw new Exception("write failed");stream.write(bytes);stream.flush();}return new JSObject().put("written",true);
        }
        if(file==null)throw new Exception("file missing");
        if(action.equals("read")){
            try(InputStream stream=getContext().getContentResolver().openInputStream(file);ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
                if(stream==null)throw new Exception("read failed");byte[] buffer=new byte[8192];int count;while((count=stream.read(buffer))!=-1){if(bytes.size()+count>MAX_BYTES)throw new Exception("too large");bytes.write(buffer,0,count);}return new String(bytes.toByteArray(),StandardCharsets.UTF_8);
            }
        }
        if(action.equals("remove")){if(!DocumentsContract.deleteDocument(getContext().getContentResolver(),file))throw new Exception("delete failed");return new JSObject().put("removed",true);}
        throw new SecurityException();
    }
    @Override protected void handleOnDestroy(){work.shutdown();}
}
