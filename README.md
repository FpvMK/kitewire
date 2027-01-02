# Kitewire

Ground control for ArduPilot and PX4 drones, inspired by Mission Planner. For Windows, Ubuntu and Android.

**[Website and downloads](https://fpvmk.github.io/kitewire/)** · **[Fly the simulator in your browser](https://fpvmk.github.io/kitewire/fly/)**

![Kitewire on a PC, flying a mission over a satellite map](site/fly.png)

![The Calibrate tab, showing how to hold the drone for each accelerometer position](site/calibrate.png)

![The Mixers tab, showing the flight mode switch and what the other channels do](site/mixers.png)

## What it does

- Connects over a COM port or USB radio, UDP (listen or to a host) and TCP
- Satellite and street maps, with viewed areas kept on the device for use without internet
- Artificial horizon, live readings, voice callouts, and flight actions with confirmations
- Mission planning that opens and saves Mission Planner waypoint files
- Calibration of the accelerometer, level, gyro and compass, a motor test, and ESC calibration for ArduCopter and PX4 with PWM or OneShot ESCs
- Radio calibration for ArduPilot and PX4
- A Mixers tab to choose the channel for each stick and switch, the flight modes, the ArduCopter frame, and what each motor or servo output does
- Parameter editing, drone messages and a MAVLink inspector
- Flight logs in `.tlog` format (PC app)

## Which download

| System | File |
| --- | --- |
| Windows 10 or 11, 64-bit | `windows-x64-setup.exe` |
| Windows 10, 32-bit | `windows-ia32-setup.exe` |
| Ubuntu 20.04 and later, 64-bit | `linux-amd64.deb` |
| Android 8 and later | `android.apk` |

The `portable` and `AppImage` files run without installing. The AppImage needs `libfuse2` on Ubuntu 22.04 and later. For USB radios on Ubuntu, run `sudo usermod -aG dialout $USER` once, then sign out and in.

The 32-bit Windows version uses Electron 43, the last series with 32-bit support, so it won't get newer browser engine updates.

## Before you fly

Every build is tested against a simulated drone, not real hardware. Make your first connection with the propellers off, check that the readings and modes are right, and keep your RC transmitter in hand. Calibration was tested against ArduCopter 4.7.3 in simulation. It was also tested against PX4's own firmware (a 1.17 development build) in simulation, with simulated sensors. No ESC has been calibrated with it yet. Take the propellers off before any motor test or ESC calibration. Radio calibration and the Mixers tab were tested the same way, with a simulated transmitter. Take the propellers off before you change outputs, and check every stick, switch and motor direction before you fly.

## Build it yourself

```sh
cd desktop && npm install && npm start   # PC app
node test/vehicle.js                     # simulated drones: UDP to port 14577, TCP on 5790, a PX4 stand-in on 5791
node test/calibrate.js <app>             # tests the Calibrate tab; set SITL and SITL_PARAMS to use ArduPilot's own firmware, or PX4 for PX4's
node test/mixers.js <app>                # tests radio calibration and the Mixers tab, with the same settings
cd android && gradle assembleDebug       # Android app, needs the Android SDK
```

`app/` holds the screens every version shares, `desktop/` the Electron shell, `android/` the Android shell. To release, raise the version in `desktop/package.json`, `android/app/build.gradle`, the APK name in `.github/workflows/build.yml` and `site/index.html`, then run the Build workflow from the Actions tab.

## Credits

Maps: © OpenStreetMap contributors; imagery © Esri, Maxar, Earthstar Geographics. Uses [Leaflet](https://leafletjs.com), [Electron](https://www.electronjs.org), [serialport](https://serialport.io) and [usb-serial-for-android](https://github.com/mik3y/usb-serial-for-android).
