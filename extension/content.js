(function() {
  const BACKEND_HTTP = "http://localhost:5001";
  const BACKEND_WS = "ws://localhost:5001/stream";

  const ctrl = document.createElement("div");
  ctrl.id = "meet-sum-floating";
  ctrl.innerHTML = `
    <div class="ms-card">
      <div class="ms-header">
        <div class="ms-title">Meet Summarizer</div>
        <button id="ms-close" class="ms-icon-btn" title="Close">✕</button>
      </div>
      <div class="ms-body">
        <div class="ms-status" id="ms-status">Idle</div>
        <div class="ms-actions">
          <button id="ms-start" class="ms-btn">Start</button>
          <button id="ms-stop" class="ms-btn ms-ghost" disabled>Stop</button>
          <button id="ms-summary" class="ms-btn ms-primary" disabled>Summarize</button>
        </div>
      </div>
    </div>
  `;
  document.documentElement.appendChild(ctrl);

  let meetingActive = false;
  let speakerTimer = null;
  let lastSpeaker = null;

  const startBtn = ctrl.querySelector("#ms-start");
  const stopBtn = ctrl.querySelector("#ms-stop");
  const sumBtn = ctrl.querySelector("#ms-summary");
  const statusEl = ctrl.querySelector("#ms-status");

  ctrl.querySelector("#ms-close").addEventListener("click", () => {
    ctrl.remove();
  });

  function updateStatus(text) {
    statusEl.textContent = text;
  }

  function nowTs() {
    return Date.now() / 1000.0;
  }

  function getActiveSpeakerName() {
    const speaking = Array.from(document.querySelectorAll('[aria-label*="is speaking"], [aria-label*="speaking"], [data-speaking="true"]'));
    if (speaking.length > 0) {
      const el = speaking[0];
      const label = el.getAttribute("aria-label") || el.getAttribute("data-self-name") || el.textContent || "";
      const m = label.match(/^([^,]+?)(?:,|\sis\s)/i);
      return (m && m[1]) ? m[1].trim() : label.trim();
    }
    const nameEls = document.querySelectorAll('[data-self-name], .ZjFb7c');
    for (const n of nameEls) {
      if (n.closest('[data-speaking="true"]')) {
        return n.getAttribute("data-self-name") || n.textContent.trim();
      }
    }
    return null;
  }

  function postSpeakerEvent(name) {
    if (!name) return;
    const payload = { name, ts: nowTs() };
    fetch(`${BACKEND_HTTP}/speaker_event`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }

  function startSpeakerWatcher() {
    if (speakerTimer) return;
    speakerTimer = setInterval(() => {
      const s = getActiveSpeakerName();
      if (s && s !== lastSpeaker) {
        lastSpeaker = s;
        postSpeakerEvent(s);
      }
    }, 500);
  }

  function stopSpeakerWatcher() {
    if (speakerTimer) {
      clearInterval(speakerTimer);
      speakerTimer = null;
    }
  }

  startBtn.addEventListener("click", async () => {
    if (meetingActive) return;
    meetingActive = true;
    updateStatus("Connecting...");
    startBtn.disabled = true;
    stopBtn.disabled = false;
    sumBtn.disabled = true;

    startSpeakerWatcher();

    chrome.runtime.sendMessage({
      type: "START_CAPTURE",
      payload: { tabId: 0, wsUrl: BACKEND_WS }
    }, (resp) => {
      if (resp?.ok) {
        updateStatus("Recording...");
      } else {
        updateStatus("Failed to start: " + (resp?.error || "unknown"));
        meetingActive = false;
        startBtn.disabled = false;
        stopBtn.disabled = true;
      }
    });
  });

  stopBtn.addEventListener("click", () => {
    if (!meetingActive) return;
    updateStatus("Stopping...");
    chrome.runtime.sendMessage({ type: "STOP_CAPTURE" }, () => {
      meetingActive = false;
      stopSpeakerWatcher();
      startBtn.disabled = false;
      stopBtn.disabled = true;
      sumBtn.disabled = false;
      updateStatus("Captured. Ready to summarize.");
    });
  });

  sumBtn.addEventListener("click", async () => {
    updateStatus("Transcribing + summarizing...");
    sumBtn.disabled = true;
    try {
      const res = await fetch(`${BACKEND_HTTP}/finalize`, { method: "POST" });
      const data = await res.json();
      console.log("Transcript:", data.transcript);
      console.log("Summary:", data.summary);
      alert(`Summary:\n\n${data.summary}\n\n---\nFinal Decision:\n${data.final_decision}\n\n(Open DevTools for full transcript)`);
      updateStatus("Done");
    } catch (e) {
      console.error(e);
      updateStatus("Error while summarizing");
    } finally {
      sumBtn.disabled = false;
    }
  });
})();
