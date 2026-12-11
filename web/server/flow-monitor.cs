using System;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;
#if COMPONENT
using System.Windows.Automation;
#endif

// Foreground process identifier and OS session/power events only. Never hooks input.
static class FlowMonitor {
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
 [DllImport("user32.dll")] static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
 [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
 static readonly object outputLock = new object();
 static readonly JavaScriptSerializer json = new JavaScriptSerializer();
 static bool observeAddress;
 static string BrowserAddress(IntPtr handle,string application) {
#if COMPONENT
  if(!observeAddress || (application!="chrome.exe" && application!="msedge.exe")) return null;
  try {
   AutomationElement root=AutomationElement.FromHandle(handle);
   AutomationElement bar=root.FindFirst(TreeScope.Descendants,new AndCondition(
     new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.ToolBar),
     new OrCondition(new PropertyCondition(AutomationElement.ClassNameProperty,"ToolbarView"),
                     new PropertyCondition(AutomationElement.NameProperty,"Address and search bar"),
                     new PropertyCondition(AutomationElement.NameProperty,"地址和搜索栏"))));
   if(bar==null)return null;
   AutomationElement field=bar.FindFirst(TreeScope.Descendants,new AndCondition(
     new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit),
     new OrCondition(new PropertyCondition(AutomationElement.ClassNameProperty,"OmniboxViewViews"),
                     new PropertyCondition(AutomationElement.AutomationIdProperty,"addressEditBox"))));
   object pattern;
   if(field==null || field.Current.HasKeyboardFocus || !field.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))return null;
   string text=((ValuePattern)pattern).Current.Value.Trim();
   if(text.Length>2048 || text.IndexOfAny(new[]{' ','\t','\r','\n'})>=0)return null;
   Uri address;
   if(!Uri.TryCreate(text.Contains("://")?text:"https://"+text,UriKind.Absolute,out address) ||
      (address.Scheme!="https"&&address.Scheme!="http") || address.UserInfo!="" ||
      address.HostNameType==UriHostNameType.Unknown)return null;
   return address.GetLeftPart(UriPartial.Path);
  } catch {return null;}
#else
  return null;
#endif
 }
 static void Emit(object value) { lock(outputLock) { Console.WriteLine(json.Serialize(value)); Console.Out.Flush(); } }
 sealed class Host : Form {
  readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
  bool locked;
  Prompt prompt;
  bool commandsStarted;
  public Host() {
   ShowInTaskbar=false; WindowState=FormWindowState.Minimized; FormBorderStyle=FormBorderStyle.FixedToolWindow; Opacity=0;
   SystemEvents.SessionSwitch += SessionChanged; SystemEvents.PowerModeChanged += PowerChanged;
   timer.Interval=1000; timer.Tick += delegate { Sample(); }; timer.Start();
  }
  protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e);if(!commandsStarted){commandsStarted=true;new Thread(ReadCommands) { IsBackground=true }.Start();BeginInvoke((Action)Sample);} }
  protected override void OnShown(EventArgs e) { base.OnShown(e); Hide(); }
  void SessionChanged(object sender, SessionSwitchEventArgs e) {
   if(e.Reason==SessionSwitchReason.SessionLock) { locked=true; Emit(new {type="locked"}); }
   if(e.Reason==SessionSwitchReason.SessionUnlock) { locked=false; Emit(new {type="unlocked"}); }
  }
  void PowerChanged(object sender, PowerModeChangedEventArgs e) {
   if(e.Mode==PowerModes.Suspend) Emit(new {type="suspend"});
   if(e.Mode==PowerModes.Resume) Emit(new {type="resume"});
  }
  void Sample() {
   try {
    var desktop=OpenInputDesktop(0,false,0x0001); if(desktop!=IntPtr.Zero) CloseDesktop(desktop);
    bool observedLock=desktop==IntPtr.Zero;
    if(observedLock!=locked) { locked=observedLock; Emit(new {type=locked?"locked":"unlocked"}); }
    IntPtr handle=GetForegroundWindow();uint pid; GetWindowThreadProcessId(handle,out pid);
    if(pid>0) using(var process=Process.GetProcessById((int)pid)) {
     string application=process.ProcessName.ToLowerInvariant()+".exe";
     if(observeAddress) Emit(new {type="sample",application=application,website=locked?null:BrowserAddress(handle,application),locked=locked});
     else Emit(new {type="sample",application=application,locked=locked});
    }
   } catch { Emit(new {type="error"}); }
  }
  void ReadCommands() {
   try {
    string line;
    while((line=Console.ReadLine())!=null) {
     if(line.Length>4096)continue;
     var data=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(line);
     if(!data.ContainsKey("type")||IsDisposed)continue;
     BeginInvoke((Action)(()=>{
      string type=Convert.ToString(data["type"]);
      if(type=="dismiss"||type=="prompt") { if(prompt!=null)prompt.Close();prompt=null; }
      if(type=="prompt") { prompt=new Prompt(data);prompt.Show(); }
      if(type=="open"&&data.ContainsKey("url")) {
       Uri uri;string url=Convert.ToString(data["url"]);
       if(Uri.TryCreate(url,UriKind.Absolute,out uri)&&uri.Scheme=="http"&&uri.Host=="127.0.0.1"&&uri.AbsolutePath=="/"&&uri.UserInfo=="")try{Process.Start(url);}catch{}
      }
     }));
    }
   } catch { } finally { if(!IsDisposed&&IsHandleCreated) BeginInvoke((Action)(()=>Close())); }
  }
  protected override void Dispose(bool disposing) {
   if(disposing) { if(prompt!=null)prompt.Close();timer.Dispose(); SystemEvents.SessionSwitch-=SessionChanged; SystemEvents.PowerModeChanged-=PowerChanged; } base.Dispose(disposing);
  }
 }
 sealed class Prompt : Form {
  readonly System.Windows.Forms.Timer countdown=new System.Windows.Forms.Timer();
  readonly Label status=new Label();
  readonly Label seconds=new Label();
  Color accent,muted,line,soft,warning;
  static System.Drawing.Drawing2D.GraphicsPath Rounded(Rectangle r,int radius){var path=new System.Drawing.Drawing2D.GraphicsPath();int d=radius*2;path.AddArc(r.X,r.Y,d,d,180,90);path.AddArc(r.Right-d,r.Y,d,d,270,90);path.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);path.AddArc(r.X,r.Bottom-d,d,d,90,90);path.CloseFigure();return path;}
  void Round(Control c,int radius){using(var path=Rounded(new Rectangle(0,0,c.Width,c.Height),radius)){var old=c.Region;c.Region=new Region(path);if(old!=null)old.Dispose();}}
  readonly System.Collections.Generic.Dictionary<string,object> data;
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { var p=base.CreateParams; p.ExStyle|=0x08000000; p.ClassStyle|=0x20000; return p; } }
  public Prompt(System.Collections.Generic.Dictionary<string,object> value) {
   data=value;
   Text="知星心流"; AccessibleName="知星心流提示"; ShowInTaskbar=false; TopMost=true; FormBorderStyle=FormBorderStyle.None; ControlBox=false; AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi; ClientSize=new Size(400,246); StartPosition=FormStartPosition.Manual;DoubleBuffered=true;
   bool dark=false;try{using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")){dark=Convert.ToInt32(key==null?1:key.GetValue("AppsUseLightTheme",1))==0;}}catch{}
   BackColor=ColorTranslator.FromHtml(dark?"#202b24":"#fffcf5");ForeColor=ColorTranslator.FromHtml(dark?"#edf2e8":"#24382a");accent=ColorTranslator.FromHtml(dark?"#83ce89":"#326e3a");muted=ColorTranslator.FromHtml(dark?"#abbcaf":"#617067");line=ColorTranslator.FromHtml(dark?"#3c4b40":"#dce3d9");soft=ColorTranslator.FromHtml(dark?"#2b3930":"#f1f4eb");warning=ColorTranslator.FromHtml(dark?"#e5b879":"#936323");Font=new Font("Microsoft YaHei UI",9);
   if(SystemInformation.HighContrast){BackColor=SystemColors.Window;ForeColor=SystemColors.WindowText;accent=SystemColors.Highlight;muted=ForeColor;line=ForeColor;soft=BackColor;warning=ForeColor;}
   bool block=Convert.ToString(data["classification"])=="block";
   Controls.Add(new Label {Text="知星 · 心流",ForeColor=muted,Location=new Point(22,20),Size=new Size(230,24),Font=new Font(Font,FontStyle.Bold)});
   var badge=new Label {Text=block?"限时返回":"待确认",ForeColor=block?warning:accent,BackColor=soft,TextAlign=ContentAlignment.MiddleCenter,Location=new Point(302,18),Size=new Size(76,26)};Controls.Add(badge);Round(badge,12);
   Controls.Add(new Label {Text=block?"请返回学习":"这项内容用于学习吗？",Location=new Point(22,57),Size=new Size(290,32),Font=new Font("Microsoft YaHei UI",14,FontStyle.Bold)});
   if(block){seconds.Location=new Point(304,51);seconds.Size=new Size(74,40);seconds.TextAlign=ContentAlignment.MiddleRight;seconds.ForeColor=warning;seconds.Font=new Font("Microsoft YaHei UI",18,FontStyle.Bold);Controls.Add(seconds);}
   var target=new Label {Text=Convert.ToString(data["value"]),Location=new Point(22,100),Size=new Size(356,32),AutoEllipsis=true,BackColor=soft,ForeColor=muted,Padding=new Padding(10,6,10,0)};Controls.Add(target);Round(target,8);
   status.Location=new Point(22,142);status.Size=new Size(356,28);status.ForeColor=muted;Controls.Add(status);
   Controls.Add(new Panel {BackColor=line,Location=new Point(22,178),Size=new Size(356,1)});
   if(!block){AddChoice("允许学习","allow",22,193,114,true);AddChoice("列入禁止","block",143,193,114,false);AddChoice("返回学习","return",264,193,114,false);status.Text="等待选择时不累计心流时间。";}
   else { AddChoice("返回知星","return",22,193,356,true);Tick();countdown.Interval=250;countdown.Tick+=delegate { Tick(); };countdown.Start();foreach(Control c in Controls)if(!(c is Button))c.Click+=delegate{Choose("return");};Click+=delegate{Choose("return");}; }
   Round(this,18);Shown+=delegate{Round(this,18);var area=Screen.PrimaryScreen.WorkingArea;Location=new Point(area.Right-Width-20,area.Bottom-Height-20);};
  }
  void Tick(){if(chosen)return;if(data.ContainsKey("noticePhase")&&Convert.ToString(data["noticePhase"])=="paused"){status.Text="心流已暂停";seconds.Text="—";return;}double remaining=Math.Max(0,Math.Ceiling((Convert.ToDouble(data["deadline"])-(DateTime.UtcNow-new DateTime(1970,1,1)).TotalMilliseconds)/1000));seconds.Text=remaining+"s";status.Text=remaining>0?"请在 "+remaining+" 秒内返回学习":"纠正时间已结束，请返回学习。";}

  bool chosen;
  void Choose(string choice){if(chosen)return;chosen=true;foreach(Control c in Controls)if(c is Button)c.Enabled=false;Emit(new {type="choice",sessionId=Convert.ToString(data["sessionId"]),eventId=Convert.ToString(data["eventId"]),choice=choice});status.Text="正在处理…";}
  void AddChoice(string label,string choice,int x,int y,int width,bool primary){
   var button=new Button{Text=label,AccessibleName=label,Location=new Point(x,y),Size=new Size(width,36),FlatStyle=FlatStyle.Flat,BackColor=primary?accent:soft,ForeColor=primary?(accent.GetBrightness()>.6f?Color.FromArgb(23,52,29):Color.White):ForeColor,ImageAlign=ContentAlignment.MiddleCenter,TextAlign=ContentAlignment.MiddleCenter,TextImageRelation=TextImageRelation.ImageBeforeText,Cursor=Cursors.Hand};
   button.Image=ChoiceIcon(choice,button.ForeColor);button.FlatAppearance.BorderSize=0;button.FlatAppearance.MouseOverBackColor=primary?ControlPaint.Light(accent,.15f):soft;button.Click+=delegate{Choose(choice);};Controls.Add(button);Round(button,9);
  }
  static Image ChoiceIcon(string choice,Color color){var bitmap=new Bitmap(18,18);using(var g=Graphics.FromImage(bitmap))using(var pen=new Pen(color,1.8f)){g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;if(choice=="allow")g.DrawLines(pen,new[]{new Point(2,9),new Point(7,14),new Point(16,4)});else if(choice=="block"){g.DrawEllipse(pen,2,2,14,14);g.DrawLine(pen,4,4,14,14);}else{g.DrawLine(pen,2,9,16,9);g.DrawLines(pen,new[]{new Point(8,3),new Point(2,9),new Point(8,15)});}}return bitmap;}
  protected override void Dispose(bool disposing) { if(disposing){countdown.Dispose();foreach(Control c in Controls)if(c is Button&&((Button)c).Image!=null)((Button)c).Image.Dispose();}base.Dispose(disposing); }
 }
 [STAThread] static void Main(string[] args) { observeAddress=Array.IndexOf(args,"--foreground-address")>=0;Console.InputEncoding=System.Text.Encoding.UTF8;Console.OutputEncoding=new System.Text.UTF8Encoding(false);Application.EnableVisualStyles(); Application.Run(new Host()); }
}
