document.getElementById("save").addEventListener("click", async () => {
  const url = document.getElementById("backend-url").value || "http://localhost:5001";
  await chrome.storage.sync.set({ backendUrl: url });
  alert("Saved!");
});
