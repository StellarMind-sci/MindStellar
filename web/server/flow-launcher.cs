using System;
using System.Diagnostics;
using System.IO;
using System.Security.Principal;
using System.Threading;

internal static class FlowLauncher {
    [STAThread]
    private static int Main(string[] args) {
        string prefix = @"Local\MindStellar.Flow." + WindowsIdentity.GetCurrent().User.Value;
        if (args.Length == 1 && args[0] == "--stop") {
            try { using (var handle = EventWaitHandle.OpenExisting(prefix + ".Stop")) handle.Set(); }
            catch (WaitHandleCannotBeOpenedException) { return 0; }
            try { using (var stopped = EventWaitHandle.OpenExisting(prefix + ".Stopped")) stopped.WaitOne(6000); }
            catch (WaitHandleCannotBeOpenedException) { }
            return 0;
        }
        bool first;
        using (var mutex = new Mutex(true, prefix, out first)) {
            if (!first) return 0;
            using (var stop = new EventWaitHandle(false, EventResetMode.ManualReset, prefix + ".Stop"))
            using (var stopped = new EventWaitHandle(false, EventResetMode.ManualReset, prefix + ".Stopped")) {
                string directory = AppDomain.CurrentDomain.BaseDirectory;
                var info = new ProcessStartInfo(Path.Combine(directory, "node.exe"), "flow-component.mjs") {
                    WorkingDirectory = directory, UseShellExecute = false, CreateNoWindow = true,
                    RedirectStandardInput = true
                };
                try {
                    using (var child = Process.Start(info)) {
                        while (!child.HasExited && !stop.WaitOne(1000)) { }
                        if (!child.HasExited) {
                            child.StandardInput.WriteLine("stop");
                            child.StandardInput.Close();
                            if (!child.WaitForExit(5000)) child.Kill();
                        }
                    }
                } finally { stopped.Set(); }
            }
        }
        return 0;
    }
}
