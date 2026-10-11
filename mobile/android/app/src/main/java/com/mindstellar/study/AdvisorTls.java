package com.mindstellar.study;

import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Request-scoped IP pinning, not certificate pinning. System TLS still authenticates
 * the original URI hostname. Never hand the TLS delegate a DNS-based TCP route.
 */
public final class AdvisorTls extends SSLSocketFactory implements Closeable {
    /** The network boundary is injectable; production always connects a numeric address. */
    public interface Connector {
        Socket connect(InetAddress address,int port,InetAddress local,int localPort,int timeout) throws IOException;
    }

    private static final Connector DIRECT=(address,port,local,localPort,timeout)->{
        Socket raw=new Socket(Proxy.NO_PROXY);
        try{
            if(local!=null||localPort!=0)raw.bind(new InetSocketAddress(local,localPort));
            raw.connect(new InetSocketAddress(address,port),timeout);
            return raw;
        }catch(IOException|RuntimeException failure){closeQuietly(raw);throw failure;}
    };
    private final SSLSocketFactory delegate;
    private final String tlsHost;
    private final int port,connectTimeout,readTimeout;
    private final InetAddress[] addresses;
    private final Connector connector;
    private final Set<Socket> owned=Collections.newSetFromMap(new ConcurrentHashMap<Socket,Boolean>());
    private volatile boolean closed;

    public AdvisorTls(SSLSocketFactory delegate,String host,int port,InetAddress[] vetted,int connectTimeout,int readTimeout) {
        this(delegate,host,port,vetted,connectTimeout,readTimeout,DIRECT);
    }

    public AdvisorTls(SSLSocketFactory delegate,String host,int port,InetAddress[] vetted,int connectTimeout,int readTimeout,Connector connector) {
        if(delegate==null||connector==null||host==null||host.isEmpty()||port<1||port>65535||connectTimeout<1||readTimeout<1||vetted==null||vetted.length==0)throw new IllegalArgumentException("ADVISOR_INVALID_TLS_ROUTE");
        this.delegate=delegate;this.connector=connector;this.tlsHost=host.replace("[","").replace("]","");
        this.port=port;this.connectTimeout=connectTimeout;this.readTimeout=readTimeout;
        this.addresses=new InetAddress[vetted.length];String[] numeric=new String[vetted.length];
        for(int i=0;i<vetted.length;i++){
            if(vetted[i]==null)throw new IllegalArgumentException("ADVISOR_INVALID_TLS_ROUTE");
            try{
                // Copy address bytes, discarding DNS names and a caller-mutable array.
                addresses[i]=InetAddress.getByAddress(vetted[i].getAddress());
                numeric[i]=addresses[i].getHostAddress();
            }catch(java.net.UnknownHostException impossible){throw new IllegalArgumentException("ADVISOR_INVALID_TLS_ROUTE");}
        }
        AdvisorPolicy.validateResolvedAddresses(tlsHost,numeric);
    }

    /** Keep the connection's normal HostnameVerifier and inherited platform trust factory. */
    public void installOn(HttpsURLConnection connection) throws IOException {
        int requested=connection.getURL().getPort();if(requested<0)requested=443;
        requireHost(connection.getURL().getHost(),requested);
        if(!connection.getURL().getProtocol().equalsIgnoreCase("https"))throw new IOException("ADVISOR_INVALID_TLS_ROUTE");
        connection.setSSLSocketFactory(this);
        connection.setRequestProperty("Connection","close");
        // A fresh factory identity per request also isolates Android's HTTPS pool keys.
    }

    private static String normalized(String host) {
        return host==null?"":host.replace("[","").replace("]","").replaceAll("\\.$","").toLowerCase(Locale.ROOT);
    }
    private void requireHost(String host,int requestedPort) throws IOException {
        if(closed)throw new IOException("ADVISOR_ABORTED");
        if(requestedPort!=port||!normalized(tlsHost).equals(normalized(host)))throw new IOException("ADVISOR_TLS_ROUTE_MISMATCH");
    }
    private void requireAddress(InetAddress address,int requestedPort) throws IOException {
        requireHost(tlsHost,requestedPort);
        for(InetAddress vetted:addresses)if(vetted.equals(address))return;
        throw new IOException("ADVISOR_TLS_ROUTE_MISMATCH");
    }
    private void own(Socket socket) throws IOException {
        if(socket==null)throw new IOException("ADVISOR_INVALID_TLS_SOCKET");
        owned.add(socket);
        if(closed){owned.remove(socket);closeQuietly(socket);throw new IOException("ADVISOR_ABORTED");}
    }
    private Socket pinned(InetAddress local,int localPort) throws IOException {
        requireHost(tlsHost,port);
        if(localPort<0||localPort>65535)throw new IOException("ADVISOR_INVALID_TLS_ROUTE");
        IOException last=null;
        for(InetAddress address:addresses){
            Socket raw=null,tls=null;
            try{
                requireHost(tlsHost,port);
                raw=connector.connect(address,port,local,localPort,connectTimeout);own(raw);
                if(!address.equals(raw.getInetAddress()))throw new IOException("ADVISOR_TLS_ROUTE_MISMATCH");
                raw.setSoTimeout(readTimeout);
                // host is TLS's logical peer/SNI identity, not an address to resolve/connect.
                tls=delegate.createSocket(raw,tlsHost,port,true);
                if(!(tls instanceof SSLSocket))throw new IOException("ADVISOR_INVALID_TLS_SOCKET");
                own(tls);tls.setSoTimeout(readTimeout);return tls;
            }catch(IOException failure){
                last=failure;
                if(tls!=null){owned.remove(tls);closeQuietly(tls);}
                if(raw!=null){owned.remove(raw);closeQuietly(raw);}
                if(closed)throw new IOException("ADVISOR_ABORTED");
            }catch(RuntimeException failure){
                if(tls!=null){owned.remove(tls);closeQuietly(tls);}
                if(raw!=null){owned.remove(raw);closeQuietly(raw);}
                throw new IOException("ADVISOR_TLS_FAILED");
            }
        }
        throw new IOException("ADVISOR_TLS_CONNECT_FAILED",last);
    }

    @Override public Socket createSocket(Socket supplied,String host,int port,boolean autoClose) throws IOException {
        // HttpsURLConnection may already have re-resolved DNS and connected supplied.
        // It is never used for TLS or HTTP bytes, even when autoClose was false.
        if(supplied!=null)supplied.close();
        requireHost(host,port);return pinned(null,0);
    }
    @Override public Socket createSocket(String host,int port) throws IOException {
        requireHost(host,port);return pinned(null,0);
    }
    @Override public Socket createSocket(String host,int port,InetAddress local,int localPort) throws IOException {
        requireHost(host,port);return pinned(local,localPort);
    }
    @Override public Socket createSocket(InetAddress address,int port) throws IOException {
        requireAddress(address,port);return pinned(null,0);
    }
    @Override public Socket createSocket(InetAddress address,int port,InetAddress local,int localPort) throws IOException {
        requireAddress(address,port);return pinned(local,localPort);
    }
    @Override public Socket createSocket() throws IOException {
        // An unconnected SSL socket could subsequently connect to an arbitrary address.
        throw new IOException("ADVISOR_TLS_ROUTE_REQUIRED");
    }
    // This JVM overload is absent from Android SDK36; retain an explicit fail-closed
    // overload without @Override rather than assuming a future Android API exists.
    public Socket createSocket(Socket supplied,InputStream consumed,boolean autoClose) throws IOException {
        if(supplied!=null)supplied.close();
        // Consumed-byte/server-mode wrapping is not an advisor HTTPS client route.
        throw new IOException("ADVISOR_UNSUPPORTED_TLS_SOCKET");
    }
    @Override public String[] getDefaultCipherSuites(){return delegate.getDefaultCipherSuites();}
    @Override public String[] getSupportedCipherSuites(){return delegate.getSupportedCipherSuites();}
    private static void closeQuietly(Socket socket){try{socket.close();}catch(IOException ignored){}}
    @Override public void close(){closed=true;for(Socket socket:owned)closeQuietly(socket);owned.clear();}
}
