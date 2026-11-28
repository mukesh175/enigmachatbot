/**
 * LeadBot embeddable widget — flow engine.
 * Usage: <script src="https://yourdomain.com/widget.js" data-embed-key="XXXX" async></script>
 *
 * Two modes, decided by whether the campaign has botConfig.flow configured:
 *
 * 1. FLOW MODE (guided): botConfig.flow is an array of steps:
 *    { id, type: "message"|"choice"|"contact", message, image?, options?: [{label,value,next?}], next? }
 *    - "message": shows text (+ optional image), auto-advances after a short delay
 *    - "choice": shows buttons for each option; clicking advances to that option's `next`
 *      (or the step's own `next`, or index+1)
 *    - "contact": shows email + WhatsApp inputs, submits as a lead, then a thank-you message
 *    A back button lets the visitor revisit their previous step.
 *
 * 2. FREEFORM MODE (fallback): no flow configured — falls back to open text chat
 *    powered by the LLM, same as the earlier version.
 */
(function () {
  var scriptTag = document.currentScript;
  var embedKey = scriptTag.getAttribute("data-embed-key");
  var API_BASE = new URL(scriptTag.src).origin;

  if (!embedKey) {
    console.error("[LeadBot] Missing data-embed-key attribute on script tag.");
    return;
  }

  var state = {
    conversationId: null,
    open: false,
    started: false,
    heartbeatInterval: null,
    flow: null,
    mode: "custom",
    quickReplies: [],
    stepHistory: [], // stack of step indices visited, for the back button
    currentIndex: 0,
  };

  // ---- Host + Shadow root ----
  var POSITION = (scriptTag.getAttribute("data-position") || "").toLowerCase();

  var host = document.createElement("div");
  host.id = "leadbot-widget-host";
  var sideStyle = POSITION === "bottom-left" ? "left:20px;" : "right:20px;";
  host.style.cssText = "position:fixed;bottom:20px;" + sideStyle + "z-index:999999;";
  document.body.appendChild(host);
  var shadow = host.attachShadow({ mode: "open" });

  var style = document.createElement("style");
  style.textContent = [
    "*{box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;}",
    ".bubble{width:56px;height:56px;border-radius:50%;background:var(--lb-theme,#ed5e4e);color:#fff;",
    "display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.25);",
    "font-size:24px;border:none;transition:transform .15s;position:relative;}",
    ".bubble:hover{transform:scale(1.05);}",
    ".bubble::after{content:'';position:absolute;inset:0;border-radius:50%;",
    "box-shadow:0 0 0 0 var(--lb-theme,#ed5e4e);animation:lb-pulse 2.2s infinite;pointer-events:none;}",
    ".bubble.pill{width:auto;height:52px;padding:0 22px 0 18px;border-radius:999px;gap:9px;font-size:15px;font-weight:700;",
    "border:2px solid rgba(255,255,255,.85);outline:2px solid var(--lb-theme,#ed5e4e);}",
    ".bubble.pill::after{border-radius:999px;}",
    ".bubble.pill.textonly{padding:0 24px;}",
    ".bubble .lb-ico{display:inline-flex;width:20px;height:20px;align-items:center;justify-content:center;}",
    ".bubble .lb-ico img{width:20px;height:20px;border-radius:50%;object-fit:cover;}",
    ".lb-pin{background:#fff;border:1px solid #ece8df;border-radius:14px;padding:12px;margin:6px 0;display:flex;flex-direction:column;gap:8px;max-width:88%;}",
    ".lb-pin p{margin:0;font-size:12px;color:#666;}",
    ".lb-pin p span{color:#999;font-size:11px;}",
    ".lb-pin textarea{padding:9px 10px;border:1px solid #ddd;border-radius:10px;font-size:14px;outline:none;font-family:inherit;resize:none;}",
    ".lb-pin>input{padding:9px 10px;border:1px solid #ddd;border-radius:10px;font-size:14px;outline:none;}",
    ".lb-pin .go{padding:10px 12px;}",
    ".lb-pin .row{display:flex;gap:6px;}",
    ".lb-pin input{flex:1;min-width:0;padding:9px 10px;border:1px solid #ddd;border-radius:10px;font-size:14px;outline:none;}",
    ".lb-pin button{border:none;border-radius:10px;padding:0 12px;font-size:13px;font-weight:600;cursor:pointer;}",
    ".lb-pin .go{background:var(--lb-theme,#ed5e4e);color:#fff;}",
    ".lb-pin .gps{background:#f4f1ea;color:#333;padding:9px 12px;text-align:left;}",
    ".lb-pin .skip{background:transparent;color:#888;padding:2px 0;align-self:flex-start;font-weight:500;text-decoration:underline;}",
    ".lb-proj{margin:8px 0 4px;}",
    ".lb-proj h4{margin:0 0 8px;font-size:13px;font-weight:700;color:#222;}",
    ".lb-proj .track{display:flex;gap:10px;overflow-x:auto;padding:4px 2px 10px;scroll-snap-type:x mandatory;}",
    ".lb-proj .track::-webkit-scrollbar{height:4px;}.lb-proj .track::-webkit-scrollbar-thumb{background:#ddd;border-radius:4px;}",
    ".lb-card{flex:0 0 150px;scroll-snap-align:start;background:#fff;border-radius:14px;overflow:hidden;text-decoration:none;color:#222;box-shadow:0 4px 14px rgba(0,0,0,.12);border:1px solid #eee;transition:transform .15s;}",
    ".lb-card:hover{transform:translateY(-3px);}",
    ".lb-card .im{width:100%;height:100px;background:#f1eee6 center/cover no-repeat;}",
    ".lb-card .bd{padding:8px 10px 10px;}",
    ".lb-card .nm{font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
    ".lb-card .tg{font-size:11px;color:#777;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
    ".lb-card .vw{display:inline-block;margin-top:6px;font-size:11px;font-weight:700;color:var(--lb-theme,#ed5e4e);}",
    "@keyframes lb-pulse{0%{box-shadow:0 0 0 0 rgba(237,94,78,.55);}70%{box-shadow:0 0 0 14px rgba(237,94,78,0);}100%{box-shadow:0 0 0 0 rgba(237,94,78,0);}}",
    ".teaser{position:absolute;bottom:66px;right:0;background:#fff;color:#222;padding:14px 32px 14px 16px;",
    "border-radius:16px 16px 4px 16px;box-shadow:0 6px 24px rgba(0,0,0,.2);font-size:14px;line-height:1.45;",
    "width:230px;display:none;animation:lb-pop .25s ease-out;}",
    ".teaser.show{display:block;}",
    ".wrapper.lb-left .teaser{right:auto;left:0;border-radius:16px 16px 16px 4px;}",
    "@keyframes lb-pop{from{opacity:0;transform:translateY(6px) scale(.95);}to{opacity:1;transform:translateY(0) scale(1);}}",
    ".teaser .teaserClose{position:absolute;top:8px;right:8px;background:#f2f2f2;border:none;",
    "border-radius:50%;width:20px;height:20px;display:flex;align-items:center;justify-content:center;",
    "cursor:pointer;font-size:13px;color:#888;line-height:1;padding:0;}",
    ".panel{display:none;flex-direction:column;width:340px;height:480px;background:#fff;border-radius:16px;",
    "box-shadow:0 12px 40px rgba(0,0,0,.28);position:absolute;bottom:68px;right:0;overflow:hidden;}",
    ".panel.open{display:flex;}",
    ".wrapper.lb-left .panel{right:auto;left:0;}",
    ".header{background:var(--lb-theme,#ed5e4e);color:#fff;padding:14px 12px;font-size:14px;font-weight:600;",
    "display:flex;align-items:center;gap:8px;}",
    ".header .hTitle{flex:1;display:flex;flex-direction:column;line-height:1.2;}",
    ".hStatus{font-size:11px;font-weight:500;opacity:.85;display:flex;align-items:center;gap:5px;margin-top:2px;}",
    ".hStatus i{width:7px;height:7px;border-radius:50%;background:#34d399;display:inline-block;}",
    ".chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}",
    ".chip{background:#fff;border:1px solid #e5e3ee;color:#1b1a55;padding:7px 12px;border-radius:999px;font-size:12px;cursor:pointer;font-weight:500;}",
    ".chip:hover{border-color:var(--lb-theme,#ed5e4e);color:var(--lb-theme,#ed5e4e);}",
    ".backBtn,.closeBtn{background:rgba(255,255,255,.18);border:none;color:#fff;width:26px;height:26px;",
    "border-radius:8px;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:14px;",
    "flex-shrink:0;}",
    ".backBtn:disabled{opacity:0;pointer-events:none;}",
    ".messages{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#faf9ff;}",
    ".msg{max-width:82%;padding:9px 13px;border-radius:12px;font-size:13px;line-height:1.45;}",
    ".msg.bot{background:#eee7ff;color:#2c1670;align-self:flex-start;}",
    ".msg.visitor{background:var(--lb-theme,#ed5e4e);color:#fff;align-self:flex-end;}",
    ".stepImage{width:100%;border-radius:12px;margin-bottom:4px;max-height:160px;object-fit:cover;}",
    ".optionsWrap{display:flex;flex-direction:column;gap:8px;margin-top:4px;}",
    ".optionBtn{background:#fff;border:1.5px solid var(--lb-theme,#ed5e4e);color:var(--lb-theme,#ed5e4e);",
    "padding:9px 14px;border-radius:10px;font-size:13px;cursor:pointer;text-align:left;font-weight:500;",
    "transition:background .15s;}",
    ".optionBtn:hover{background:#f2f0ff;}",
    ".contactForm{display:flex;flex-direction:column;gap:8px;margin-top:6px;}",
    ".contactForm input{padding:10px 12px;border:1.5px solid #ddd;border-radius:10px;font-size:13px;outline:none;}",
    ".contactForm input:focus{border-color:var(--lb-theme,#ed5e4e);}",
    ".contactForm button{background:var(--lb-theme,#ed5e4e);color:#fff;border:none;padding:10px;border-radius:10px;",
    "font-size:13px;font-weight:600;cursor:pointer;}",
    ".inputRow{display:flex;border-top:1px solid #eee;}",
    ".inputRow input{flex:1;border:none;padding:12px;font-size:13px;outline:none;}",
    ".inputRow button{border:none;background:var(--lb-theme,#ed5e4e);color:#fff;padding:0 16px;cursor:pointer;font-size:13px;}",
    /* --- Zappy-style look --- */
    ".panel{width:360px;height:560px;border-radius:22px;background:#fff;box-shadow:0 18px 50px rgba(0,0,0,.28);}",
    ".header{background:linear-gradient(135deg,var(--lb-theme,#ed5e4e) 0%,color-mix(in srgb,var(--lb-theme,#ed5e4e) 55%,#000) 100%);padding:18px 16px 22px;font-size:15px;border-radius:0 0 22px 22px;}",
    ".header .hLogo{width:38px;height:38px;flex:0 0 38px;border-radius:50%;object-fit:cover;background:#fff;padding:3px;margin-right:10px;}",
    ".backBtn:disabled{display:none;}",
    ".backBtn,.closeBtn{background:rgba(255,255,255,.2);border-radius:50%;width:30px;height:30px;}",
    ".messages{background:#fff;padding:16px;gap:12px;}",
    ".msg{font-size:14px;padding:11px 15px;border-radius:18px;}",
    ".msg.bot{background:#f5f3f0;color:#222;border-bottom-left-radius:6px;}",
    ".msg.visitor{border-bottom-right-radius:6px;box-shadow:0 3px 10px rgba(0,0,0,.12);}",
    ".chips{flex-wrap:nowrap;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none;}",
    ".chips::-webkit-scrollbar{display:none;}",
    ".chip{flex:0 0 auto;border:1px solid #e6e1da;color:#333;padding:9px 14px;font-size:13px;box-shadow:0 1px 3px rgba(0,0,0,.05);}",
    ".optionBtn{border-radius:999px;border:1px solid #e6e1da;color:#333;padding:10px 16px;}",
    ".optionBtn:hover{border-color:var(--lb-theme,#ed5e4e);color:var(--lb-theme,#ed5e4e);background:#fff;}",
    ".inputRow{border-top:none;margin:6px 12px 4px;background:#f5f3f0;border-radius:999px;padding:5px 5px 5px 16px;align-items:center;gap:6px;}",
    ".inputRow input{background:transparent;padding:9px 0;font-size:14px;}",
    ".inputRow button{width:38px;height:38px;padding:0;border-radius:50%;flex-shrink:0;font-size:15px;display:flex;align-items:center;justify-content:center;}",
    ".lb-foot{text-align:center;font-size:11px;color:#999;padding:4px 0 10px;}",
    "@media (max-width:420px){.panel{width:calc(100vw - 24px);height:calc(100vh - 110px);}}",
  ].join("");
  shadow.appendChild(style);

  var wrapper = document.createElement("div");
  wrapper.className = "wrapper" + (POSITION === "bottom-left" ? " lb-left" : "");
  wrapper.style.position = "relative";
  shadow.appendChild(wrapper);

  var bubble = document.createElement("button");
  bubble.className = "bubble";
  bubble.innerHTML = "💬";
  wrapper.appendChild(bubble);

  var teaser = document.createElement("div");
  teaser.className = "teaser";
  teaser.innerHTML =
    '<span id="lb-teaser-text">Hello 👋 How can I help you?</span>' +
    '<button class="teaserClose" id="lb-teaser-close">&times;</button>';
  wrapper.appendChild(teaser);

  var panel = document.createElement("div");
  panel.className = "panel";
  panel.innerHTML =
    '<div class="header"><button class="backBtn" id="lb-back" disabled>&#8592;</button><span class="hTitle"><b id="lb-header-text">Chat with us</b><small class="hStatus"><i></i>Online · replies instantly</small></span><button class="closeBtn" id="lb-close">&times;</button></div>' +
    '<div class="messages" id="lb-messages"></div>' +
    '<div class="inputRow" id="lb-inputRow">' +
    '<input id="lb-input" type="text" placeholder="Ask anything..." />' +
    '<button id="lb-send" aria-label="Send">&#10148;</button>' +
    "</div>" +
    '<div class="lb-foot">&#9889; AI powered</div>';
  wrapper.appendChild(panel);

  var messagesEl = panel.querySelector("#lb-messages");
  var inputRow = panel.querySelector("#lb-inputRow");
  var inputEl = panel.querySelector("#lb-input");
  var sendBtn = panel.querySelector("#lb-send");
  var backBtn = panel.querySelector("#lb-back");
  var closeBtn = panel.querySelector("#lb-close");

  function clearMessages() {
    messagesEl.innerHTML = "";
  }

  function addBotBubble(text, imageUrl) {
    if (imageUrl) {
      var img = document.createElement("img");
      img.className = "stepImage";
      img.src = imageUrl;
      messagesEl.appendChild(img);
    }
    var div = document.createElement("div");
    div.className = "msg bot";
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addVisitorBubble(text) {
    var div = document.createElement("div");
    div.className = "msg visitor";
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function logAnswer(payload) {
    fetch(API_BASE + "/api/chat/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ conversationId: state.conversationId }, payload)),
    }).catch(function () {});
  }

  function findStepIndexById(id) {
    for (var i = 0; i < state.flow.length; i++) {
      if (state.flow[i].id === id) return i;
    }
    return -1;
  }

  function hideInputUnlessHybrid() {
    inputRow.style.display = state.mode === "hybrid" ? "flex" : "none";
  }

  function flowFinished(text) {
    addBotBubble(text);
    if (state.pendingAfterContact) {
      state.pendingAfterContact = false;
      setTimeout(afterContactCaptured, 500);
    }
    if (state.mode === "hybrid") {
      setTimeout(function () {
        addBotBubble("Have any other question? Just type it below 👇");
        inputRow.style.display = "flex";
        renderQuickReplies();
      }, 500);
    }
  }

  function renderQuickReplies() {
    if (!state.quickReplies.length) return;
    var old = messagesEl.querySelector(".chips");
    if (old) old.remove();
    var wrap = document.createElement("div");
    wrap.className = "chips";
    state.quickReplies.forEach(function (q) {
      var c = document.createElement("button");
      c.className = "chip";
      c.textContent = q;
      c.addEventListener("click", function () {
        wrap.remove();
        inputEl.value = q;
        sendFreeformMessage();
      });
      wrap.appendChild(c);
    });
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function escapeHtml(t) {
    return String(t || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Runs once after the visitor shares a phone number: optional pincode
  // (never required, "Skip" always works), then the brand's other projects.
  function afterContactCaptured() {
    if (state.afterContactDone) return;
    state.afterContactDone = true;
    if (state.collectPincode) askPincode(thankThenProjects);
    else showProjects();
  }

  // After the address step (saved or skipped): a thank-you, then the projects.
  function thankThenProjects() {
    setTimeout(function () {
      addBotBubble("Thank you! 🙏 Our team will get in touch with you shortly.");
      setTimeout(showProjects, 600);
    }, 400);
  }

  function askPincode(done) {
    // Current-address form. The autocomplete tokens let the visitor's own browser
    // (Chrome / Google account, Safari / iPhone, Samsung) offer the address they
    // saved on their device — one tap fills it, nothing is fetched without them.
    var box = document.createElement("form");
    box.className = "lb-pin";
    box.setAttribute("autocomplete", "on");
    box.innerHTML =
      "<p>🏠 Share your current address <b>(optional)</b><br><span>Tap a field to use the address saved on your phone</span></p>" +
      '<textarea name="street-address" autocomplete="street-address" rows="2" placeholder="House no, street, area"></textarea>' +
      '<div class="row"><input name="postal-code" autocomplete="postal-code" inputmode="numeric" maxlength="6" placeholder="Pincode" />' +
      '<input name="address-level2" autocomplete="address-level2" placeholder="City" /></div>' +
      '<input name="address-level1" autocomplete="address-level1" placeholder="State" />' +
      '<button type="submit" class="go">Save address</button>' +
      (navigator.geolocation ? '<button type="button" class="gps">📍 Use my current location</button>' : "") +
      '<button type="button" class="skip">Skip</button>';
    messagesEl.appendChild(box);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    var streetEl = box.querySelector("textarea");
    var inp = box.querySelector('[name="postal-code"]');
    var cityEl = box.querySelector('[name="address-level2"]');
    var stateEl = box.querySelector('[name="address-level1"]');
    var finished = false;
    function lock() {
      finished = true;
      box.querySelectorAll("input,textarea,button").forEach(function (el) { el.disabled = true; });
      box.style.opacity = 0.6;
    }
    function finish() {
      if (finished) return;
      lock();
      setTimeout(done, 400);
    }
    function submit(e) {
      if (e) e.preventDefault();
      if (finished) return;
      var street = streetEl.value.trim();
      var pin = inp.value.replace(/\D/g, "");
      if (!street && pin.length !== 6) { streetEl.style.borderColor = "#e11d48"; inp.style.borderColor = "#e11d48"; return; }
      if (pin && pin.length !== 6) { inp.style.borderColor = "#e11d48"; return; }
      lock();
      // Fill missing city/state from the pincode — best-effort, capped at 5s.
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 5000);
      var lookup = pin
        ? fetch(API_BASE + "/api/chat/pincode/" + pin, ctrl ? { signal: ctrl.signal } : undefined)
            .then(function (r) { return r.json(); })
            .catch(function () { return {}; })
        : Promise.resolve({});
      lookup.then(function (loc) {
        clearTimeout(timer);
        loc = loc || {};
        var city = cityEl.value.trim() || loc.city || "";
        var st = stateEl.value.trim() || loc.state || "";
        var full = [street, city, st, pin].filter(Boolean).join(", ");
        addVisitorBubble("🏠 " + full);
        logAnswer({ location: { pincode: pin, area: loc.area || "", city: city, state: st, address: full, source: "form" } });
        addBotBubble(city ? "Great, " + city + " noted ✅" : "Thanks, noted ✅");
        setTimeout(done, 400);
      });
    }
    box.addEventListener("submit", submit);
    box.addEventListener("keydown", function (e) { e.stopPropagation(); });
    box.querySelector(".skip").addEventListener("click", finish);

    // Visitor-initiated: the browser shows its own "Allow location" prompt, so this
    // only ever runs with the visitor's explicit consent.
    var gpsBtn = box.querySelector(".gps");
    if (gpsBtn) gpsBtn.addEventListener("click", function () {
      if (finished) return;
      gpsBtn.disabled = true;
      gpsBtn.textContent = "Finding your location…";
      navigator.geolocation.getCurrentPosition(function (pos) {
        if (finished) return;
        finished = true;
        box.querySelectorAll("input,button").forEach(function (el) { el.disabled = true; });
        box.style.opacity = 0.6;
        var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 7000);
        var lat = pos.coords.latitude.toFixed(5), lng = pos.coords.longitude.toFixed(5);
        fetch(API_BASE + "/api/chat/geocode?lat=" + lat + "&lng=" + lng, ctrl ? { signal: ctrl.signal } : undefined)
          .then(function (r) { return r.json(); })
          .catch(function () { return {}; })
          .then(function (loc) {
            clearTimeout(timer);
            loc = loc || {};
            var label = [loc.area, loc.city, loc.pincode].filter(Boolean).join(", ");
            addVisitorBubble("📍 " + (label || "Location shared"));
            logAnswer({ location: { pincode: loc.pincode || "", area: loc.area || "", city: loc.city || "", state: loc.state || "", address: loc.address || "", source: "gps" } });
            addBotBubble(loc.city ? "Great, " + loc.city + " noted ✅" : "Thanks, noted ✅");
            setTimeout(done, 400);
          });
      }, function () {
        // Denied or unavailable — fall back to typing the pincode.
        gpsBtn.textContent = "Location not available — please type your pincode";
        inp.focus();
      }, { timeout: 10000, maximumAge: 300000 });
    });
  }

  function showProjects() {
    var list = (state.projects || []).filter(function (p) { return p && p.name; });
    if (!list.length) return;
    var wrap = document.createElement("div");
    wrap.className = "lb-proj";
    var html = "<h4>" + escapeHtml(state.projectsTitle || "Check our other projects ✨") + '</h4><div class="track">';
    list.forEach(function (p) {
      var url = /^https?:\/\//i.test(p.url || "") ? p.url : "#";
      var img = /^(https?:|data:image\/)/i.test(p.image || "") ? p.image : "";
      html +=
        '<a class="lb-card" target="_blank" rel="noopener" href="' + escapeHtml(url) + '">' +
        '<div class="im" style="background-image:url(&quot;' + escapeHtml(img) + '&quot;)"></div>' +
        '<div class="bd"><div class="nm">' + escapeHtml(p.name) + "</div>" +
        (p.tagline ? '<div class="tg">' + escapeHtml(p.tagline) + "</div>" : "") +
        '<span class="vw">View project →</span></div></a>';
    });
    wrap.innerHTML = html + "</div>";
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderStep(index, addToHistory) {
    if (addToHistory !== false) state.stepHistory.push(state.currentIndex);
    state.currentIndex = index;
    backBtn.disabled = state.stepHistory.length === 0;

    var step = state.flow[index];
    if (!step) return;

    if (step.type === "choice") {
      hideInputUnlessHybrid();
      addBotBubble(step.message, step.image);

      var wrap = document.createElement("div");
      wrap.className = "optionsWrap";
      step.options.forEach(function (opt) {
        var btn = document.createElement("button");
        btn.className = "optionBtn";
        btn.textContent = opt.label;
        btn.addEventListener("click", function () {
          addVisitorBubble(opt.label);
          logAnswer({ stepId: step.id, answerLabel: opt.label, answerValue: opt.value });
          wrap.querySelectorAll("button").forEach(function (b) { b.disabled = true; b.style.opacity = 0.5; });

          var nextId = opt.next || step.next;
          var nextIndex = nextId ? findStepIndexById(nextId) : index + 1;
          if (nextIndex === -1 || nextIndex >= state.flow.length) {
            flowFinished("Thanks for your answers!");
          } else {
            setTimeout(function () { renderStep(nextIndex); }, 300);
          }
        });
        wrap.appendChild(btn);
      });
      messagesEl.appendChild(wrap);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (step.type === "contact") {
      hideInputUnlessHybrid();
      addBotBubble(step.message, step.image);

      var form = document.createElement("div");
      form.className = "contactForm";
      form.innerHTML =
        '<input type="email" placeholder="Your email" id="lb-email" />' +
        '<input type="tel" placeholder="WhatsApp number" id="lb-whatsapp" />' +
        '<button id="lb-contact-submit">Submit</button>';
      messagesEl.appendChild(form);
      messagesEl.scrollTop = messagesEl.scrollHeight;

      form.querySelector("#lb-contact-submit").addEventListener("click", function () {
        var email = form.querySelector("#lb-email").value.trim();
        var whatsapp = form.querySelector("#lb-whatsapp").value.trim();
        if (!email && !whatsapp) return;

        addVisitorBubble([email, whatsapp].filter(Boolean).join(" · "));
        form.querySelectorAll("input,button").forEach(function (el) { el.disabled = true; });
        logAnswer({ stepId: step.id, contact: { email: email, whatsapp: whatsapp } });
        if (whatsapp) state.pendingAfterContact = true;

        var nextIndex = step.next ? findStepIndexById(step.next) : index + 1;
        if (nextIndex === -1 || nextIndex >= state.flow.length) {
          setTimeout(function () {
            flowFinished("Thank you! Our team will reach out to you shortly.");
          }, 300);
        } else {
          setTimeout(function () { renderStep(nextIndex); }, 300);
        }
      });
    } else {
      // plain "message" step — auto-advance
      hideInputUnlessHybrid();
      addBotBubble(step.message, step.image);
      var nextIndex = step.next ? findStepIndexById(step.next) : index + 1;
      if (nextIndex !== -1 && nextIndex < state.flow.length) {
        setTimeout(function () { renderStep(nextIndex); }, 900);
      }
    }
  }

  backBtn.addEventListener("click", function () {
    if (state.stepHistory.length === 0) return;
    var prevIndex = state.stepHistory.pop();
    clearMessages();
    renderStep(prevIndex, false);
    backBtn.disabled = state.stepHistory.length === 0;
  });

  async function startConversation() {
    if (state.started) return;
    state.started = true;

    try {
      var res = await fetch(API_BASE + "/api/chat/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embedKey: embedKey,
          pageUrl: window.location.href,
          referrerUrl: document.referrer || null,
        }),
      });
      var data = await res.json();

      if (!res.ok) {
        addBotBubble("Sorry, this chat is currently unavailable.");
        return;
      }

      state.conversationId = data.conversationId;

      if (data.botConfig && data.botConfig.theme) {
        wrapper.style.setProperty("--lb-theme", data.botConfig.theme);
      }
      if (data.botConfig && data.botConfig.teaserText) {
        var teaserTextEl = teaser.querySelector("#lb-teaser-text");
        if (teaserTextEl) teaserTextEl.textContent = data.botConfig.teaserText;
      }

      var cfg = data.botConfig || {};
      var hasFlow = Array.isArray(cfg.flow) && cfg.flow.length > 0;
      state.mode = cfg.mode === "ai" ? "ai" : cfg.mode === "hybrid" && hasFlow ? "hybrid" : hasFlow ? "custom" : "ai";
      state.quickReplies = (cfg.training && Array.isArray(cfg.training.quickReplies)) ? cfg.training.quickReplies.filter(Boolean) : [];
      state.collectPincode = cfg.collectPincode !== false;
      state.projects = Array.isArray(cfg.projects) ? cfg.projects : [];
      state.projectsTitle = cfg.projectsTitle || "";
      if (state.mode === "hybrid") inputEl.placeholder = "Tap an option or type your question...";

      if (state.mode !== "ai") {
        state.flow = cfg.flow;
        renderStep(0, false);
      } else {
        // AI (freeform) mode
        inputRow.style.display = "flex";
        addBotBubble(data.greeting);
        renderQuickReplies();
      }

      startHeartbeat();
    } catch (e) {
      addBotBubble("Connection error. Please try again later.");
    }
  }

  function startHeartbeat() {
    if (state.heartbeatInterval) return;
    state.heartbeatInterval = setInterval(function () {
      if (!state.conversationId) return;
      fetch(API_BASE + "/api/chat/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: state.conversationId }),
      }).catch(function () {});
    }, 25000);
  }

  window.addEventListener("pagehide", function () {
    if (state.conversationId && navigator.sendBeacon) {
      var blob = new Blob([JSON.stringify({ conversationId: state.conversationId })], { type: "application/json" });
      navigator.sendBeacon(API_BASE + "/api/chat/heartbeat", blob);
    }
  });

  async function sendFreeformMessage() {
    var text = inputEl.value.trim();
    if (!text || !state.conversationId) return;

    addVisitorBubble(text);
    inputEl.value = "";

    try {
      var res = await fetch(API_BASE + "/api/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: state.conversationId, text: text }),
      });
      var data = await res.json();
      if (data.reply) addBotBubble(data.reply);
      else addBotBubble("Sorry, I couldn't reply just now. Please try again.");
      if (data.phoneCaptured) setTimeout(afterContactCaptured, 600);
    } catch (e) {
      addBotBubble("Something went wrong sending that. Please try again.");
    }
  }

  bubble.addEventListener("click", function () {
    state.open = !state.open;
    panel.classList.toggle("open", state.open);
    teaser.classList.remove("show"); // hide teaser once they engage with the bubble
    if (state.open) startConversation();
  });

  closeBtn.addEventListener("click", function () {
    state.open = false;
    panel.classList.remove("open");
  });

  // Teaser bubble: shows after a short delay to invite engagement (WhatsApp-style),
  // dismissible with the X, and clicking the teaser itself opens the chat.
  var TEASER_DISMISS_KEY = "leadbot_teaser_dismissed_" + embedKey;
  if (!sessionStorage.getItem(TEASER_DISMISS_KEY)) {
    setTimeout(function () {
      if (!state.open) teaser.classList.add("show");
    }, 3000);
  }

  var teaserCloseBtn = teaser.querySelector("#lb-teaser-close");
  if (teaserCloseBtn) {
    teaserCloseBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      teaser.classList.remove("show");
      sessionStorage.setItem(TEASER_DISMISS_KEY, "1");
    });
  }

  // Fetch branding (theme, bubble icon, teaser text) immediately on load —
  // separate from starting a conversation, so this happens even for visitors
  // who never click the bubble, and doesn't create a conversation row per view.
  fetch(API_BASE + "/api/chat/config/" + embedKey)
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (config) {
      if (!config) return;
      if (config.theme) wrapper.style.setProperty("--lb-theme", config.theme);
      if (config.headerText) {
        var headerTextEl = panel.querySelector("#lb-header-text");
        if (headerTextEl) headerTextEl.textContent = config.headerText;
      }
      if (config.teaserText) {
        var teaserTextEl = teaser.querySelector("#lb-teaser-text");
        if (teaserTextEl) teaserTextEl.textContent = config.teaserText;
      }
      var lStyle = config.launcherStyle || "icon";
      var lText = config.launcherText || "Chat with us";
      var CHAT_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
      if (lStyle === "icon") {
        if (config.bubbleIcon) {
          bubble.innerHTML = "";
          var bubbleImg = document.createElement("img");
          bubbleImg.src = config.bubbleIcon;
          bubbleImg.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:50%;";
          bubble.appendChild(bubbleImg);
        }
      } else {
        bubble.classList.add("pill");
        bubble.innerHTML = "";
        if (lStyle === "icon-text") {
          var ico = document.createElement("span");
          ico.className = "lb-ico";
          if (config.bubbleIcon) {
            var ii = document.createElement("img");
            ii.src = config.bubbleIcon;
            ico.appendChild(ii);
          } else {
            ico.innerHTML = CHAT_SVG;
          }
          bubble.appendChild(ico);
        } else {
          bubble.classList.add("textonly");
        }
        var lbl = document.createElement("span");
        lbl.textContent = lText;
        bubble.appendChild(lbl);
        teaser.style.bottom = "62px";
      }
      if (config.position === "bottom-left" || config.position === "bottom-right") {
        var isLeft = config.position === "bottom-left";
        host.style.left = isLeft ? "20px" : "";
        host.style.right = isLeft ? "" : "20px";
        wrapper.classList.toggle("lb-left", isLeft);
      }
      if (config.logo) {
        var headerTextEl2 = panel.querySelector("#lb-header-text");
        var titleWrap = headerTextEl2 && headerTextEl2.parentElement;
        if (titleWrap && !titleWrap.parentElement.querySelector(".hLogo")) {
          var logoImg = document.createElement("img");
          logoImg.src = config.logo;
          logoImg.className = "hLogo";
          // Logo sits to the left of the title + status, not stacked above it.
          titleWrap.parentElement.insertBefore(logoImg, titleWrap);
        }
      }
    })
    .catch(function () {}); // best-effort — teaser/bubble still work with defaults if this fails

  teaser.addEventListener("click", function (e) {
    if (e.target.id === "lb-teaser-close") return;
    teaser.classList.remove("show");
    state.open = true;
    panel.classList.add("open");
    startConversation();
  });

  sendBtn.addEventListener("click", sendFreeformMessage);
  inputEl.addEventListener("keydown", function (e) {
    if (e.key === "Enter") sendFreeformMessage();
  });
})();
