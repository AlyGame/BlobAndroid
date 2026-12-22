package eco.blob.app;

import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.MappedByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "WasteDetection")
public class WasteDetectionPlugin extends Plugin {
    private static final String MODEL_FILE = "litter_model.tflite";
    private static final int INPUT_SIZE = 960;
    private static final float CONF_THRESHOLD = 0.60f;
    private static final float IOU_THRESHOLD = 0.45f;
    private static final float INV_255 = 1.0f / 255.0f;

    private WasteHapticsEngine scanHaptics;

    @PluginMethod
    public void startScanFeedback(PluginCall call) {
        if (scanHaptics == null) scanHaptics = new WasteHapticsEngine(getContext(), null);
        scanHaptics.startScanFeedback();
        call.resolve();
    }

    @PluginMethod
    public void stopScanFeedback(PluginCall call) {
        if (scanHaptics != null) scanHaptics.stop();
        call.resolve();
    }

    private final Object inferenceLock = new Object();
    private Interpreter interpreter;
    private ByteBuffer inputBuffer;
    private FloatBuffer inputFloatBuffer;
    private int[] pixelBuffer;
    private float[] floatInputArray;
    private float[][][] outputBuffer;

    private Interpreter createInterpreter() throws IOException {
        Interpreter.Options options = new Interpreter.Options();
        int threads = Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors()));
        options.setNumThreads(threads);
        options.setUseXNNPACK(true);
        return new Interpreter(loadModelFile(), options);
    }

    private void ensureBuffers() {
        int pixelCount = INPUT_SIZE * INPUT_SIZE;
        if (inputBuffer == null) {
            inputBuffer = ByteBuffer.allocateDirect(4 * pixelCount * 3);
            inputBuffer.order(ByteOrder.nativeOrder());
            inputFloatBuffer = inputBuffer.asFloatBuffer();
        }
        if (pixelBuffer == null) {
            pixelBuffer = new int[pixelCount];
        }
        if (floatInputArray == null) {
            floatInputArray = new float[pixelCount * 3];
        }
    }

    @Override
    public void load() {
        try {
            interpreter = createInterpreter();
            ensureBuffers();
        } catch (Exception e) {
            interpreter = null;
        }
    }

    private MappedByteBuffer loadModelFile() throws IOException {
        AssetFileDescriptor fileDescriptor = getContext().getAssets().openFd(MODEL_FILE);
        FileInputStream inputStream = new FileInputStream(fileDescriptor.getFileDescriptor());
        FileChannel fileChannel = inputStream.getChannel();
        long startOffset = fileDescriptor.getStartOffset();
        long declaredLength = fileDescriptor.getDeclaredLength();
        return fileChannel.map(FileChannel.MapMode.READ_ONLY, startOffset, declaredLength);
    }

    @PluginMethod
    public void detect(PluginCall call) {
        String imageData = call.getString("image");
        if (imageData == null || imageData.isEmpty()) {
            call.reject("Missing image data");
            return;
        }

        if (interpreter == null) {
            try {
                interpreter = createInterpreter();
                ensureBuffers();
            } catch (Exception e) {
                call.reject("Failed to load local TFLite model: " + e.getMessage());
                return;
            }
        }

        Bitmap bitmap = null;
        Bitmap resized = null;
        try {
            String base64 = imageData;
            int commaIdx = imageData.indexOf(',');
            if (commaIdx != -1) {
                base64 = imageData.substring(commaIdx + 1);
            }
            byte[] decoded = Base64.decode(base64, Base64.DEFAULT);
            bitmap = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
            if (bitmap == null) {
                call.reject("Could not decode image");
                return;
            }

            resized = (bitmap.getWidth() == INPUT_SIZE && bitmap.getHeight() == INPUT_SIZE)
                    ? bitmap
                    : Bitmap.createScaledBitmap(bitmap, INPUT_SIZE, INPUT_SIZE, true);

            int dim1;
            int dim2;
            float[][][] output;
            synchronized (inferenceLock) {
                ensureBuffers();
                resized.getPixels(pixelBuffer, 0, INPUT_SIZE, 0, 0, INPUT_SIZE, INPUT_SIZE);
                int outIdx = 0;
                for (int i = 0; i < pixelBuffer.length; i++) {
                    int pixel = pixelBuffer[i];
                    floatInputArray[outIdx++] = ((pixel >> 16) & 0xFF) * INV_255;
                    floatInputArray[outIdx++] = ((pixel >> 8) & 0xFF) * INV_255;
                    floatInputArray[outIdx++] = (pixel & 0xFF) * INV_255;
                }
                inputFloatBuffer.rewind();
                inputFloatBuffer.put(floatInputArray);
                inputBuffer.rewind();

                int[] outShape = interpreter.getOutputTensor(0).shape();
                // Expected [1, 5, N] or [1, N, 5]
                dim1 = outShape[1];
                dim2 = outShape[2];
                if (outputBuffer == null || outputBuffer[0].length != dim1 || outputBuffer[0][0].length != dim2) {
                    outputBuffer = new float[1][dim1][dim2];
                }
                output = outputBuffer;
                interpreter.run(inputBuffer, output);
            }

            List<Detection> raw = new ArrayList<>();
            int confidentCount = 0;
            boolean channelsFirst = dim1 <= dim2; // [1, 5, N]
            int numBoxes = channelsFirst ? dim2 : dim1;

            for (int i = 0; i < numBoxes; i++) {
                float cx = channelsFirst ? output[0][0][i] : output[0][i][0];
                float cy = channelsFirst ? output[0][1][i] : output[0][i][1];
                float w = channelsFirst ? output[0][2][i] : output[0][i][2];
                float h = channelsFirst ? output[0][3][i] : output[0][i][3];
                float conf = channelsFirst ? output[0][4][i] : output[0][i][4];

                if (conf < CONF_THRESHOLD) continue;
                confidentCount++;

                // Normalize to [0, 1] if coordinates are in pixel space (> 1.5)
                if (cx > 1.5f || cy > 1.5f || w > 1.5f || h > 1.5f) {
                    cx /= INPUT_SIZE;
                    cy /= INPUT_SIZE;
                    w /= INPUT_SIZE;
                    h /= INPUT_SIZE;
                }

                float x1 = Math.max(0f, cx - w / 2f);
                float y1 = Math.max(0f, cy - h / 2f);
                float x2 = Math.min(1f, cx + w / 2f);
                float y2 = Math.min(1f, cy + h / 2f);
                raw.add(new Detection(conf, x1, y1, x2, y2));
            }

            List<Detection> finalDetections = nms(raw, IOU_THRESHOLD);
            if ((getContext().getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
                Log.d("WasteDetection", "raw=" + numBoxes + " conf=" + confidentCount + " nms=" + finalDetections.size());
            }
            int pollutionScore = calculatePollutionScore(finalDetections);
            int score = mapToTenScale(pollutionScore, finalDetections.isEmpty());

            JSArray detectionsArray = new JSArray();
            for (Detection det : finalDetections) {
                JSArray box = new JSArray();
                box.put(det.x1);
                box.put(det.y1);
                box.put(det.x2);
                box.put(det.y2);

                JSObject item = new JSObject();
                item.put("label", det.label);
                item.put("confidence", det.confidence);
                item.put("box", box);
                detectionsArray.put(item);
            }

            JSObject result = new JSObject();
            result.put("score", score);
            result.put("pollutionScore", pollutionScore);
            result.put("detections", detectionsArray);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Local inference failed: " + e.getMessage());
        } finally {
            if (resized != null && resized != bitmap && !resized.isRecycled()) {
                resized.recycle();
            }
            if (bitmap != null && !bitmap.isRecycled()) {
                bitmap.recycle();
            }
        }
    }

    /**
     * Exact dynamic pollution score (15...95) ported from BlobIOS/blob/MachineLearning.swift.
     */
    private static int calculatePollutionScore(List<Detection> detections) {
        if (detections.isEmpty()) return 15;

        int baseScore = 20;
        for (Detection d : detections) {
            String lower = d.label.toLowerCase();
            if (lower.contains("battery") || lower.contains("broken glass")) {
                baseScore += 35; // Hazardous waste
            } else if (lower.contains("plastic") || lower.contains("bottle") || lower.contains("foil")) {
                baseScore += 20; // Persistent plastic / aluminium
            } else if (lower.contains("cigarette")) {
                baseScore += 15;
            } else {
                baseScore += 12; // Packaging, cartons, cans, general litter
            }
        }
        return Math.min(95, Math.max(20, baseScore));
    }

    /**
     * Maps BlobIOS 15...95 pollution score into the app's 1...10 scale.
     */
    private static int mapToTenScale(int pollutionScore, boolean isEmpty) {
        if (isEmpty) return 1;
        return Math.max(1, Math.min(10, Math.round(pollutionScore / 10.0f)));
    }

    private static List<Detection> nms(List<Detection> boxes, float iouThreshold) {
        Collections.sort(boxes, (a, b) -> Float.compare(b.confidence, a.confidence));
        List<Detection> selected = new ArrayList<>();
        boolean[] suppressed = new boolean[boxes.size()];
        for (int i = 0; i < boxes.size(); i++) {
            if (suppressed[i]) continue;
            Detection a = boxes.get(i);
            selected.add(a);
            for (int j = i + 1; j < boxes.size(); j++) {
                if (suppressed[j]) continue;
                Detection b = boxes.get(j);
                if (a.label.equals(b.label) && iou(a, b) > iouThreshold) {
                    suppressed[j] = true;
                }
            }
        }
        return selected;
    }

    private static float iou(Detection a, Detection b) {
        float interX1 = Math.max(a.x1, b.x1);
        float interY1 = Math.max(a.y1, b.y1);
        float interX2 = Math.min(a.x2, b.x2);
        float interY2 = Math.min(a.y2, b.y2);
        float interW = Math.max(0f, interX2 - interX1);
        float interH = Math.max(0f, interY2 - interY1);
        float interArea = interW * interH;
        float areaA = Math.max(0f, a.x2 - a.x1) * Math.max(0f, a.y2 - a.y1);
        float areaB = Math.max(0f, b.x2 - b.x1) * Math.max(0f, b.y2 - b.y1);
        float union = areaA + areaB - interArea;
        return union > 0f ? interArea / union : 0f;
    }

    private static final class Detection {
        final String label;
        final float confidence, x1, y1, x2, y2;

        Detection(float confidence, float x1, float y1, float x2, float y2) {
            this("litter", confidence, x1, y1, x2, y2);
        }

        Detection(String label, float confidence, float x1, float y1, float x2, float y2) {
            this.label = label;
            this.confidence = confidence;
            this.x1 = x1;
            this.y1 = y1;
            this.x2 = x2;
            this.y2 = y2;
        }
    }
}
