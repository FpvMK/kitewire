package io.github.fpvmk.kitewire;

import android.app.PendingIntent;
import android.content.*;
import android.hardware.usb.*;
import android.net.*;
import android.os.Build;
import com.hoho.android.usbserial.driver.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;

/** One connection to a drone: UDP, TCP or a USB serial cable. Reads on its own thread, writes on another. */
class Link extends Thread {
  interface Events { void event(String type, String data); void data(byte[] b, int n); }
  final int id; final Context ctx; final String mode, a; final int b; final Events ev;
  final ExecutorService out = Executors.newSingleThreadExecutor();
  volatile boolean closed; volatile DatagramSocket udp; volatile Socket tcp; volatile UsbSerialPort usb; volatile SocketAddress peer;
  Link(Context c, int id, String mode, String a, int b, Events ev) { ctx = c.getApplicationContext(); this.id = id; this.mode = mode; this.a = a; this.b = b; this.ev = ev; }

  static JSONArray ports(Context c) {
    JSONArray r = new JSONArray();
    for (UsbSerialDriver d : UsbSerialProber.getDefaultProber().findAllDrivers((UsbManager) c.getSystemService(Context.USB_SERVICE))) try {
      UsbDevice u = d.getDevice(); String n = u.getProductName(); r.put(new JSONObject().put("path", "usb:" + u.getDeviceName()).put("label", n == null ? d.getClass().getSimpleName().replace("SerialDriver", "") + " USB device" : n));
    } catch (JSONException ignored) { }
    return r;
  }

  @Override public void run() {
    String why = "The link closed.";
    try { if (mode.equals("serial")) runUsb(); else if (mode.equals("tcp")) runTcp(); else if (mode.startsWith("udp")) runUdp(); else throw new IOException("Unknown link type."); }
    catch (UnknownHostException e) { why = "Could not find the host " + a + "."; }
    catch (ConnectException e) { why = "Nothing answered at " + a + ":" + b + "."; }
    catch (SocketTimeoutException e) { why = "No answer from " + a + ":" + b + "."; }
    catch (BindException e) { why = "UDP port " + a + " is in use by another app."; }
    catch (Exception e) { why = e.getMessage() == null ? e.toString() : e.getMessage(); }
    boolean told = closed; close(); if (!told) ev.event("close", why);
  }

  /** A drone's own Wi-Fi has no internet, so Android would send our packets over mobile data unless told otherwise. */
  Network droneWifi() {
    ConnectivityManager m = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
    for (Network n : m.getAllNetworks()) { NetworkCapabilities c = m.getNetworkCapabilities(n); if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) return n; }
    return null;
  }
  void runUdp() throws IOException {
    boolean listen = mode.equals("udplisten"); Network w = droneWifi();
    DatagramSocket s = listen ? new DatagramSocket(Integer.parseInt(a)) : new DatagramSocket(); udp = s;
    if (w != null) try { w.bindSocket(s); } catch (IOException ignored) { }
    if (!listen) peer = new InetSocketAddress(w != null ? w.getByName(a) : InetAddress.getByName(a), b);
    ev.event("open", null); DatagramPacket p = new DatagramPacket(new byte[65535], 65535);
    while (!closed) { p.setLength(65535); try { s.receive(p); } catch (PortUnreachableException e) { continue; } if (listen) peer = p.getSocketAddress(); ev.data(p.getData(), p.getLength()); }
  }
  void runTcp() throws IOException {
    Network w = droneWifi(); Socket s = new Socket(); tcp = s; if (w != null) try { w.bindSocket(s); } catch (IOException ignored) { }
    s.connect(new InetSocketAddress(w != null ? w.getByName(a) : InetAddress.getByName(a), b), 8000); s.setTcpNoDelay(true); ev.event("open", null);
    byte[] d = new byte[8192]; int n; InputStream i = s.getInputStream(); while ((n = i.read(d)) >= 0) ev.data(d, n); throw new IOException("The other side closed the connection.");
  }
  void runUsb() throws Exception {
    UsbManager m = (UsbManager) ctx.getSystemService(Context.USB_SERVICE); UsbSerialDriver drv = null;
    for (UsbSerialDriver d : UsbSerialProber.getDefaultProber().findAllDrivers(m)) if (("usb:" + d.getDevice().getDeviceName()).equals(a)) drv = d;
    if (drv == null) throw new IOException("That USB device is not plugged in. Press Find.");
    if (!m.hasPermission(drv.getDevice()) && !ask(m, drv.getDevice())) throw new IOException("Android was not allowed to use the USB device.");
    UsbDeviceConnection c = m.openDevice(drv.getDevice()); if (c == null) throw new IOException("The USB device could not be opened.");
    UsbSerialPort p = drv.getPorts().get(0); usb = p; p.open(c); p.setParameters(b, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE);
    try { p.setDTR(true); p.setRTS(true); } catch (Exception ignored) { }
    ev.event("open", null); byte[] d = new byte[4096]; while (!closed) { int n = p.read(d, 200); if (n > 0) ev.data(d, n); }
  }
  boolean ask(UsbManager m, UsbDevice d) throws InterruptedException {
    String act = ctx.getPackageName() + ".USB"; CountDownLatch done = new CountDownLatch(1);
    BroadcastReceiver r = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { done.countDown(); } };
    if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(r, new IntentFilter(act), Context.RECEIVER_NOT_EXPORTED); else ctx.registerReceiver(r, new IntentFilter(act));
    try { m.requestPermission(d, PendingIntent.getBroadcast(ctx, 0, new Intent(act).setPackage(ctx.getPackageName()), Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)); done.await(60, TimeUnit.SECONDS); return m.hasPermission(d); } finally { ctx.unregisterReceiver(r); }
  }

  void write(byte[] d) {
    if (closed) return;
    try { out.execute(() -> { try { if (udp != null) { SocketAddress p = peer; if (p != null) udp.send(new DatagramPacket(d, d.length, p)); } else if (tcp != null && tcp.isConnected()) tcp.getOutputStream().write(d); else if (usb != null) usb.write(d, 1000); } catch (Exception ignored) { /* the reading side reports a lost link */ } }); } catch (RejectedExecutionException ignored) { }
  }
  void close() { closed = true; out.shutdownNow(); try { if (udp != null) udp.close(); } catch (Exception ignored) { } try { if (tcp != null) tcp.close(); } catch (Exception ignored) { } try { if (usb != null) usb.close(); } catch (Exception ignored) { } }
}
