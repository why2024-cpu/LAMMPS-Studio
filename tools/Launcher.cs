using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.Reflection;
[assembly: AssemblyTitle("LAMMPS Studio")]
[assembly: AssemblyCompany("xjtuwhy & GPT6.3")]
[assembly: AssemblyProduct("LAMMPS Studio")]
[assembly: AssemblyVersion("1.1.0.0")]
static class Launcher {
 static readonly string root = AppDomain.CurrentDomain.BaseDirectory;
 static readonly string node = Path.Combine(root, @"runtime\node\node.exe");
 static Process server;
 static NotifyIcon tray;
 static Process Start(string args, bool manage) {
  var p = new ProcessStartInfo(node, args);
  p.UseShellExecute=false; p.CreateNoWindow=true; p.WorkingDirectory=root;
  p.RedirectStandardInput=manage; p.RedirectStandardOutput=manage; p.RedirectStandardError=manage;
  return Process.Start(p);
 }
 static void Alert(string s){ MessageBox.Show(s,"LAMMPS Studio",MessageBoxButtons.OK,MessageBoxIcon.Information); }
 [STAThread] public static int Main(string[] args) {
  try {
   if(args.Length==1 && args[0]=="--self-test"){
    using(var test=Start("hybrid-test.js",false)){test.WaitForExit();return test.ExitCode;}
   }
   Application.EnableVisualStyles();
   if(!File.Exists(node)){Alert("Missing runtime/node/node.exe. Please reinstall LAMMPS Studio.");return 1;}
   server=Start("server.js --app --desktop",true);
   var menu=new ContextMenuStrip();
   menu.Items.Add("打开 / Open",null,(s,e)=>Start("server.js --app",false));
   menu.Items.Add("工程目录 / Projects",null,(s,e)=>{
    var folder=Directory.CreateDirectory(Path.Combine(root,"projects"));
    Process.Start("explorer.exe","\""+folder.FullName+"\"");
   });
   menu.Items.Add("退出 / Exit",null,(s,e)=>{
    if(!server.HasExited && MessageBox.Show("请先保存编辑并完成导出。退出应用？\nSave edits and complete exports before exiting. Exit Studio?","LAMMPS Studio",MessageBoxButtons.YesNo)==DialogResult.Yes){
     try {server.StandardInput.WriteLine("quit");server.StandardInput.Flush();}catch(IOException){}
    }
   });
   using(tray=new NotifyIcon()){
    tray.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
    tray.Text="LAMMPS Studio 1.1.0";tray.ContextMenuStrip=menu;tray.Visible=true;
    tray.DoubleClick+=(s,e)=>Start("server.js --app",false);
    bool busy=false;string error=null;
    server.OutputDataReceived+=(s,e)=>{if(e.Data=="BUSY")busy=true;};
    server.ErrorDataReceived+=(s,e)=>{if(e.Data!=null && error==null)error=e.Data;};
    server.BeginOutputReadLine();server.BeginErrorReadLine();
    using(var timer=new Timer()){
     timer.Interval=400;
     timer.Tick+=(s,e)=>{
      if(busy){busy=false; Alert("计算尚未结束。\nA calculation is still running.");}
      if(server.HasExited){timer.Stop();server.WaitForExit();tray.Visible=false;
       if(server.ExitCode!=0)Alert(error??"Startup failed. Run Start-Studio.cmd for diagnostics.");
       Application.ExitThread();}
     };
     timer.Start();Application.Run();
    }
    tray.Visible=false;
   }
   return server.ExitCode;
  }catch(Exception ex){if(args.Length==0)Alert(ex.Message);return 1;}
 }
}