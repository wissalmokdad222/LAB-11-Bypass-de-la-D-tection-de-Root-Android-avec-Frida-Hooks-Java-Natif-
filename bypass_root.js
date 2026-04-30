function safeContains(str, needle) {
  try {
    return (str || "")
      .toLowerCase()
      .indexOf((needle || "").toLowerCase()) !== -1;
  } catch (_) {
    return false;
  }
}

const suspiciousPaths = [
  "/system/bin/su", "/system/xbin/su", "/sbin/su", "/system/su",
  "/system/app/Superuser.apk", "/system/app/SuperSU.apk",
  "/system/bin/.ext/.su", "/system/usr/we-need-root/",
  "/system/xbin/daemonsu", "/system/etc/init.d/99SuperSUDaemon",
  "/system/bin/busybox", "/system/xbin/busybox"
];

Java.perform(function () {

  console.log("[+] Script root bypass loaded");

  // 1) Fake Build.TAGS
  try {
    const Build = Java.use('android.os.Build');
    Object.defineProperty(Build, 'TAGS', {
      get: function () {
        return "release-keys";
      }
    });
    console.log("[+] Build.TAGS spoofed");
  } catch (e) {
    console.log("[-] Build.TAGS hook failed:", e);
  }

  // 2) RootBeer bypass
  try {
    const RootBeer = Java.use('com.scottyab.rootbeer.RootBeer');

    RootBeer.isRooted.implementation = function () {
      console.log("[+] RootBeer.isRooted -> false");
      return false;
    };

    if (RootBeer.isRootedWithBusyBoxCheck) {
      RootBeer.isRootedWithBusyBoxCheck.implementation = function () {
        console.log("[+] RootBeer.busybox check -> false");
        return false;
      };
    }

  } catch (e) {
    console.log("[*] RootBeer not found:", e.message);
  }

  // 3) File.exists bypass
  try {
    const File = Java.use('java.io.File');

    File.exists.implementation = function () {
      const path = this.getAbsolutePath();

      for (let i = 0; i < suspiciousPaths.length; i++) {
        if (path === suspiciousPaths[i]) {
          console.log("[+] Blocking file check:", path);
          return false;
        }
      }

      return this.exists.call(this);
    };

    console.log("[+] File.exists hooked");
  } catch (e) {
    console.log("[-] File.exists hook failed:", e);
  }

  // 4) Runtime.exec block
  try {
    const Runtime = Java.use('java.lang.Runtime');
    const JString = Java.use('java.lang.String');
    const StringArray = Java.use('[Ljava.lang.String;');

    function block(cmd) {
      const text = Array.isArray(cmd) ? cmd.join(" ") : String(cmd);

      if (
        safeContains(text, "su") ||
        safeContains(text, "which su") ||
        safeContains(text, "busybox")
      ) {
        console.log("[+] Blocked exec:", text);
        return true;
      }
      return false;
    }

    Runtime.exec.overload('java.lang.String').implementation = function (cmd) {
      if (block(cmd)) {
        return this.exec("echo");
      }
      return this.exec(cmd);
    };

    Runtime.exec.overload('[Ljava.lang.String;').implementation = function (arr) {
      const js = Array.from(arr);

      if (block(js)) {
        const fake = StringArray.$new(1);
        fake[0] = JString.$new("echo");
        return this.exec(fake);
      }

      return this.exec(arr);
    };

    console.log("[+] Runtime.exec hooked");
  } catch (e) {
    console.log("[-] Runtime.exec hook failed:", e);
  }

  console.log("[+] Root bypass fully loaded");
});