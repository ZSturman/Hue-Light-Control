# Third-party components

- **ArduinoJson 6.21.5** — MIT; installed through PlatformIO. [Project](https://arduinojson.org/).
- **QRCode 0.0.1**, Richard Moore / Project Nayuki — MIT; installed through PlatformIO for the OLED QR views. [Project](https://github.com/ricmoo/QRCode).
- **jsQR 1.4.0**, Cozmo / ZXing contributors — Apache 2.0; browser scanner vendored from the published npm package. Its full license is retained as `site/vendor/jsQR.LICENSE.txt` and included in public deployments. [Project](https://github.com/cozmo/jsQR).
- **qrcode 8.2** and **pyserial 3.5** — optional Python label-generation dependencies, installed from `requirements-labels.txt`; their package licenses remain in the local environment. [qrcode](https://pypi.org/project/qrcode/8.2/), [pyserial](https://pypi.org/project/pyserial/3.5/).
- The existing ESP32 Arduino/PlatformIO and Adafruit components retain their upstream licenses. See `platformio.ini` for pinned platform and library requirements.

The project’s MIT license applies to its own source; it does not replace upstream component licenses.
