using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// Paths arrive as JSON on stdin, never as shell commands.
internal static class NativeShell {
 [DllImport("shell32.dll", CharSet=CharSet.Unicode)] static extern int SHParseDisplayName(string name,IntPtr bind,out IntPtr id,uint mask,out uint attrs);
 [DllImport("shell32.dll")] static extern int SHOpenFolderAndSelectItems(IntPtr id,uint count,IntPtr items,uint flags);
 [ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")] class FileOpenDialog {}
 [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IShellItem {
  void BindToHandler(IntPtr bind,ref Guid handler,ref Guid iid,out IntPtr result); void GetParent(out IShellItem parent); void GetDisplayName(uint kind,out IntPtr name); void GetAttributes(uint mask,out uint attrs); void Compare(IShellItem other,uint hint,out int order);
 }
 [ComImport, Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IFileDialog {
  [PreserveSig] int Show(IntPtr owner); void SetFileTypes(uint count,IntPtr filters); void SetFileTypeIndex(uint index); void GetFileTypeIndex(out uint index); void Advise(IntPtr events,out uint cookie); void Unadvise(uint cookie); void SetOptions(uint options); void GetOptions(out uint options); void SetDefaultFolder(IShellItem folder); void SetFolder(IShellItem folder); void GetFolder(out IShellItem folder); void GetCurrentSelection(out IShellItem item); void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name); void GetFileName(out IntPtr name); void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title); void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string text); void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string text); void GetResult(out IShellItem result);
 }
 static Form DialogOwner() {var owner=new Form(){ShowInTaskbar=false,TopMost=true,Opacity=0,Width=1,Height=1,StartPosition=FormStartPosition.CenterScreen};owner.Show();return owner;}
 static object DirectoryPicker(IntPtr owner) {
  var dialog=(IFileDialog)new FileOpenDialog();
  try {
   uint options;dialog.GetOptions(out options);dialog.SetOptions(options|0x20|0x40|0x800|0x1000);dialog.SetTitle("选择知识库目录");
   int hr=dialog.Show(owner);if(hr==unchecked((int)0x800704C7))return null;Marshal.ThrowExceptionForHR(hr);
   IShellItem item;dialog.GetResult(out item);try {IntPtr name;item.GetDisplayName(0x80058000,out name);try{return Marshal.PtrToStringUni(name);}finally{Marshal.FreeCoTaskMem(name);}}finally{Marshal.ReleaseComObject(item);}
  }finally{Marshal.ReleaseComObject(dialog);}
 }
 static void Open(string filename) {
  if(!File.Exists(filename)&&!Directory.Exists(filename))throw new FileNotFoundException();
  string extension=Path.GetExtension(filename).ToLowerInvariant();
  const string source="|.py|.pyw|.js|.mjs|.cjs|.ts|.tsx|.jsx|.java|.cpp|.cc|.cxx|.hpp|.c|.h|.cs|.rs|.go|.ps1|.bat|.cmd|.sh|.vbs|.html|.htm|.svg|";
  if(extension.Length>0&&source.Contains("|"+extension+"|")){Process.Start(new ProcessStartInfo("notepad.exe","\""+filename+"\""){UseShellExecute=true});return;}
  try{Process.Start(new ProcessStartInfo(filename){UseShellExecute=true});}
  catch(Win32Exception ex){if((ex.NativeErrorCode==1155||ex.NativeErrorCode==31)&&("|.txt|.md|.csv|.tsv|.json|.log|.xml|.yaml|.yml|".Contains("|"+extension+"|")))Process.Start(new ProcessStartInfo("notepad.exe","\""+filename+"\""){UseShellExecute=true});else throw;}
 }
 [STAThread] static int Main(){
  Console.InputEncoding=new UTF8Encoding(false);Console.OutputEncoding=new UTF8Encoding(false);var json=new JavaScriptSerializer();
  try{
   var input=json.Deserialize<Dictionary<string,object>>(Console.In.ReadToEnd());string operation=(string)input["operation"];object result=true;
   if(operation=="chooseDirectory"){using(var owner=DialogOwner()){try{result=DirectoryPicker(owner.Handle);}catch(COMException){using(var fallback=new FolderBrowserDialog(){Description="选择知识库目录",ShowNewFolderButton=true})result=fallback.ShowDialog(owner)==DialogResult.OK?fallback.SelectedPath:null;}}}
   else if(operation=="chooseFiles") {Application.EnableVisualStyles();using(var owner=DialogOwner())using(var dialog=new OpenFileDialog(){Title="添加知识库文件",Multiselect=true,CheckFileExists=true,RestoreDirectory=true,AutoUpgradeEnabled=true})result=dialog.ShowDialog(owner)==DialogResult.OK?dialog.FileNames:new string[0];}
   else if(operation=="open")Open((string)input["path"]);
   else if(operation=="reveal") {string filename=(string)input["path"];if(!File.Exists(filename)&&!Directory.Exists(filename))throw new FileNotFoundException();bool select=input.ContainsKey("selectFile")&&(bool)input["selectFile"];if(!select)Open(Directory.Exists(filename)?filename:Path.GetDirectoryName(filename));else {IntPtr id;uint attrs;Marshal.ThrowExceptionForHR(SHParseDisplayName(filename,IntPtr.Zero,out id,0,out attrs));try{Marshal.ThrowExceptionForHR(SHOpenFolderAndSelectItems(id,0,IntPtr.Zero,0));}finally{Marshal.FreeCoTaskMem(id);}}}
   else if(operation!="ping")throw new ArgumentException();
   Console.Write(json.Serialize(new {ok=true,result=result}));return 0;
  }catch(Exception error){Console.Error.Write(error.GetType().Name+":"+error.HResult);Console.Write("{\"ok\":false,\"error\":\"native_shell_failed\"}");return 1;}
 }
}
