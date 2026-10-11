import java.io.BufferedInputStream;
import java.util.HashMap;
import java.util.Locale;
import jdk.jshell.tool.JavaShellToolBuilder;

// Source-file mode keeps compiled helper classes out of the workspace.
class IsolatedJshell {
    public static void main(String[] arguments) throws Exception {
        int status = JavaShellToolBuilder.builder()
            .persistence(new HashMap<String, String>())
            .in(new BufferedInputStream(System.in), null)
            .out(System.out)
            .err(System.err)
            .locale(Locale.ROOT)
            .interactiveTerminal(false)
            .start(arguments);
        System.exit(status);
    }
}
