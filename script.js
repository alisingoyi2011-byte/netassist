/* =========================================
   NETASSIST
   COMPLETE APPLICATION ENGINE
   VERSION 3.0
========================================= */

"use strict";

/* ---------- CONFIGURATION ---------- */

const STORAGE = {
  bundle: "netassistBundle",
  usage: "netassistUsage",
  history: "netassistSpeedHistory",
  latest: "netassistLatestResult"
};

const $ = id => document.getElementById(id);

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function readJSON(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

/* ---------- SCREEN NAVIGATION ---------- */

window.showScreen = function (screenId) {
  document.querySelectorAll(".screen").forEach(screen => {
    screen.hidden = true;
  });

  const selected = $(screenId);

  if (!selected) {
    console.error("NetAssist screen not found:", screenId);
    return;
  }

  selected.hidden = false;

  if (screenId === "dashboardScreen") updateDashboard();
  if (screenId === "dataScreen") updateDataTracker();
  if (screenId === "historyScreen") renderHistory();
  if (screenId === "troubleshooterScreen") resetTroubleshooter();
};



/* ---------- DASHBOARD 2.0 ---------- */

function updateDashboard() {
  const latest = readJSON(STORAGE.latest, null);

  // NETWORK STATUS
  if (!navigator.onLine) {
    setText("dashboardStatus", "Device Offline");
    setText("dashboardDetails", "Your device reports no network connection.");
  } else {
    setText("dashboardStatus", "Network Available");
    setText(
      "dashboardDetails",
      latest
        ? "Latest recorded network performance is displayed below."
        : "Your device is online. Run a speed test to collect readings."
    );
  }

  // DEFAULT DASHBOARD VALUES
  setText("dashboardDownload", "--");
  setText("dashboardUpload", "--");
  setText("dashboardPing", "--");
  setText("dashboardHealth", "--");
  setText("dashboardLastTest", "No test yet");

  // DISPLAY LATEST SAVED RESULTS
  if (!latest) return;

  setText("dashboardDownload", Number(latest.download).toFixed(2));
  setText("dashboardUpload", Number(latest.upload).toFixed(2));
  setText("dashboardPing", latest.latency);
  setText("dashboardHealth", latest.health);

  setText(
    "dashboardLastTest",
    latest.date || "Previous test"
  );
}


/* ---------- CONNECTION TEST ---------- */

window.checkConnection = async function () {
  showScreen("connectionScreen");

  setText("connectionScreenStatus", "Testing connection...");
  setText("connectionResult", "Testing...");
  setText("connectionLatency", "-- ms");
  setText("connectionHealth", "Checking");
  setText("connectionMessage", "Contacting a test server...");

  if (!navigator.onLine) {
    setText("connectionScreenStatus", "Device Offline");
    setText("connectionResult", "Offline");
    setText("connectionHealth", "Unavailable");
    setText("connectionMessage", "Your device reports that it is offline.");
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const start = performance.now();

  try {
    const response = await fetch(
      "https://www.cloudflare.com/cdn-cgi/trace?check=" + Date.now(),
      {
        cache: "no-store",
        signal: controller.signal
      }
    );

    if (!response.ok) throw new Error("Server unavailable");

    const latency = Math.round(performance.now() - start);

    const rating =
      latency < 100 ? "Good" :
      latency < 250 ? "Fair" :
      "High latency";

    setText("connectionScreenStatus", "Internet reachable");
    setText("connectionResult", "Available");
    setText("connectionLatency", latency + " ms");
    setText("connectionHealth", rating);
    setText(
      "connectionMessage",
      "NetAssist reached its test server successfully. Response time: " +
      latency + " ms."
    );

  } catch (error) {
    setText("connectionScreenStatus", "Test unsuccessful");
    setText("connectionResult", "Not verified");
    setText("connectionHealth", "Unavailable");
    setText(
      "connectionMessage",
      "NetAssist could not reach its test server. Check your data connection and try again."
    );

  } finally {
    clearTimeout(timer);
  }
};

/* ---------- SPEED TEST ---------- */

window.showSpeedInfo = function () {
  $("speedConfirm").hidden = false;
};

window.cancelSpeedTest = function () {
  $("speedConfirm").hidden = true;
};

window.confirmSpeedTest = function () {
  $("speedConfirm").hidden = true;
  window.runSpeedTest();
};

function showSpeedError(message) {
  setText("speedValue", "Error");
  setText("speedStatus", message);
}

window.runSpeedTest = async function () {
  showScreen("speedScreen");

  setText("speedValue", "...");
  setText("downloadValue", "Testing");
  setText("uploadValue", "Waiting");
  setText("latencyValue", "Testing");
  setText("healthValue", "...");
  setText("speedStatus", "Measuring connection latency...");

  const timeout = 20000;

  async function timedFetch(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);

    try {
      return await fetch(url, {
        ...options,
        cache: "no-store",
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    // LATENCY

    const latencyStart = performance.now();

    const pingResponse = await timedFetch(
      "https://www.cloudflare.com/cdn-cgi/trace?ping=" + Date.now()
    );

    if (!pingResponse.ok) throw new Error("Latency test failed");

    await pingResponse.text();

    const latency = Math.round(performance.now() - latencyStart);

    setText("latencyValue", latency + " ms");
    setText("speedStatus", "Measuring download speed...");

    // DOWNLOAD: approximately 1 MB

    const downloadStart = performance.now();

    const downloadResponse = await timedFetch(
      "https://speed.cloudflare.com/__down?bytes=1000000&test=" + Date.now()
    );

    if (!downloadResponse.ok) throw new Error("Download test failed");

    const downloaded = await downloadResponse.arrayBuffer();
    const downloadSeconds = (performance.now() - downloadStart) / 1000;

    const download = (
      downloaded.byteLength * 8 / downloadSeconds / 1000000
    );

    setText("downloadValue", download.toFixed(2) + " Mbps");
    setText("speedValue", download.toFixed(2));
    setText("speedStatus", "Measuring upload speed...");

    // UPLOAD: approximately 256 KB

    const uploadBytes = 256000;
    const uploadStart = performance.now();

    const uploadResponse = await timedFetch(
      "https://speed.cloudflare.com/__up",
      {
        method: "POST",
        body: new Uint8Array(uploadBytes)
      }
    );

    if (!uploadResponse.ok) throw new Error("Upload test failed");

    const uploadSeconds = (performance.now() - uploadStart) / 1000;

    const upload = (
      uploadBytes * 8 / uploadSeconds / 1000000
    );

    // HEALTH SCORE

    let health = 100;

    if (download < 5) health -= 25;
    else if (download < 25) health -= 10;

    if (upload < 1) health -= 20;
    else if (upload < 5) health -= 10;

    if (latency >= 250) health -= 30;
    else if (latency >= 100) health -= 15;

    health = Math.max(0, health);

    const result = {
      download: Number(download.toFixed(2)),
      upload: Number(upload.toFixed(2)),
      latency,
      health,
      date: new Date().toLocaleString(),
      timestamp: Date.now()
    };

    // SAVE RESULTS

    const history = readJSON(STORAGE.history, []);
    history.unshift(result);
    history.splice(30);

    saveJSON(STORAGE.history, history);
    saveJSON(STORAGE.latest, result);

    // DISPLAY RESULTS

    setText("downloadValue", result.download + " Mbps");
    setText("uploadValue", result.upload + " Mbps");
    setText("latencyValue", result.latency + " ms");
    setText("healthValue", result.health + "/100");
    setText("speedValue", result.download.toFixed(2));

    const rating =
      health >= 90 ? "Excellent" :
      health >= 75 ? "Good" :
      health >= 50 ? "Fair" : "Poor";

    setText("speedStatus", "Test complete. Network rating: " + rating + ".");

    updateDashboard();

  } catch (error) {
    console.error("Speed test error:", error);

    showSpeedError(
      "The speed test could not finish. Check your connection and try again."
    );

    setText("uploadValue", "-- Mbps");
  }
};

/* ---------- SPEED HISTORY ---------- */

function renderHistory() {
  const history = readJSON(STORAGE.history, []);
  const list = $("speedHistoryList");

  setText("historyCount", history.length);

  if (!history.length) {
    setText("averageDownload", "0 Mbps");
    list.textContent = "No speed tests saved yet.";
    return;
  }

  const average = history.reduce(
    (sum, item) => sum + Number(item.download || 0),
    0
  ) / history.length;

  setText("averageDownload", average.toFixed(2) + " Mbps");

  list.replaceChildren();

  history.forEach((item, index) => {
    const card = document.createElement("article");
    card.className = "history-item";

    const heading = document.createElement("h3");
    heading.textContent = "Test " + (index + 1);

    const date = document.createElement("p");
    date.textContent = item.date || "Previous test";

    const details = document.createElement("p");
    details.textContent =
      "Download: " + item.download + " Mbps | " +
      "Upload: " + item.upload + " Mbps | " +
      "Latency: " + item.latency + " ms";

    const score = document.createElement("strong");
    score.textContent = "Health: " + item.health + "/100";

    card.append(heading, date, details, score);
    list.appendChild(card);
  });
}

/* ---------- DATA TRACKER ---------- */

function getUsageRecords() {
  const records = readJSON(STORAGE.usage, []);
  return Array.isArray(records) ? records : [];
}

function getBundle() {
  return Number(localStorage.getItem(STORAGE.bundle)) || 0;
}

window.setDataBundle = function () {
  const amount = Number($("bundleInput").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Please enter a valid bundle size in MB.");
    return;
  }

  localStorage.setItem(STORAGE.bundle, String(amount));

  updateDataTracker();
  alert("Bundle size saved.");
};

window.addDataUsage = function () {
  const amount = Number($("usageInput").value);

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Please enter a valid data amount in MB.");
    return;
  }

  const records = getUsageRecords();

  records.push({
    date: dateKey(),
    amount: amount
  });

  if (!saveJSON(STORAGE.usage, records)) {
    alert("Unable to save the usage record.");
    return;
  }

  $("usageInput").value = "";

  updateDataTracker();
  alert("Data usage recorded.");
};

function updateDataTracker() {
  const records = getUsageRecords();
  const bundle = getBundle();

  const used = records.reduce(
    (sum, record) => sum + Number(record.amount || 0),
    0
  );

  const remaining = Math.max(0, bundle - used);
  const percent = bundle > 0
    ? Math.min(100, (used / bundle) * 100)
    : 0;

  setText("dataUsed", used.toFixed(2) + " MB");
  setText("bundleDisplay", bundle > 0 ? bundle + " MB" : "Not set");
  setText("dataPercent", percent.toFixed(1) + "%");

  setText(
    "dataRemaining",
    bundle > 0
      ? remaining.toFixed(2) + " MB remaining"
      : "Set your bundle size to begin."
  );

  $("dataProgress").style.width = percent + "%";

  const today = new Date();
  const todayKey = dateKey(today);

  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  let todayTotal = 0;
  let weekTotal = 0;
  let monthTotal = 0;

  records.forEach(record => {
    const amount = Number(record.amount) || 0;
    const recordDate = new Date(record.date + "T00:00:00");

    if (record.date === todayKey) {
      todayTotal += amount;
    }

    if (recordDate >= weekStart && recordDate <= today) {
      weekTotal += amount;
    }

    if (recordDate >= monthStart && recordDate <= today) {
      monthTotal += amount;
    }
  });

  setText("todayUsage", todayTotal.toFixed(2) + " MB");
  setText("weeklyUsage", weekTotal.toFixed(2) + " MB");
  setText("monthlyUsage", monthTotal.toFixed(2) + " MB");

  renderDataGraph(records);
}

/* ---------- DATA GRAPH ---------- */

function renderDataGraph(records) {
  const graph = $("dataGraph");
  graph.replaceChildren();

  const days = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);

    const key = dateKey(date);

    const total = records
      .filter(record => record.date === key)
      .reduce((sum, record) => sum + Number(record.amount || 0), 0);

    days.push({
      label: date.toLocaleDateString(undefined, { weekday: "short" }),
      total
    });
  }

  const maximum = Math.max(1, ...days.map(day => day.total));

  days.forEach(day => {
    const column = document.createElement("div");
    column.className = "graph-column";

    const value = document.createElement("strong");
    value.textContent = day.total.toFixed(0) + " MB";

    const wrap = document.createElement("div");
    wrap.className = "graph-bar-wrap";

    const bar = document.createElement("div");
    bar.className = "graph-bar";
    bar.style.height = Math.max(3, (day.total / maximum) * 100) + "%";

    const label = document.createElement("small");
    label.textContent = day.label;

    wrap.appendChild(bar);
    column.append(value, wrap, label);
    graph.appendChild(column);
  });
}

/* ---------- TROUBLESHOOTER ---------- */

function resetTroubleshooter() {
  setText("troubleStatus", "Ready to analyse");
  setText("troubleScore", "--/100");
  setText("troubleDescription", "Analyse your latest saved speed-test result.");
  setText("troubleIssues", "No diagnosis performed yet.");
  setText("troubleSolutions", "Solutions will appear after analysis.");
  $("troubleProgress").style.width = "0%";
}

window.runTroubleshooter = function () {
  const latest = readJSON(STORAGE.latest, null);

  if (!latest) {
    setText("troubleStatus", "No test results");
    setText("troubleDescription", "Run a speed test before analysing your network.");
    setText("troubleIssues", "No recent speed-test information is available.");
    setText("troubleSolutions", "Run a speed test, then return here.");
    setText("troubleScore", "--/100");
    $("troubleProgress").style.width = "0%";
    return;
  }

  const issues = [];
  const solutions = [];

  if (latest.download < 5) {
    issues.push("Download speed is low.");
    solutions.push("Check your signal and try moving to a place with better reception.");
  }

  if (latest.upload < 1) {
    issues.push("Upload speed is low.");
    solutions.push("Check whether other devices or apps are using your connection.");
  }

  if (latest.latency >= 200) {
    issues.push("Response time is high.");
    solutions.push("Try again when the network is less busy.");
  }

  if (!issues.length) {
    issues.push("No major problems detected by this test.");
    solutions.push("Your measured connection looks reasonable. Keep monitoring it.");
  }

  setText("troubleStatus", "Analysis complete");
  setText("troubleScore", latest.health + "/100");
  setText(
    "troubleDescription",
    "Based on your latest speed test: " + latest.download + " Mbps download."
  );

  setText("troubleIssues", issues.join("\n"));
  setText("troubleSolutions", solutions.join("\n"));

  $("troubleIssues").style.whiteSpace = "pre-line";
  $("troubleSolutions").style.whiteSpace = "pre-line";
  $("troubleProgress").style.width = latest.health + "%";
};

/* ---------- STARTUP ---------- */

document.addEventListener("DOMContentLoaded", function () {
  console.log("NetAssist JavaScript loaded successfully.");

  updateDashboard();
  updateDataTracker();
});


/* =================================
   NETASSIST PWA REGISTRATION
================================= */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .then(registration => {
        console.log("NetAssist offline support registered.");
      })
      .catch(error => {
        console.error("Service worker registration failed:", error);
      });
  });
}

const CACHE_NAME = "netassist-v1";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./manifest.json"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(FILES_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache =>
            cache.put(event.request, copy)
          );
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
