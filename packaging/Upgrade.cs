using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Collections.Generic;
using System.Threading;
using Microsoft.Win32;

class Upgrade {
 static string work=AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
 static string root=Path.GetDirectoryName(work);
 static string exe=Path.Combine(root,"Paperday.exe");
 static string incoming=Path.Combine(work,"new");
 static string backup=Path.Combine(work,"old");
 static void Move(string source,string dest) {
  Directory.CreateDirectory(Path.GetDirectoryName(dest));
  for(int i=0;;i++){
   try{File.Move(source,dest);return;}
   catch(IOException){if(i>=40)throw;Thread.Sleep(150);}
  }
 }
 static void Run(string profile){
  var p=new ProcessStartInfo(exe,"--user-data-dir=\""+profile+"\"");
  p.WorkingDirectory=root;
  p.UseShellExecute=false;
  if(Process.Start(p)==null)throw new Exception();
 }
 [STAThread]
 static int Main(string[] args){
  Application.EnableVisualStyles();
  if(args.Length!=3||!Path.GetFileName(work).StartsWith(".paperday-update-")||!File.Exists(exe))return 1;
  string profile=args[1];
  var files=new List<string>();
  var replaced=new List<string>();
  using(var form=new Form()){
   form.Text="Paperday";
   form.ClientSize=new Size(350,98);
   form.StartPosition=FormStartPosition.CenterScreen;
   form.ControlBox=false;form.FormBorderStyle=FormBorderStyle.FixedDialog;
   form.BackColor=Color.White;
   var label=new Label(){Left=22,Top=20,Width=312,Height=24,Text="正在退出 Paperday…",ForeColor=Color.FromArgb(41,65,100)};
   var bar=new ProgressBar(){Left=22,Top=55,Width=306,Height=12,Maximum=100};
   form.Controls.Add(label);form.Controls.Add(bar);
   try{
    using(var parent=Process.GetProcessById(int.Parse(args[0]))){
     if(!String.Equals(parent.MainModule.FileName,exe,StringComparison.OrdinalIgnoreCase))return 2;
     File.WriteAllText(Path.Combine(work,"waiting"),"ready");
     if(!parent.WaitForExit(60000))return 3;
    }
   }catch{return 4;}
   if(!File.Exists(Path.Combine(work,"commit")))return 5;
   form.Show();Application.DoEvents();
   try{
    string[] list=Directory.GetFiles(incoming,"*",SearchOption.AllDirectories);
    int i=0;
    foreach(string src in list){
     string rel=src.Substring(incoming.Length+1);
     string dst=Path.Combine(root,rel);
     if(File.Exists(dst)){Move(dst,Path.Combine(backup,rel));replaced.Add(rel);}
     Move(src,dst);files.Add(rel);
     bar.Value=++i*100/list.Length;
     label.Text="正在安装 Paperday "+args[2]+"    "+bar.Value+"%";
     Application.DoEvents();
    }
    label.Text="正在重新打开 Paperday…";Application.DoEvents();
    Run(profile);
   }catch{
    try{
     files.Reverse();replaced.Reverse();
     foreach(string rel in files)Move(Path.Combine(root,rel),Path.Combine(incoming,rel));
     foreach(string rel in replaced)Move(Path.Combine(backup,rel),Path.Combine(root,rel));
     MessageBox.Show("安装失败，已恢复原版本。请检查可用空间和文件权限。","Paperday");
     Run(profile);
    }catch{MessageBox.Show("更新未完成，请重新安装 Paperday。原文件保留在 "+backup,"Paperday");}
    return 6;
   }
   form.Hide();
   try{
    using(var reg=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Paperday",true)){
     if(reg!=null&&String.Equals(reg.GetValue("InstallLocation") as string,root,StringComparison.OrdinalIgnoreCase))reg.SetValue("DisplayVersion",args[2]);
    }
   }catch{}
   try{
    foreach(string rel in replaced)File.Delete(Path.Combine(backup,rel));
    File.WriteAllText(Path.Combine(work,"done"),"ok");
   }catch{}
  }
  return 0;
 }
}
