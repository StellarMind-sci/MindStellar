package com.mindstellar.study;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Iterator;
import java.util.UUID;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import org.json.JSONArray;
import org.json.JSONObject;

/** All native advisor data is encrypted and excluded from Android backup by location. */
final class AdvisorVault {
    static final Object LOCK=new Object();
    private static final String ALIAS="MindStellarAdvisor.AES.v1";
    private final AtomicFile file;
    AdvisorVault(Context context){file=new AtomicFile(new File(context.getNoBackupFilesDir(),"mindstellar-advisor.v1"));}

    private SecretKey key(boolean create) throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        if(store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS,null);
        if(!create) throw new IllegalStateException("ADVISOR_VAULT_UNAVAILABLE");
        KeyGenerator generator=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true).build());
        return generator.generateKey();
    }

    JSONObject read() throws Exception {
        synchronized(LOCK){
            if(!file.getBaseFile().exists() && !new File(file.getBaseFile().getPath()+".bak").exists())
                return new JSONObject().put("installed",false).put("enabled",false).put("epoch",UUID.randomUUID().toString()).put("queue",new JSONArray());
            if(file.getBaseFile().length()>8*1024*1024) throw new IllegalStateException("ADVISOR_VAULT_TOO_LARGE");
            return new JSONObject(new String(AdvisorCrypto.decrypt(key(false),file.readFully()),StandardCharsets.UTF_8));
        }
    }

    void write(JSONObject data) throws Exception {
        synchronized(LOCK){
            byte[] plaintext=data.toString().getBytes(StandardCharsets.UTF_8);
            if(plaintext.length>8*1024*1024)throw new IllegalArgumentException("ADVISOR_VAULT_TOO_LARGE");
            byte[] encrypted=AdvisorCrypto.encrypt(key(true),plaintext);
            FileOutputStream stream=null;
            try{stream=file.startWrite();stream.write(encrypted);file.finishWrite(stream);}
            catch(Exception exception){if(stream!=null)file.failWrite(stream);throw exception;}
            finally{java.util.Arrays.fill(plaintext,(byte)0);}
        }
    }

    static void requireNonSecret(Object value) throws Exception {
        if(value instanceof JSONObject){
            JSONObject object=(JSONObject)value;Iterator<String> keys=object.keys();
            while(keys.hasNext()){String key=keys.next();if(AdvisorPolicy.isSensitiveField(key))throw new IllegalArgumentException("ADVISOR_SECRET_IN_CONFIG");requireNonSecret(object.opt(key));}
        } else if(value instanceof JSONArray){JSONArray array=(JSONArray)value;for(int i=0;i<array.length();i++)requireNonSecret(array.opt(i));}
    }

    static Object publicValue(Object value,String... secrets) throws Exception {
        if(value instanceof JSONObject){JSONObject result=new JSONObject(),object=(JSONObject)value;Iterator<String> keys=object.keys();
            while(keys.hasNext()){String key=keys.next();if(!AdvisorPolicy.isSensitiveField(key))result.put(key,publicValue(object.opt(key),secrets));}return result;
        }
        if(value instanceof JSONArray){JSONArray result=new JSONArray(),array=(JSONArray)value;for(int i=0;i<array.length();i++)result.put(publicValue(array.opt(i),secrets));return result;}
        if(value instanceof String){java.util.ArrayList<String> variants=new java.util.ArrayList<>();for(String secret:secrets)if(secret!=null&&!secret.isEmpty()){variants.add(secret);byte[] bytes=secret.getBytes(StandardCharsets.UTF_8);variants.add(android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP));variants.add(android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP|android.util.Base64.URL_SAFE|android.util.Base64.NO_PADDING));}return AdvisorPolicy.redact((String)value,variants.toArray(new String[0]));}
        return value;
    }
}
