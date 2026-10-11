package com.mindstellar.study;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Versioned authenticated envelope. The caller supplies a non-exportable Keystore key. */
public final class AdvisorCrypto {
    private AdvisorCrypto() {}
    private static final byte[] AAD = "MindStellarAdvisor:v1".getBytes(StandardCharsets.UTF_8);
    public static byte[] encrypt(SecretKey key,byte[] plaintext) throws GeneralSecurityException {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key);
        cipher.updateAAD(AAD);
        byte[] iv=cipher.getIV(),encrypted=cipher.doFinal(plaintext);
        return ByteBuffer.allocate(2+iv.length+encrypted.length).put((byte)1).put((byte)iv.length).put(iv).put(encrypted).array();
    }
    public static byte[] decrypt(SecretKey key,byte[] envelope) throws GeneralSecurityException {
        if(envelope.length<30 || envelope[0]!=1 || envelope[1]!=12) throw new GeneralSecurityException("ADVISOR_INVALID_VAULT");
        ByteBuffer buffer=ByteBuffer.wrap(envelope);buffer.position(2);
        byte[] iv=new byte[12];buffer.get(iv);byte[] encrypted=new byte[buffer.remaining()];buffer.get(encrypted);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,iv));cipher.updateAAD(AAD);
        return cipher.doFinal(encrypted);
    }
}
