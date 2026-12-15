package eco.blob.app;

import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import android.view.View;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "EcoHaptics")
public class EcoHapticsPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable finishRunnable;
    private Runnable rampEndRunnable;

    private Vibrator getVibrator() {
        Context ctx = getContext();
        if (ctx == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        //noinspection deprecation
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }

    private void vibrateEffect(VibrationEffect effect) {
        Vibrator v = getVibrator();
        if (v == null || !v.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            VibrationAttributes attrs = new VibrationAttributes.Builder()
                .setUsage(VibrationAttributes.USAGE_TOUCH)
                .build();
            v.vibrate(effect, attrs);
        } else {
            v.vibrate(effect);
        }
    }

    private void playOneShot(long durationMs, int amplitude) {
        Vibrator v = getVibrator();
        if (v == null || !v.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            int safeAmp = v.hasAmplitudeControl()
                ? Math.max(1, Math.min(255, amplitude))
                : VibrationEffect.DEFAULT_AMPLITUDE;
            vibrateEffect(VibrationEffect.createOneShot(durationMs, safeAmp));
        } else {
            //noinspection deprecation
            v.vibrate(durationMs);
        }
    }

    private void playWaveform(long[] timings, int[] amplitudes) {
        Vibrator v = getVibrator();
        if (v == null || !v.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (v.hasAmplitudeControl()) {
                vibrateEffect(VibrationEffect.createWaveform(timings, amplitudes, -1));
            } else {
                vibrateEffect(VibrationEffect.createWaveform(timings, -1));
            }
        } else {
            //noinspection deprecation
            v.vibrate(timings, -1);
        }
    }

    private void performViewFeedback(int constant) {
        if (getBridge() != null && getBridge().getWebView() != null) {
            View webView = getBridge().getWebView();
            webView.post(() -> webView.performHapticFeedback(
                constant,
                HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING
            ));
        }
    }

    @PluginMethod
    public void tap(PluginCall call) {
        String style = call.getString("style", "light");
        if ("heavy".equals(style)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrateEffect(VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK));
            } else {
                playOneShot(32, 235);
            }
        } else if ("rigid".equals(style)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrateEffect(VibrationEffect.createPredefined(VibrationEffect.EFFECT_HEAVY_CLICK));
            } else {
                playOneShot(24, 255);
            }
        } else if ("medium".equals(style)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrateEffect(VibrationEffect.createPredefined(VibrationEffect.EFFECT_CLICK));
            } else {
                playOneShot(22, 180);
            }
        } else {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrateEffect(VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK));
            } else {
                performViewFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                playOneShot(14, 110);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void notification(PluginCall call) {
        String type = call.getString("type", "success");
        if ("warning".equals(type)) {
            playWaveform(
                new long[]{0, 38, 75, 42},
                new int[]{0, 210, 0, 185}
            );
        } else if ("error".equals(type)) {
            playWaveform(
                new long[]{0, 40, 50, 40, 50, 60},
                new int[]{0, 255, 0, 255, 0, 255}
            );
        } else {
            playWaveform(
                new long[]{0, 24, 65, 36},
                new int[]{0, 175, 0, 255}
            );
        }
        call.resolve();
    }

    @PluginMethod
    public void captureLong(PluginCall call) {
        playOneShot(38, 255);
        call.resolve();
    }

    @PluginMethod
    public void startRamping(PluginCall call) {
        stopRampingInternal();
        double durationSec = call.getDouble("duration", 3.0);
        long totalMs = Math.max(400L, Math.round(durationSec * 1000.0));

        // Mirrors BlobIOS Eco.Haptics.startRamping:
        // Immediate shutter tactile confirmation + accelerating crescendo ticks over duration
        long[] tickTimesMs = new long[]{
            120, 400, 700, 980, 1240, 1480, 1700, 1900,
            2080, 2240, 2380, 2500, 2610, 2710, 2800, 2880, 2950
        };
        int[] tickAmps = new int[]{
            105, 122, 148, 173, 199, 217, 230, 242,
            255, 255, 255, 255, 255, 255, 255, 255, 255
        };

        // Build [on, off, on, off...] waveform with initial medium confirmation (28ms @ 215)
        // followed by accelerating pulses rising in intensity and duration
        int maxSteps = 0;
        for (long t : tickTimesMs) {
            if (t < totalMs) maxSteps++;
        }

        long[] timings = new long[2 + maxSteps * 2];
        int[] amplitudes = new int[2 + maxSteps * 2];

        timings[0] = 0;
        amplitudes[0] = 0;
        timings[1] = 28;
        amplitudes[1] = 215;

        long cursor = 28;
        for (int i = 0; i < maxSteps; i++) {
            long targetStart = tickTimesMs[i];
            long gap = Math.max(18L, targetStart - cursor);
            long pulseDur = Math.min(52L, 22L + i * 2L);
            int idx = 2 + i * 2;
            timings[idx] = gap;
            amplitudes[idx] = Math.max(40, Math.min(180, 50 + i * 8));
            timings[idx + 1] = pulseDur;
            amplitudes[idx + 1] = tickAmps[i];
            cursor = targetStart + pulseDur;
        }

        playWaveform(timings, amplitudes);

        rampEndRunnable = () -> {
            rampEndRunnable = null;
        };
        mainHandler.postDelayed(rampEndRunnable, totalMs + 50);
        call.resolve();
    }

    @PluginMethod
    public void stopRamping(PluginCall call) {
        stopRampingInternal();
        call.resolve();
    }

    @PluginMethod
    public void stopRampingWithFinish(PluginCall call) {
        stopRampingInternal();
        // Mirrors BlobIOS Eco.Haptics.stopRampingWithFinish():
        // success + heavy impact + 75ms later rigid impact
        playWaveform(
            new long[]{0, 24, 55, 38, 75, 30},
            new int[]{0, 180, 0, 255, 0, 255}
        );
        call.resolve();
    }

    @PluginMethod
    public void playPaymentSuccessFeedback(PluginCall call) {
        stopRampingInternal();
        playWaveform(
            new long[]{0, 30, 35, 175, 45, 38, 90, 42},
            new int[]{0, 255, 190, 255, 0, 255, 0, 240}
        );
        call.resolve();
    }

    private void stopRampingInternal() {
        if (finishRunnable != null) {
            mainHandler.removeCallbacks(finishRunnable);
            finishRunnable = null;
        }
        if (rampEndRunnable != null) {
            mainHandler.removeCallbacks(rampEndRunnable);
            rampEndRunnable = null;
        }
        Vibrator v = getVibrator();
        if (v != null) {
            v.cancel();
        }
    }
}
