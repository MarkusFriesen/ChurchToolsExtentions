// Contents/MacOS/Songs Hub: starts the launcher with the Node.js next to it. A program and not a shell script, so that
// macOS knows for which processor the app is. The launcher puts itself in the background and this process ends.
#include <limits.h>
#include <mach-o/dyld.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(void) {
  char given[PATH_MAX], self[PATH_MAX], node[PATH_MAX], launcher[PATH_MAX];
  uint32_t size = sizeof given;
  if (_NSGetExecutablePath(given, &size) != 0 || realpath(given, self) == NULL) return 1;
  char *slash = strrchr(self, '/');
  if (slash == NULL) return 1;
  *slash = '\0';
  if (snprintf(node, sizeof node, "%s/node", self) >= (int)sizeof node) return 1;
  if (snprintf(launcher, sizeof launcher, "%s/../Resources/launcher/main.mjs", self) >= (int)sizeof launcher) return 1;
  unsetenv("NODE_OPTIONS");
  unsetenv("NODE_TLS_REJECT_UNAUTHORIZED");
  execl(node, node, launcher, "open", (char *)NULL);
  perror("Songs Hub");
  return 1;
}
