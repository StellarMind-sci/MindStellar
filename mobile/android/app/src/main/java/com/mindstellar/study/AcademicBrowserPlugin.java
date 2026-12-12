package com.mindstellar.study;

import android.app.AlertDialog;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.net.Uri;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import org.json.JSONTokener;
import java.io.InputStream;
import java.util.Scanner;
import java.util.UUID;

@CapacitorPlugin(name="MindStellarAcademicBrowser")
public class AcademicBrowserPlugin extends Plugin {
    private Dialog dialog;

    private static boolean website(String value){
        if(value==null)return false;
        Uri uri=Uri.parse(value);
        return ("https".equals(uri.getScheme())||"http".equals(uri.getScheme()))
            &&uri.getHost()!=null&&uri.getUserInfo()==null;
    }
    @PluginMethod public void open(PluginCall call){
        String url=call.getString("url","");
        if(!website(url)){call.reject("请填写学校教务网址。");return;}
        getActivity().runOnUiThread(()->{
            if(dialog!=null){call.reject("请先关闭已打开的教务页面。");return;}
            new SchoolPage(call).open(url);
        });
    }
    private final class SchoolPage {
        final PluginCall call;
        final WebView page=new WebView(getActivity());
        final TextView address=new TextView(getActivity());
        final Button read=new Button(getActivity());
        int revision;
        boolean delivered,failed;
        SchoolPage(PluginCall call){this.call=call;}
        void open(String url){
            dialog=new Dialog(getActivity(),android.R.style.Theme_DeviceDefault_NoActionBar);
            LinearLayout root=new LinearLayout(getActivity()),bar=new LinearLayout(getActivity());
            root.setOrientation(LinearLayout.VERTICAL);bar.setGravity(Gravity.CENTER_VERTICAL);
            android.util.TypedValue surface=new android.util.TypedValue();
            getActivity().getTheme().resolveAttribute(android.R.attr.colorBackground,surface,true);
            if(surface.resourceId!=0)root.setBackgroundResource(surface.resourceId);else root.setBackgroundColor(surface.data);
            root.setOnApplyWindowInsetsListener((view,insets)->{
                view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets;
            });
            Button close=new Button(getActivity());close.setText("取消");
            close.setOnClickListener(v->dialog.dismiss());
            read.setText("读取课表页面");read.setCompoundDrawablesWithIntrinsicBounds(R.drawable.ic_read_timetable,0,0,0);
            read.setEnabled(false);read.setOnClickListener(v->confirmRead());
            address.setMaxLines(2);address.setTextIsSelectable(true);
            bar.addView(close);bar.addView(address,new LinearLayout.LayoutParams(0,-2,1));bar.addView(read);
            root.addView(bar);root.addView(page,new LinearLayout.LayoutParams(-1,0,1));
            LinearLayout recovery=new LinearLayout(getActivity());recovery.setGravity(Gravity.CENTER);
            recovery.setOrientation(LinearLayout.VERTICAL);recovery.setVisibility(View.GONE);
            TextView message=new TextView(getActivity());message.setText("未能打开教务网页，请检查网络后重试。");
            Button retry=new Button(getActivity());retry.setText("重新加载");retry.setOnClickListener(v->page.reload());
            recovery.addView(message);recovery.addView(retry);root.addView(recovery,new LinearLayout.LayoutParams(-1,0,1));
            dialog.setContentView(root);
            // School pages have their own WebView, with no Capacitor or JavaScript interface.
            page.getSettings().setJavaScriptEnabled(true);page.getSettings().setDomStorageEnabled(true);
            page.getSettings().setAllowFileAccess(false);page.getSettings().setAllowContentAccess(false);
            page.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            page.setWebViewClient(new WebViewClient(){
                @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                    return !website(request.getUrl().toString());
                }
                @Override public void onPageStarted(WebView view,String target,Bitmap icon){
                    revision++;failed=false;recovery.setVisibility(View.GONE);view.setVisibility(View.VISIBLE);
                    read.setEnabled(false);address.setText(website(target)?Uri.parse(target).getAuthority():"");
                }
                @Override public void onPageFinished(WebView view,String target){
                    if(target.equals(view.getUrl()))read.setEnabled(!failed&&website(target));
                }
                @Override public void onReceivedError(WebView view,WebResourceRequest request,android.webkit.WebResourceError error){
                    if(request.isForMainFrame()){
                        failed=true;read.setEnabled(false);view.setVisibility(View.GONE);recovery.setVisibility(View.VISIBLE);
                    }
                }
            });
            dialog.setOnDismissListener(event->{
                revision++;dialog=null;page.stopLoading();root.removeView(page);page.destroy();
                if(!delivered)call.resolve(new JSObject().put("cancelled",true));
            });
            dialog.setOnKeyListener((d,key,event)->{
                if(key!=android.view.KeyEvent.KEYCODE_BACK||!page.canGoBack())return false;
                if(event.getAction()==android.view.KeyEvent.ACTION_UP)page.goBack();return true;
            });
            dialog.show();
            Uri entry=Uri.parse(url);
            boolean local="localhost".equals(entry.getHost())||"127.0.0.1".equals(entry.getHost());
            page.loadUrl(!local&&"http".equals(entry.getScheme())?entry.buildUpon().scheme("https").build().toString():url);
        }
        boolean current(int ticket,String url){
            return ticket==revision&&dialog!=null&&url.equals(page.getUrl());
        }
        void confirmRead(){
            String url=page.getUrl();if(!website(url))return;
            int ticket=revision;
            String title=page.getTitle();
            new AlertDialog.Builder(getActivity()).setTitle("读取课表页面")
                .setMessage((title==null||title.trim().isEmpty()?"当前网页":title)+"\n"+Uri.parse(url).getScheme()+"://"+Uri.parse(url).getAuthority())
                .setNegativeButton(android.R.string.cancel,null)
                .setPositiveButton("读取",(d,w)->{
                    if(!current(ticket,url)){message("页面已跳转，请重新选择课表页面。");return;}
                    capture(ticket,url);
                }).show();
        }
        void message(String text){
            if(dialog!=null)new AlertDialog.Builder(getActivity()).setMessage(text)
                .setPositiveButton(android.R.string.ok,null).show();
        }
        void capture(int ticket,String url){
            String key=JSONObject.quote("__mindstellarRead"+UUID.randomUUID());
            try(InputStream input=getContext().getAssets().open("academic-reader.js");
                Scanner scanner=new Scanner(input,"UTF-8").useDelimiter("\\A")){
                String script=scanner.next();
                read.setEnabled(false);
                page.evaluateJavascript("(function(){"+script+";MindStellarAcademicPageReader.read("+JSONObject.quote(url)
                    +").then(value=>window["+key+"]=JSON.stringify(value),error=>window["+key+
                    "]=JSON.stringify({error:String(error.message)}));})()",ignored->poll(ticket,url,key,0));
            }catch(Exception e){read.setEnabled(true);message("课表读取组件暂不可用，请选择课表文件导入。");}
        }
        void poll(int ticket,String url,String key,int attempts){
            if(!current(ticket,url))return;
            if(attempts>260){read.setEnabled(true);message("读取超时，请重新打开个人课表后重试。");return;}
            page.evaluateJavascript("(function(){const value=window["+key+"];delete window["+key+"];return value||null;})()",raw->{
                if(!current(ticket,url))return;
                if(raw==null||raw.equals("null")){page.postDelayed(()->poll(ticket,url,key,attempts+1),200);return;}
                try{
                    Object value=new JSONTokener(raw).nextValue();
                    if(!(value instanceof String)||((String)value).length()>8000000)throw new IllegalArgumentException();
                    JSObject capture=new JSObject((String)value);
                    if(capture.has("error")){
                        String detail=capture.optString("error");
                        message(detail.matches("[\\u4e00-\\u9fff].{0,140}")?detail:"未能读取课表，请打开个人课表后重试。");
                        read.setEnabled(true);return;
                    }
                    if(!capture.optString("schema").matches("mindstellar\\.academic\\.capture\\.v[12]"))throw new IllegalArgumentException();
                    delivered=true;call.resolve(new JSObject().put("payload",capture));dialog.dismiss();
                }catch(Exception e){read.setEnabled(true);message("课表格式无法识别，请选择课表文件导入。");}
            });
        }
    }
    @Override protected void handleOnDestroy(){
        if(dialog!=null)getActivity().runOnUiThread(()->{if(dialog!=null)dialog.dismiss();});
    }
}
