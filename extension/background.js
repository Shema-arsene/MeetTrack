let mediaRecorder = null;
let ws = null;
let capturing = false;
let currentTabId = null;

async function startCapture(tabId, wsUrl) {
  if (capturing) return;
  capturing = true;
  currentTabId = tabId;

  try {
    const stream = await chrome.tabCapture.capture({
      audio: true,
      video: false,
      audioConstraints: {
        mandatory: {
          chromeMediaSource: 'tab'
        }
      }
    });

    if (!stream) throw new Error("Tab capture failed. Ensure you start it from the Meet tab.");

    ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";

    ws.onopen = () => {
      console.log("[Meet Summarizer] WS connected");
      mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0 && ws && ws.readyState === 1) {
          e.data.arrayBuffer().then(buf => ws.send(buf));
        }
      };
      mediaRecorder.onstop = () => {
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify({ type: "done" }));
        }
        ws = null;
        mediaRecorder = null;
        capturing = false;
      };
      mediaRecorder.start(1000); 
    };

    ws.onclose = () => {
      console.log("[Meet Summarizer] WS closed");
    };
    ws.onerror = (err) => {
      console.error("[Meet Summarizer] WS error", err);
    };

  } catch (err) {
    console.error("startCapture error:", err);
    capturing = false;
    throw err;
  }
}

async function stopCapture() {
  if (!capturing) return;
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }
  capturing = false;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log("[BG] Got message:", msg);

  if (msg?.type === "START_CAPTURE") {
    if (capturing) {
      console.warn("[BG] Already capturing");
      sendResponse({ ok: false, error: "Already capturing" });
      return true;
    }

    const { wsUrl } = msg.payload;
    console.log("[BG] Starting tabCapture...");

    chrome.tabCapture.capture({ audio: true, video: false }, (stream) => {
      if (chrome.runtime.lastError || !stream) {
        console.error("[BG] Capture failed:", chrome.runtime.lastError);
        sendResponse({
          ok: false,
          error: chrome.runtime.lastError?.message || "Failed to capture"
        });
        return;
      }

      ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";

      ws.onopen = () => {
        console.log("[BG] WS connected ✅");
        mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm;codecs=opus" });

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0 && ws && ws.readyState === 1) {
            e.data.arrayBuffer().then((buf) => ws.send(buf));
          }
        };

        mediaRecorder.onstop = () => {
          console.log("[BG] MediaRecorder stopped");
          if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify({ type: "done" }));
          }
          ws.close();
          ws = null;
          mediaRecorder = null;
          capturing = false;
        };

        mediaRecorder.start(1000);
        capturing = true;
        console.log("[BG] Started recording 🎙️");
        sendResponse({ ok: true });
      };

      ws.onerror = (err) => {
        console.error("[BG] WS error:", err);
        sendResponse({ ok: false, error: "WebSocket error" });
      };

      ws.onclose = () => {
        console.log("[BG] WS closed");
      };
    });

    return true;
  }

  if (msg?.type === "STOP_CAPTURE") {
    console.log("[BG] Stop requested");
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }
    capturing = false;
    sendResponse({ ok: true });
    return true;
  }
});