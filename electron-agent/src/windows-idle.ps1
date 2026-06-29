Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinIdle {
  [StructLayout(LayoutKind.Sequential)]
  struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO p);
  public static int Seconds() {
    var li = new LASTINPUTINFO(); li.cbSize = 8;
    GetLastInputInfo(ref li);
    return (int)((Environment.TickCount - li.dwTime) / 1000);
  }
}
"@
[WinIdle]::Seconds()
