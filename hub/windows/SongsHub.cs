// "Songs Hub.exe": starts the launcher with the Node.js next to it, without a console window, and shows its error if it
// has one. Compiled by hub/windows/build.ps1 with the C# compiler that is part of Windows (.NET Framework 4, C# 5).
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("Songs Hub")]
[assembly: AssemblyProduct("Songs Hub")]

static class SongsHub
{
    [STAThread]
    static int Main(string[] args)
    {
        // only the two known commands, so that nothing from outside gets into the command line
        string command = args.Length > 0 && args[0] == "stop" ? "stop" : "open";
        string folder = AppDomain.CurrentDomain.BaseDirectory;
        string launcher = Path.Combine(folder, "launcher", "main.mjs");
        var start = new ProcessStartInfo
        {
            FileName = Path.Combine(folder, "node", "node.exe"),
            Arguments = "\"" + launcher + "\" " + command,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardError = true,
            StandardErrorEncoding = Encoding.UTF8
        };
        start.EnvironmentVariables.Remove("NODE_OPTIONS");
        start.EnvironmentVariables.Remove("NODE_TLS_REJECT_UNAUTHORIZED");
        try
        {
            using (var process = Process.Start(start))
            {
                string error = process.StandardError.ReadToEnd().Trim();
                process.WaitForExit();
                if (process.ExitCode != 0 && command == "open")
                {
                    MessageBox.Show(error, "Songs Hub", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                return process.ExitCode;
            }
        }
        catch (Exception exception)
        {
            MessageBox.Show(exception.Message, "Songs Hub", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
