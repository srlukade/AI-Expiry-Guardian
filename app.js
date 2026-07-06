// AI Expiry Guardian Core Logic

// Initial State
let state = {
  items: [],
  pickups: [],
  settings: {
    geminiApiKey: '',
    warnFoodDays: 7,
    warnMedicineDays: 30,
    pushNotifications: false
  }
};

// Database of Mock Presets for Quick Scanning Demonstrations
const MOCK_SCAN_PRESETS = {
  milk: {
    name: "Organic Whole Milk (Gallon)",
    category: "Food",
    expiryOffset: 6, // Expires in 6 days
    quantity: 1,
    unit: "Bottle",
    rate: 0.25, // Consumes 0.25 bottle per day
    notes: "Refrigerate below 4°C. Keep cap sealed.",
    rawText: "ORGANIC VALLEYS DAIRY\nWHOLE MILK 1 GALLON (3.78L)\nGRADE A PASTEURIZED HOMOGENIZED\nEXP 12/JUL/2026\nKEEP REFRIGERATED\nUPC 09312840912"
  },
  amox: {
    name: "Amoxicillin 500mg Tablets",
    category: "Medicine",
    expiryOffset: 45, // Expires in 45 days
    quantity: 12,
    unit: "Tablets",
    rate: 2, // Consumes 2 tablets per day
    notes: "Take with food as prescribed. Rx Only.",
    rawText: "NOVOPHARM PHARMACEUTICALS\nAMOXICILLIN CAPSULES USP\n500 mg - 20 Tablets\nLot: 489271A\nEXPIRY DATE: 20/AUG/2026\nStore at 20°-25°C (68°-77°F)"
  },
  receipt: {
    name: "Fresh Tomatoes & Spinach Bunch",
    category: "Food",
    expiryOffset: 3, // Expires in 3 days
    quantity: 2,
    unit: "Bags",
    rate: 0.5, // Consumes 0.5 bag per day
    notes: "From Whole Foods Market. Consume fresh.",
    rawText: "WHOLE FOODS MARKET - STORE #10403\n12-MAR-2026  14:32\n1. ORG TOMATO 1LB @ 3.99\n2. FRESH SPINACH ORG @ 2.49\n3. MILK OAT CARTON @ 4.19\nTOTAL: $10.67\nBEST BEFORE DATE: 09/JUL/2026"
  }
};

// Local Recipes Database (Fallback Suggestion Engine)
const LOCAL_RECIPES = [
  {
    name: "Creamy Tomato Basil Pasta",
    prepTime: "20 Mins",
    matchPct: 95,
    ingredients: ["Tomatoes", "Milk", "Garlic", "Spinach"],
    steps: [
      "Boil pasta in a pot of salted water until al dente.",
      "In a saucepan, sauté minced garlic in olive oil, then add chopped tomatoes and let down for 8 minutes.",
      "Pour in a splash of milk (or cream) and stir on low heat to create a smooth pink sauce.",
      "Toss in fresh spinach leaves until wilted, then combine with pasta and garnish with fresh basil."
    ]
  },
  {
    name: "Classic French Toast",
    prepTime: "15 Mins",
    matchPct: 90,
    ingredients: ["Milk", "Bread", "Eggs"],
    steps: [
      "Whisk eggs, milk, cinnamon, and a dash of vanilla extract in a shallow bowl.",
      "Dip bread slices into the mixture, coating both sides thoroughly.",
      "Melt butter in a skillet over medium heat. Fry bread until golden brown on both sides (~3 minutes per side).",
      "Serve warm with maple syrup, honey, or fresh sliced berries."
    ]
  },
  {
    name: "Zero-Waste Veggie Scramble",
    prepTime: "10 Mins",
    matchPct: 85,
    ingredients: ["Spinach", "Tomatoes", "Eggs", "Cheese"],
    steps: [
      "Beat eggs in a bowl with a pinch of salt and pepper.",
      "Sauté any remaining vegetables (tomatoes, spinach, onions) in a skillet with butter.",
      "Pour in beaten eggs and stir gently until scrambled and cooked to preference.",
      "Top with cheese of choice and serve with toasted bread."
    ]
  },
  {
    name: "Oatmeal Milk Berry Bowl",
    prepTime: "8 Mins",
    matchPct: 80,
    ingredients: ["Milk", "Oats", "Fruit / Berries"],
    steps: [
      "Combine oats and milk in a microwave-safe bowl or small saucepan.",
      "Cook on medium heat until thick and creamy, stirring regularly.",
      "Sweeten with honey or brown sugar.",
      "Top with fresh fruits or berries that need to be finished."
    ]
  }
];

// Initialize Application
document.addEventListener("DOMContentLoaded", () => {
  loadState();
  initRouting();
  initClock();
  initScanner();
  initKitchen();
  initDonations();
  initSettings();
  renderDashboard();
  renderInventory();
  
  // Set default form date to today + 5 days
  const today = new Date();
  today.setDate(today.getDate() + 5);
  document.getElementById("scan-prod-expiry").value = today.toISOString().split("T")[0];

  // Set default donation date
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  document.getElementById("don-date").value = tomorrow.toISOString().split("T")[0];
});

// View Router
function initRouting() {
  const navItems = document.querySelectorAll(".nav-item");
  const views = document.querySelectorAll(".content-view");
  const title = document.getElementById("view-title");
  const subtitle = document.getElementById("view-subtitle");

  const viewMetadata = {
    dashboard: { title: "Dashboard Overview", sub: "Real-time shelf-life tracking and waste prevention statistics" },
    inventory: { title: "Stock Inventory", sub: "Manage and filter your tracked food and medicine lists" },
    scanner: { title: "AI Smart Scanner", sub: "Scan labels, packets, or receipts using computer vision OCR" },
    "ai-kitchen": { title: "AI Kitchen & Safety", sub: "Recipe recommendations and medication warning systems" },
    donations: { title: "Donation Portal", sub: "Redistribute surplus food and sealed medicine safely to charities" },
    analytics: { title: "Analytics Panel", sub: "Consumption velocity charts and carbon footprint tracker" },
    settings: { title: "System Settings", sub: "Manage Gemini API integrations, alerts, and notifications" }
  };

  navItems.forEach(item => {
    item.addEventListener("click", () => {
      const viewId = item.getAttribute("data-view");
      if (!viewId) return;

      // Update Nav Class
      navItems.forEach(n => n.classList.remove("active"));
      item.classList.add("active");

      // Update View Class
      views.forEach(v => v.classList.remove("active"));
      const activeView = document.getElementById(`view-${viewId}`);
      if (activeView) activeView.classList.add("active");

      // Update Header Text
      if (viewMetadata[viewId]) {
        title.textContent = viewMetadata[viewId].title;
        subtitle.textContent = viewMetadata[viewId].sub;
      }

      // View Specific Render Triggers
      if (viewId === "dashboard") renderDashboard();
      if (viewId === "inventory") renderInventory();
      if (viewId === "ai-kitchen") renderKitchen();
      if (viewId === "donations") renderDonations();
      if (viewId === "analytics") renderAnalytics();
    });
  });

  // Quick Add Button in Header redirects to Scanner page
  document.getElementById("quick-add-btn").addEventListener("click", () => {
    const scannerNavItem = document.querySelector('[data-view="scanner"]');
    if (scannerNavItem) scannerNavItem.click();
  });
  
  // Dashboard Scan Button redirects to Scanner page
  document.getElementById("dashboard-scan-btn").addEventListener("click", () => {
    const scannerNavItem = document.querySelector('[data-view="scanner"]');
    if (scannerNavItem) scannerNavItem.click();
  });
}

// Live Clock Header
function initClock() {
  const timeEl = document.getElementById("live-time");
  const dateEl = document.getElementById("live-date");

  function update() {
    const now = new Date();
    
    // Time format
    let hours = now.getHours();
    let minutes = now.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12; // the hour '0' should be '12'
    minutes = minutes < 10 ? '0' + minutes : minutes;
    timeEl.textContent = `${hours}:${minutes} ${ampm}`;

    // Date format
    const options = { month: 'long', day: 'numeric', year: 'numeric' };
    dateEl.textContent = now.toLocaleDateString('en-US', options);
  }

  update();
  setInterval(update, 1000);
}

// Local Storage Syncing
function saveState() {
  localStorage.setItem("ai_expiry_guardian_state", JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem("ai_expiry_guardian_state");
  if (raw) {
    try {
      state = JSON.parse(raw);
      
      // Upgrade settings schema if older version
      if (!state.settings) {
        state.settings = {
          geminiApiKey: '',
          warnFoodDays: 7,
          warnMedicineDays: 30,
          pushNotifications: false
        };
      }
      
      // Clean undefined arrays
      if (!state.items) state.items = [];
      if (!state.pickups) state.pickups = [];
      
      syncApiStatusBadge();
    } catch (e) {
      console.error("Error loading storage:", e);
    }
  } else {
    // Inject default settings
    state.settings = {
      geminiApiKey: '',
      warnFoodDays: 7,
      warnMedicineDays: 30,
      pushNotifications: false
    };
    saveState();
  }
}

function syncApiStatusBadge() {
  const dot = document.getElementById("api-status-dot");
  const label = document.getElementById("api-status-label");
  const recipeBadge = document.getElementById("recipe-ai-badge");

  if (state.settings.geminiApiKey && state.settings.geminiApiKey.trim() !== "") {
    dot.classList.add("active");
    label.textContent = "Gemini AI Active";
    if (recipeBadge) recipeBadge.textContent = "Live Gemini Recipe AI";
  } else {
    dot.classList.remove("active");
    label.textContent = "Local OCR Mode";
    if (recipeBadge) recipeBadge.textContent = "Local Expiry Recipe Engine";
  }
}

// Notification Toast Utility
function showToast(title, message, type = 'success') {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;

  let iconSvg = '';
  if (type === 'success') {
    iconSvg = `<svg class="toast-icon text-green" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
  } else if (type === 'warning') {
    iconSvg = `<svg class="toast-icon text-amber" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
  } else if (type === 'danger') {
    iconSvg = `<svg class="toast-icon text-rose" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
  }

  toast.innerHTML = `
    ${iconSvg}
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      <div class="toast-msg">${message}</div>
    </div>
    <button class="toast-close">×</button>
  `;

  container.appendChild(toast);

  // Close event listener
  toast.querySelector(".toast-close").addEventListener("click", () => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(120%)';
    setTimeout(() => toast.remove(), 300);
  });

  // Auto remove
  setTimeout(() => {
    if (toast.parentNode) {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(120%)';
      setTimeout(() => toast.remove(), 300);
    }
  }, 4000);

  // HTML5 Web notification
  if (state.settings.pushNotifications && Notification.permission === "granted") {
    new Notification(title, { body: message });
  }
}

// Calculate days remaining helper
function getDaysRemaining(expiryStr) {
  const expiry = new Date(expiryStr);
  expiry.setHours(0,0,0,0);
  const today = new Date();
  today.setHours(0,0,0,0);
  
  const diffTime = expiry.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
}

// Check Expiry Status
function evaluateItemStatus(item) {
  const days = getDaysRemaining(item.expiryDate);
  const threshold = item.category === 'Food' ? state.settings.warnFoodDays : state.settings.warnMedicineDays;
  
  if (days <= 0) {
    return 'expired';
  } else if (days <= threshold) {
    return 'warning';
  } else {
    return 'safe';
  }
}

// Refresh items status based on current date
function refreshItemsStatus() {
  let changed = false;
  state.items = state.items.map(item => {
    const calculatedStatus = evaluateItemStatus(item);
    if (item.status !== calculatedStatus) {
      item.status = calculatedStatus;
      changed = true;
      
      // Trigger warning notification if transitioned to warning/expired
      if (calculatedStatus === 'expired') {
        showToast(`Product Expired: ${item.name}`, `Please dispose of or recycle this ${item.category} safely.`, 'danger');
      } else if (calculatedStatus === 'warning') {
        showToast(`Expiring Soon: ${item.name}`, `Expires in ${getDaysRemaining(item.expiryDate)} days! Consider consuming or donating soon.`, 'warning');
      }
    }
    return item;
  });
  if (changed) saveState();
}

// DASHBOARD RENDERER
function renderDashboard() {
  refreshItemsStatus();
  
  const activeItems = state.items.filter(i => !i.consumed && !i.donated);
  const foods = activeItems.filter(i => i.category === 'Food');
  const medicines = activeItems.filter(i => i.category === 'Medicine');
  
  const totalCount = activeItems.length;
  const foodCount = foods.length;
  const medCount = medicines.length;
  const warningCount = activeItems.filter(i => i.status === 'warning').length;
  const expiredCount = activeItems.filter(i => i.status === 'expired').length;
  
  // Calculate Waste Saved Ratio
  const finishedItems = state.items.filter(i => i.consumed || i.donated).length;
  const wastedItems = state.items.filter(i => i.status === 'expired' && !i.consumed && !i.donated).length; // expired but not eaten/donated
  
  let wastePreventedPct = 0;
  if (finishedItems + wastedItems > 0) {
    wastePreventedPct = Math.round((finishedItems / (finishedItems + wastedItems)) * 100);
  } else if (totalCount > 0) {
    // If no finished or wasted, look at safe ratio
    const safeCount = activeItems.filter(i => i.status === 'safe').length;
    wastePreventedPct = Math.round((safeCount / totalCount) * 100);
  } else {
    wastePreventedPct = 100;
  }
  
  // UI Bindings
  document.getElementById("stat-total-items").textContent = totalCount;
  document.getElementById("stat-food-med-breakdown").textContent = `${foodCount} Food • ${medCount} Medicine`;
  document.getElementById("stat-expiring-soon").textContent = warningCount;
  document.getElementById("stat-warning-items-desc").textContent = warningCount > 0 ? `${warningCount} items require attention` : "All stocks safe";
  document.getElementById("stat-expired").textContent = expiredCount;
  document.getElementById("stat-expired-desc").textContent = expiredCount > 0 ? `${expiredCount} items expired` : "No expired stock";
  document.getElementById("stat-waste-prevented").textContent = `${wastePreventedPct}%`;
  document.getElementById("stat-saved-count").textContent = `${finishedItems} items consumed or donated`;
  
  // Urgent Action items listing
  const urgentListContainer = document.getElementById("urgent-list-container");
  urgentListContainer.innerHTML = "";
  
  const urgentItems = activeItems
    .filter(i => i.status === 'warning' || i.status === 'expired')
    .sort((a,b) => getDaysRemaining(a.expiryDate) - getDaysRemaining(b.expiryDate));
    
  document.getElementById("urgent-badge").textContent = `${urgentItems.length} Alerts`;
  
  if (urgentItems.length === 0) {
    urgentListContainer.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="empty-icon text-green">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
          <polyline points="22 4 12 14.01 9 11.01"/>
        </svg>
        <h4>Everything looks clean!</h4>
        <p>No foods or medicines are near their expiry thresholds.</p>
      </div>
    `;
  } else {
    urgentItems.forEach(item => {
      const daysLeft = getDaysRemaining(item.expiryDate);
      const isExpired = daysLeft <= 0;
      
      const itemRow = document.createElement("div");
      itemRow.className = `urgent-item`;
      
      const iconBg = item.category === 'Food' ? 'rgba(0, 240, 255, 0.1)' : 'rgba(189, 83, 255, 0.1)';
      const iconColor = item.category === 'Food' ? 'var(--cyan)' : 'var(--purple)';
      const statusClass = isExpired ? 'badge-rose' : 'badge-amber';
      const statusText = isExpired ? 'Expired' : `Expires in ${daysLeft}d`;
      
      itemRow.innerHTML = `
        <div class="urgent-icon-box" style="background: ${iconBg}; color: ${iconColor}">
          ${item.category === 'Food' ? 
            `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:1.25rem; height:1.25rem;"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>` : 
            `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:1.25rem; height:1.25rem;"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`
          }
        </div>
        <div class="urgent-details">
          <h4>${item.name}</h4>
          <span class="badge ${statusClass}">${statusText}</span>
          <span class="text-muted text-micro" style="margin-left: 0.5rem;">Qty: ${item.quantity} ${item.unit}</span>
        </div>
        <div class="urgent-actions">
          <button class="btn btn-secondary btn-small" onclick="handleQuickConsume('${item.id}')" title="Mark Consumed">
            ✓ Consume
          </button>
          ${item.category === 'Food' && daysLeft > 3 || item.category === 'Medicine' && daysLeft > 15 ? 
            `<button class="btn btn-cyan btn-small" onclick="handleQuickDonate('${item.id}')" title="Donate">Donate</button>` : 
            ''
          }
        </div>
      `;
      urgentListContainer.appendChild(itemRow);
    });
  }
  
  // Radial Gauge Health Score
  const healthValEl = document.getElementById("health-score-value");
  const gaugeFill = document.getElementById("health-gauge-fill");
  const gaugeLabel = document.querySelector(".radial-gauge .gauge-label");
  
  let healthScore = 100;
  if (totalCount > 0) {
    const healthyCount = activeItems.filter(i => i.status === 'safe').length;
    healthScore = Math.round((healthyCount / totalCount) * 100);
  }
  
  healthValEl.textContent = `${healthScore}%`;
  
  // SVG circumference: 2 * PI * R where R = 50 -> approx 314.16
  const offset = 314 - (healthScore / 100) * 314;
  gaugeFill.style.strokeDashoffset = offset;
  
  if (healthScore >= 80) {
    gaugeFill.style.stroke = "var(--cyan)";
    gaugeLabel.textContent = "Excellent";
    gaugeLabel.style.color = "var(--cyan)";
  } else if (healthScore >= 50) {
    gaugeFill.style.stroke = "var(--amber)";
    gaugeLabel.textContent = "Moderate";
    gaugeLabel.style.color = "var(--amber)";
  } else {
    gaugeFill.style.stroke = "var(--rose)";
    gaugeLabel.textContent = "Critical";
    gaugeLabel.style.color = "var(--rose)";
  }
}

// INVENTORY CARD GENERATOR
function renderInventory() {
  const container = document.getElementById("inventory-grid-container");
  const searchVal = document.getElementById("inventory-search").value.toLowerCase();
  const categoryFilter = document.getElementById("filter-category").value;
  const statusFilter = document.getElementById("filter-status").value;
  const sortBy = document.getElementById("sort-items").value;
  
  refreshItemsStatus();
  
  let activeItems = state.items.filter(i => !i.consumed && !i.donated);
  
  // Apply Search
  if (searchVal) {
    activeItems = activeItems.filter(i => 
      i.name.toLowerCase().includes(searchVal) || 
      (i.notes && i.notes.toLowerCase().includes(searchVal))
    );
  }
  
  // Apply Category Filter
  if (categoryFilter !== 'all') {
    activeItems = activeItems.filter(i => i.category === categoryFilter);
  }
  
  // Apply Status Filter
  if (statusFilter !== 'all') {
    activeItems = activeItems.filter(i => i.status === statusFilter);
  }
  
  // Apply Sorting
  activeItems.sort((a, b) => {
    if (sortBy === 'expiry-asc') {
      return new Date(a.expiryDate) - new Date(b.expiryDate);
    } else if (sortBy === 'expiry-desc') {
      return new Date(b.expiryDate) - new Date(a.expiryDate);
    } else if (sortBy === 'name-asc') {
      return a.name.localeCompare(b.name);
    } else if (sortBy === 'quantity-desc') {
      return b.quantity - a.quantity;
    }
    return 0;
  });
  
  // Update nav badge count
  document.getElementById("inventory-count-badge").textContent = activeItems.length;
  
  container.innerHTML = "";
  
  if (activeItems.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1; width: 100%;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="empty-icon">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
        </svg>
        <h4>No products found</h4>
        <p>Try clearing filters or search queries, or scan/add a new product.</p>
      </div>
    `;
    return;
  }
  
  activeItems.forEach(item => {
    const daysLeft = getDaysRemaining(item.expiryDate);
    const isExpired = daysLeft <= 0;
    
    const card = document.createElement("div");
    card.className = `card item-card`;
    
    // Status Badge Info
    let statusBadge = '';
    if (isExpired) {
      statusBadge = `<span class="badge badge-rose">Expired</span>`;
      card.style.borderColor = "rgba(255, 60, 104, 0.25)";
    } else if (item.status === 'warning') {
      statusBadge = `<span class="badge badge-amber">Expiring Soon</span>`;
      card.style.borderColor = "rgba(255, 170, 0, 0.25)";
    } else {
      statusBadge = `<span class="badge badge-green">Safe</span>`;
    }
    
    // Quantity calculation: calculate estimated consumption velocity bar
    // Let's calculate percentage of days left relative to added time
    const addedTime = new Date(item.addedDate).getTime();
    const expiryTime = new Date(item.expiryDate).getTime();
    const totalTime = expiryTime - addedTime;
    const elapsed = Date.now() - addedTime;
    
    let lifePct = 100;
    if (totalTime > 0) {
      lifePct = Math.max(0, Math.min(100, Math.round(((totalTime - elapsed) / totalTime) * 100)));
    } else {
      lifePct = 0;
    }
    
    const qtyProgressColor = isExpired ? 'bg-rose' : (item.status === 'warning' ? 'bg-amber' : 'bg-cyan');
    
    card.innerHTML = `
      <div class="item-header">
        <div class="item-title-wrapper">
          <h3 title="${item.name}">${item.name}</h3>
          <div class="item-tag-line">
            <span class="bullet" style="background-color: ${item.category === 'Food' ? 'var(--cyan)' : 'var(--purple)'}; box-shadow: none; width:6px; height:6px;"></span>
            ${item.category} • ${item.unit}
          </div>
        </div>
        ${statusBadge}
      </div>
      <div class="item-body">
        <div class="item-qty-bar">
          <div class="qty-text-row">
            <span>Stock Qty: <strong>${item.quantity}</strong></span>
            <span>Est. Shelf-life: ${lifePct}%</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${qtyProgressColor}" style="width: ${lifePct}%;"></div>
          </div>
        </div>
        <p class="text-secondary text-small" style="height: 40px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">
          ${item.notes || 'No storage notes added.'}
        </p>
      </div>
      <div class="item-expiry-info">
        <div class="text-muted text-micro">Expiry: ${item.expiryDate}</div>
        <div class="expiry-days-indicator ${isExpired ? 'text-rose' : (item.status === 'warning' ? 'text-amber' : 'text-cyan')}">
          ${isExpired ? `${Math.abs(daysLeft)}d ago` : `${daysLeft} days left`}
        </div>
      </div>
      <div class="item-footer-actions" style="margin-top: 1rem;">
        <button class="btn btn-secondary btn-small" onclick="handleQuickConsume('${item.id}')" title="Reduce qty or consume">
          ✓ Consume
        </button>
        <button class="btn btn-danger btn-small" onclick="handleDeleteItem('${item.id}')" title="Remove">
          Discard
        </button>
      </div>
    `;
    
    container.appendChild(card);
  });
}

// Action Event Handlers
window.handleQuickConsume = function(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  
  if (item.quantity > 1) {
    item.quantity = Math.max(0, item.quantity - 1);
    showToast("Item Consumed", `Reduced quantity of ${item.name} by 1 unit.`, "success");
  } else {
    item.quantity = 0;
    item.consumed = true;
    showToast("Item Fully Consumed", `Successfully consumed all remaining ${item.name}! Added to waste savings.`, "success");
  }
  
  saveState();
  renderDashboard();
  renderInventory();
  renderKitchen();
  renderDonations();
};

window.handleDeleteItem = function(id) {
  state.items = state.items.filter(i => i.id !== id);
  showToast("Product Discarded", "Successfully deleted product from inventory.", "warning");
  saveState();
  renderDashboard();
  renderInventory();
  renderKitchen();
  renderDonations();
};

window.handleQuickDonate = function(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  
  item.donated = true;
  showToast("Item Donated", `Marked ${item.name} as donated! This has been removed from inventory.`, "success");
  
  saveState();
  renderDashboard();
  renderInventory();
  renderKitchen();
  renderDonations();
};

// SCANNER VIEW CONTROLLERS
function initScanner() {
  const fileInput = document.getElementById("scanner-file-input");
  const dragDropZone = document.getElementById("drag-drop-zone");
  const browseBtn = document.getElementById("browse-btn");
  
  const uploadTab = document.getElementById("tab-scan-upload");
  const cameraTab = document.getElementById("tab-scan-camera");
  const cameraContainer = document.getElementById("camera-viewport-container");
  const previewContainer = document.getElementById("preview-panel-container");
  const previewImg = document.getElementById("scanned-image-preview");
  const reselectBtn = document.getElementById("reselect-image-btn");
  const video = document.getElementById("camera-stream");
  const captureBtn = document.getElementById("capture-snapshot-btn");
  
  let localStream = null;

  // Tabs Handling
  uploadTab.addEventListener("click", () => {
    uploadTab.classList.add("active");
    cameraTab.classList.remove("active");
    dragDropZone.style.display = "flex";
    cameraContainer.style.display = "none";
    stopCamera();
  });

  cameraTab.addEventListener("click", async () => {
    cameraTab.classList.add("active");
    uploadTab.classList.remove("active");
    dragDropZone.style.display = "none";
    previewContainer.style.display = "none";
    cameraContainer.style.display = "flex";
    
    // Start Camera Stream
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false
      });
      video.srcObject = localStream;
    } catch (e) {
      console.error("Camera access failed:", e);
      showToast("Camera Error", "Could not access back camera device. Please use upload option.", "danger");
      uploadTab.click();
    }
  });

  function stopCamera() {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      localStream = null;
    }
    video.srcObject = null;
  }

  // Browse File triggers
  browseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  
  dragDropZone.addEventListener("click", () => fileInput.click());

  dragDropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dragDropZone.classList.add("dragover");
  });

  dragDropZone.addEventListener("dragleave", () => {
    dragDropZone.classList.remove("dragover");
  });

  dragDropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDropZone.classList.remove("dragover");
    if (e.dataTransfer.files.length > 0) {
      processSelectedImage(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
      processSelectedImage(e.target.files[0]);
    }
  });

  // Capture Photo
  captureBtn.addEventListener("click", () => {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    const dataUrl = canvas.toDataURL("image/jpeg");
    stopCamera();
    
    cameraContainer.style.display = "none";
    previewImg.src = dataUrl;
    previewContainer.style.display = "flex";
    
    analyzeImageOCR(dataUrl);
  });

  reselectBtn.addEventListener("click", () => {
    previewContainer.style.display = "none";
    previewImg.src = "";
    document.getElementById("raw-ocr-textarea").value = "";
    if (cameraTab.classList.contains("active")) {
      cameraTab.click();
    } else {
      dragDropZone.style.display = "flex";
    }
  });

  // Process Selected File
  function processSelectedImage(file) {
    const reader = new FileReader();
    reader.onload = (event) => {
      dragDropZone.style.display = "none";
      previewImg.src = event.target.result;
      previewContainer.style.display = "flex";
      analyzeImageOCR(event.target.result);
    };
    reader.readAsDataURL(file);
  }

  // PRESETS/DEMO SCANS FOR DEMONSTRATIONS
  const demoThumbs = document.querySelectorAll(".demo-thumb");
  demoThumbs.forEach(thumb => {
    thumb.addEventListener("click", () => {
      const presetKey = thumb.getAttribute("data-demo");
      const preset = MOCK_SCAN_PRESETS[presetKey];
      if (!preset) return;
      
      // Setup preview text/image simulation
      dragDropZone.style.display = "none";
      cameraContainer.style.display = "none";
      previewContainer.style.display = "flex";
      
      // Inject preset mock image
      if (presetKey === 'milk') {
        previewImg.src = "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=400&q=80";
      } else if (presetKey === 'amox') {
        previewImg.src = "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=400&q=80";
      } else {
        previewImg.src = "https://images.unsplash.com/photo-1554415707-6e8cfc93fe23?auto=format&fit=crop&w=400&q=80";
      }
      
      simulateScanningGlow(preset);
    });
  });

  // Load Preset Mock Items Button on Dashboard
  document.getElementById("load-demodata-btn").addEventListener("click", () => {
    const mockItems = [
      {
        id: "mock1",
        name: "Fresh Whole Strawberries",
        category: "Food",
        expiryDate: getOffsetISO(-2), // Expired 2 days ago
        quantity: 1,
        unit: "Box",
        rate: 0.5,
        addedDate: getOffsetISO(-8),
        status: "expired",
        notes: "From local farmers market. Keeps in crisper drawer.",
        consumed: false,
        donated: false
      },
      {
        id: "mock2",
        name: "Lactose-Free Almond Milk",
        category: "Food",
        expiryDate: getOffsetISO(3), // Expires in 3 days
        quantity: 1,
        unit: "Carton",
        rate: 0.25,
        addedDate: getOffsetISO(-4),
        status: "warning",
        notes: "Store in door shelf. Shake well before serving.",
        consumed: false,
        donated: false
      },
      {
        id: "mock3",
        name: "Paracetamol 500mg (Panadol)",
        category: "Medicine",
        expiryDate: getOffsetISO(45), // Safe
        quantity: 24,
        unit: "Tablets",
        rate: 2,
        addedDate: getOffsetISO(-5),
        status: "safe",
        notes: "Pain relief. Store in cool cabinet.",
        consumed: false,
        donated: false
      },
      {
        id: "mock4",
        name: "Greek Yogurt (Greek Gods)",
        category: "Food",
        expiryDate: getOffsetISO(8), // Safe
        quantity: 2,
        unit: "Cups",
        rate: 0.5,
        addedDate: getOffsetISO(-2),
        status: "safe",
        notes: "Rich in probiotics. Do not freeze.",
        consumed: false,
        donated: false
      },
      {
        id: "mock5",
        name: "Cough Syrup (Robitussin)",
        category: "Medicine",
        expiryDate: getOffsetISO(20), // Warning threshold is 30 days for medicines!
        quantity: 1,
        unit: "Bottle",
        rate: 0.1,
        addedDate: getOffsetISO(-10),
        status: "warning",
        notes: "Contains guaifenesin. Keep out of reach of children.",
        consumed: false,
        donated: false
      }
    ];

    state.items = [...mockItems, ...state.items];
    saveState();
    renderDashboard();
    renderInventory();
    showToast("Mock Data Loaded", "Successfully loaded 5 realistic items into inventory.", "success");
  });
}

// Generate offset ISO string
function getOffsetISO(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split("T")[0];
}

// SIMULATE SCANNING GLOW
function simulateScanningGlow(preset) {
  const overlay = document.getElementById("scanning-progress-overlay");
  const progressTitle = document.getElementById("scanner-progress-title");
  const progressDetail = document.getElementById("scanner-progress-detail");

  overlay.style.display = "flex";
  progressTitle.textContent = "AI Scanning preset...";
  progressDetail.textContent = "Initializing local neural network OCR";

  setTimeout(() => {
    progressTitle.textContent = "Analyzing characters...";
    progressDetail.textContent = "Matching date regex expressions...";
  }, 1000);

  setTimeout(() => {
    progressTitle.textContent = "Structured Data Found!";
    progressDetail.textContent = "Writing parameters to form.";
    
    // Hide overlay
    overlay.style.display = "none";

    // Auto populate details
    document.getElementById("raw-ocr-textarea").value = preset.rawText;
    document.getElementById("scan-prod-name").value = preset.name;
    document.getElementById("scan-prod-category").value = preset.category;
    document.getElementById("scan-prod-qty").value = preset.quantity;
    document.getElementById("scan-prod-unit").value = preset.unit;
    document.getElementById("scan-prod-notes").value = preset.notes;
    
    // Set appropriate dynamic expiry date based on offset days
    const expDate = new Date();
    expDate.setDate(expDate.getDate() + preset.expiryOffset);
    document.getElementById("scan-prod-expiry").value = expDate.toISOString().split("T")[0];
    
    showToast("Scan Complete", "Product specifications successfully filled out.", "success");
  }, 2200);
}

// IMAGE ANALYSIS CORE ENGINE
async function analyzeImageOCR(dataUrl) {
  const overlay = document.getElementById("scanning-progress-overlay");
  const progressTitle = document.getElementById("scanner-progress-title");
  const progressDetail = document.getElementById("scanner-progress-detail");
  const rawTextarea = document.getElementById("raw-ocr-textarea");

  overlay.style.display = "flex";
  progressTitle.textContent = "AI Processing Image...";
  progressDetail.textContent = "Checking configuration...";

  // CHECK GEMINI LIVE MODE
  if (state.settings.geminiApiKey && state.settings.geminiApiKey.trim() !== "") {
    progressTitle.textContent = "Gemini Vision Active";
    progressDetail.textContent = "Sending image to Google Gemini 2.5 Flash...";
    
    try {
      const base64Data = dataUrl.split(",")[1];
      const result = await callGeminiVisionAPI(base64Data, "image/jpeg");
      overlay.style.display = "none";
      
      if (result) {
        rawTextarea.value = JSON.stringify(result, null, 2);
        document.getElementById("scan-prod-name").value = result.name || "Extracted Item";
        document.getElementById("scan-prod-category").value = result.category || "Food";
        document.getElementById("scan-prod-qty").value = result.quantity || 1;
        document.getElementById("scan-prod-unit").value = result.unit || "Units";
        document.getElementById("scan-prod-notes").value = result.notes || "";
        if (result.expiry) {
          document.getElementById("scan-prod-expiry").value = result.expiry;
        }
        showToast("Gemini Scan Success", "Extracted structured information using Gemini AI Vision.", "success");
      } else {
        throw new Error("Empty Gemini response");
      }
      return;
    } catch (error) {
      console.error("Gemini API error:", error);
      showToast("Gemini Failed", "Vision API error, falling back to local Tesseract OCR.", "warning");
    }
  }

  // FALLBACK TESSERACT OCR MODE
  progressTitle.textContent = "Local Tesseract OCR Running";
  progressDetail.textContent = "Loading WebAssembly workers...";

  try {
    const worker = await Tesseract.createWorker('eng');
    
    progressTitle.textContent = "Parsing Text Characters";
    progressDetail.textContent = "Running image convolution filters...";
    
    const ret = await worker.recognize(dataUrl);
    const text = ret.data.text;
    rawTextarea.value = text;
    
    await worker.terminate();

    progressTitle.textContent = "Extracting Entities";
    progressDetail.textContent = "Applying lexical date patterns...";
    
    // Parse name candidate (e.g. first line of text)
    const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 2);
    let nameCandidate = "";
    if (lines.length > 0) {
      // Avoid generic receipt headers
      const blacklist = ["receipt", "welcome", "store", "market", "cashier", "invoice", "date"];
      const filteredLines = lines.filter(l => !blacklist.some(b => l.toLowerCase().includes(b)));
      if (filteredLines.length > 0) nameCandidate = filteredLines[0];
    }
    
    // Expiry date parser using regex
    let expiryCandidate = "";
    const dateRegexes = [
      /\b(\d{4})[-/](\d{2})[-/](\d{2})\b/, // YYYY-MM-DD
      /\b(\d{2})[-/](\d{2})[-/](\d{4})\b/, // DD-MM-YYYY
      /\b(\d{2})[A-Za-z]{3}(\d{2,4})\b/   // DDMMMYYYY
    ];
    
    for (const line of lines) {
      if (line.toLowerCase().includes("exp") || line.toLowerCase().includes("best") || line.toLowerCase().includes("use")) {
        for (const regex of dateRegexes) {
          const match = line.match(regex);
          if (match) {
            expiryCandidate = match[0];
            break;
          }
        }
      }
    }
    
    overlay.style.display = "none";
    
    if (nameCandidate) document.getElementById("scan-prod-name").value = nameCandidate;
    
    // Guess category from words
    const medWords = ["tablet", "mg", "capsule", "rx", "pill", "syrup", "amox", "aspirin", "vitamin"];
    const isMed = medWords.some(w => text.toLowerCase().includes(w));
    document.getElementById("scan-prod-category").value = isMed ? "Medicine" : "Food";
    
    if (expiryCandidate) {
      try {
        const parsedDate = new Date(expiryCandidate);
        if (!isNaN(parsedDate.getTime())) {
          document.getElementById("scan-prod-expiry").value = parsedDate.toISOString().split("T")[0];
        }
      } catch (err) {}
    }
    
    showToast("Tesseract Scan Complete", "Extracted text locally. Please verify values.", "success");
    
  } catch (error) {
    console.error("Local OCR Error:", error);
    overlay.style.display = "none";
    showToast("OCR Error", "Failed to extract text. Please fill in details manually.", "danger");
  }
}

// CALL GEMINI VISION DEVELOPER API
async function callGeminiVisionAPI(base64Data, mimeType) {
  const apiKey = state.settings.geminiApiKey;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  
  const payload = {
    contents: [{
      parts: [
        {
          text: "You are an AI optical character recognition assistant for an Expiry tracker app. Look at this product image or invoice. Extract: 1. Product Name, 2. Category ('Food' or 'Medicine'), 3. Expiry Date (YYYY-MM-DD format only, make a safe approximation if the year is unclear but do not invent, try to extract EXP/BB), 4. Quantity, 5. Unit. Return ONLY a valid JSON object matching the following structure without markdown wrapper: {\"name\": \"Name\", \"category\": \"Food\", \"expiry\": \"2026-08-30\", \"quantity\": 1, \"unit\": \"Carton\", \"notes\": \"Storage note\"}."
        },
        {
          inlineData: {
            mimeType: mimeType,
            data: base64Data
          }
        }
      ]
    }],
    generationConfig: {
      responseMimeType: "application/json"
    }
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Gemini response error status: ${response.status}`);
  }

  const json = await response.json();
  const textResponse = json.contents[0].parts[0].text;
  return JSON.parse(textResponse);
}

// Add Item Event listener
document.getElementById("scanner-manual-form").addEventListener("submit", (e) => {
  e.preventDefault();
  
  const name = document.getElementById("scan-prod-name").value;
  const category = document.getElementById("scan-prod-category").value;
  const expiryDate = document.getElementById("scan-prod-expiry").value;
  const quantity = parseFloat(document.getElementById("scan-prod-qty").value);
  const unit = document.getElementById("scan-prod-unit").value || "Units";
  const rate = parseFloat(document.getElementById("scan-prod-rate").value);
  const notes = document.getElementById("scan-prod-notes").value;
  
  if (!name || !category || !expiryDate) {
    showToast("Validation Error", "Please fill in all mandatory fields (*)", "warning");
    return;
  }
  
  const newItem = {
    id: 'prod_' + Math.random().toString(36).substr(2, 9),
    name: name,
    category: category,
    expiryDate: expiryDate,
    quantity: quantity,
    unit: unit,
    rate: rate,
    addedDate: new Date().toISOString().split("T")[0],
    status: 'safe',
    notes: notes,
    consumed: false,
    donated: false
  };
  
  newItem.status = evaluateItemStatus(newItem);
  
  state.items.unshift(newItem);
  saveState();
  
  showToast("Product Logged", `Successfully added ${name} to your tracking vault.`, "success");
  
  // Clear preview panel
  document.getElementById("preview-panel-container").style.display = "none";
  document.getElementById("scanned-image-preview").src = "";
  document.getElementById("raw-ocr-textarea").value = "";
  
  // Reset Form
  document.getElementById("scanner-manual-form").reset();
  const today = new Date();
  today.setDate(today.getDate() + 5);
  document.getElementById("scan-prod-expiry").value = today.toISOString().split("T")[0];
  
  // Switch back to Inventory view
  const invNavItem = document.querySelector('[data-view="inventory"]');
  if (invNavItem) invNavItem.click();
});

document.getElementById("scan-reset-btn").addEventListener("click", () => {
  document.getElementById("scanner-manual-form").reset();
});

// AI KITCHEN & RECIPES CONTROLLER
function initKitchen() {
  document.getElementById("generate-recipes-btn").addEventListener("click", async () => {
    const selectedCheckboxes = document.querySelectorAll(".kitchen-checkbox:checked");
    const ingredients = Array.from(selectedCheckboxes).map(c => c.value);
    
    if (ingredients.length === 0) {
      showToast("Ingredients Error", "Please select at least one nearing-expiry ingredient.", "warning");
      return;
    }
    
    const container = document.getElementById("recipes-output-container");
    container.innerHTML = `
      <div class="empty-state">
        <div class="spinner" style="margin-bottom:1rem;"></div>
        <h4>AI Chef is formulating...</h4>
        <p class="text-secondary">Matching selected expiring food items with culinary instructions.</p>
      </div>
    `;
    
    // Check if Gemini API is available
    if (state.settings.geminiApiKey && state.settings.geminiApiKey.trim() !== "") {
      try {
        const recipes = await generateGeminiRecipes(ingredients);
        renderGeminiRecipes(recipes);
      } catch (err) {
        console.error("Gemini recipes failed:", err);
        showToast("Gemini Recipe Failed", "Using local fallback recipe matches.", "warning");
        suggestLocalRecipes(ingredients);
      }
    } else {
      setTimeout(() => {
        suggestLocalRecipes(ingredients);
      }, 1500);
    }
  });
}

function renderKitchen() {
  const container = document.getElementById("kitchen-ingredients-list");
  
  refreshItemsStatus();
  
  // Only foods expiring soon or expired (warning or expired status)
  const expiringFoods = state.items.filter(i => 
    i.category === 'Food' && 
    !i.consumed && 
    !i.donated && 
    (i.status === 'warning' || i.status === 'expired')
  );
  
  container.innerHTML = "";
  
  if (expiringFoods.length === 0) {
    container.innerHTML = `
      <p class="text-secondary text-small" style="padding: 1rem 0;">No foods near expiry. Excellent fridge management!</p>
    `;
    document.getElementById("generate-recipes-btn").disabled = true;
    return;
  }
  
  document.getElementById("generate-recipes-btn").disabled = false;
  
  expiringFoods.forEach(food => {
    const daysLeft = getDaysRemaining(food.expiryDate);
    const row = document.createElement("label");
    row.className = "ingredient-checkbox-row";
    
    const daysText = daysLeft <= 0 ? "Expired" : `Expires in ${daysLeft}d`;
    const badgeClass = daysLeft <= 0 ? "text-rose" : "text-amber";
    
    row.innerHTML = `
      <div class="checkbox-container">
        <input type="checkbox" class="kitchen-checkbox" value="${food.name}" checked>
        <span class="checkmark"></span>
        <div class="ing-label-details">
          <strong>${food.name}</strong>
          <span class="ing-expiry ${badgeClass}">${daysText} (Qty: ${food.quantity} ${food.unit})</span>
        </div>
      </div>
    `;
    container.appendChild(row);
  });
}

// Local suggestions fallback matching algorithm
function suggestLocalRecipes(ingredients) {
  const container = document.getElementById("recipes-output-container");
  container.innerHTML = "";
  
  // simple matching score
  const matched = LOCAL_RECIPES.map(recipe => {
    let score = 0;
    ingredients.forEach(ing => {
      const match = recipe.ingredients.some(ri => ing.toLowerCase().includes(ri.toLowerCase()));
      if (match) score += 25;
    });
    
    return { ...recipe, score: score + recipe.matchPct - 80 };
  })
  .filter(r => r.score > 0)
  .sort((a,b) => b.score - a.score);
  
  if (matched.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="empty-icon">
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
        </svg>
        <h4>No exact local recipe match</h4>
        <p class="text-secondary">Try selecting different ingredients, or input a Gemini API key in settings for unlimited generative recipe suggestions.</p>
      </div>
    `;
    return;
  }
  
  matched.forEach(recipe => {
    const card = document.createElement("div");
    card.className = "recipe-result-card";
    
    const ingHTML = recipe.ingredients.map(i => `<li>${i}</li>`).join("");
    const stepsHTML = recipe.steps.map(s => `<li>${s}</li>`).join("");
    
    card.innerHTML = `
      <div class="recipe-header-row">
        <div>
          <h4 class="recipe-title">${recipe.name}</h4>
          <div class="recipe-meta-badges">
            <span class="badge badge-cyan">${recipe.prepTime}</span>
            <span class="badge badge-green">Match score: ${recipe.score}%</span>
          </div>
        </div>
      </div>
      <div class="recipe-subsections">
        <div class="recipe-ingredients-col">
          <h5>Ingredients needed</h5>
          <ul class="recipe-ing-list">
            ${ingHTML}
          </ul>
        </div>
        <div class="recipe-instructions-col">
          <h5>Step-by-step instructions</h5>
          <ol class="recipe-steps-list">
            ${stepsHTML}
          </ol>
        </div>
      </div>
    `;
    
    container.appendChild(card);
  });
}

// Generate Recipes from Gemini AI
async function generateGeminiRecipes(ingredients) {
  const apiKey = state.settings.geminiApiKey;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  
  const prompt = `You are a culinary expert specialized in reducing household food waste. Design 2 recipes that utilize the following soon-to-expire ingredients: [${ingredients.join(", ")}].
  Structure the output strictly as a JSON array of recipe objects, containing:
  - name: String,
  - prepTime: String (e.g. '15 Mins'),
  - matchPct: Number (1-100 indicating closeness of ingredients match),
  - ingredients: Array of strings,
  - steps: Array of strings.
  Ensure the response is valid JSON and contains NO markdown wrappers or comments.`;
  
  const payload = {
    contents: [{
      parts: [{ text: prompt }]
    }],
    generationConfig: {
      responseMimeType: "application/json"
    }
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) throw new Error("API call failed");

  const json = await response.json();
  const textResponse = json.contents[0].parts[0].text;
  return JSON.parse(textResponse);
}

function renderGeminiRecipes(recipes) {
  const container = document.getElementById("recipes-output-container");
  container.innerHTML = "";
  
  recipes.forEach(recipe => {
    const card = document.createElement("div");
    card.className = "recipe-result-card";
    
    const ingHTML = recipe.ingredients.map(i => `<li>${i}</li>`).join("");
    const stepsHTML = recipe.steps.map(s => `<li>${s}</li>`).join("");
    
    card.innerHTML = `
      <div class="recipe-header-row">
        <div>
          <h4 class="recipe-title">${recipe.name}</h4>
          <div class="recipe-meta-badges">
            <span class="badge badge-cyan">${recipe.prepTime}</span>
            <span class="badge badge-purple">Generative Recipe</span>
            <span class="badge badge-green">Match: ${recipe.matchPct}%</span>
          </div>
        </div>
      </div>
      <div class="recipe-subsections">
        <div class="recipe-ingredients-col">
          <h5>Ingredients</h5>
          <ul class="recipe-ing-list">
            ${ingHTML}
          </ul>
        </div>
        <div class="recipe-instructions-col">
          <h5>Steps</h5>
          <ol class="recipe-steps-list">
            ${stepsHTML}
          </ol>
        </div>
      </div>
    `;
    
    container.appendChild(card);
  });
}

// DONATIONS PORTAL CONTROLLER
function initDonations() {
  document.getElementById("donation-pickup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    
    const org = document.getElementById("don-org").value;
    const date = document.getElementById("don-date").value;
    const time = document.getElementById("don-time").value;
    const address = document.getElementById("don-address").value;
    
    const eligibleItems = getEligibleDonationItems();
    if (eligibleItems.length === 0) {
      showToast("Donation Issue", "There are no eligible items in stock to donate.", "warning");
      return;
    }
    
    // Guess overall category
    let category = "Mixed";
    const hasFood = eligibleItems.some(i => i.category === 'Food');
    const hasMed = eligibleItems.some(i => i.category === 'Medicine');
    if (hasFood && !hasMed) category = 'Food';
    if (!hasFood && hasMed) category = 'Medicine';
    
    const pickupTicket = {
      id: 'pickup_' + Math.random().toString(36).substr(2, 9),
      org: org,
      date: date,
      time: time,
      address: address,
      category: category,
      itemsCount: eligibleItems.length
    };
    
    // Add pickup
    state.pickups.unshift(pickupTicket);
    
    // Mark items as donated
    const eligibleIds = eligibleItems.map(i => i.id);
    state.items = state.items.map(item => {
      if (eligibleIds.includes(item.id)) {
        item.donated = true;
      }
      return item;
    });
    
    saveState();
    showToast("Pickup Scheduled", `Courier scheduled for ${date}. ${eligibleItems.length} items dispatched.`, "success");
    
    // Reset Form
    document.getElementById("donation-pickup-form").reset();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    document.getElementById("don-date").value = tomorrow.toISOString().split("T")[0];
    
    renderDonations();
    renderDashboard();
  });
}

function getEligibleDonationItems() {
  return state.items.filter(i => {
    if (i.consumed || i.donated) return false;
    const daysLeft = getDaysRemaining(i.expiryDate);
    
    if (i.category === 'Food') {
      return daysLeft >= 7; // Foods with > 7 days remaining
    } else if (i.category === 'Medicine') {
      return daysLeft >= 30; // Medicines with > 30 days remaining
    }
    return false;
  });
}

function renderDonations() {
  const container = document.getElementById("donation-eligible-list");
  const countBadge = document.getElementById("donation-eligible-count");
  const ticketContainer = document.getElementById("scheduled-pickups-container");
  
  refreshItemsStatus();
  const eligible = getEligibleDonationItems();
  countBadge.textContent = `${eligible.length} Items`;
  
  container.innerHTML = "";
  
  if (eligible.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="text-secondary text-small">No eligible donation stock. Foods must have at least 7 days, and Medicines 30 days of remaining shelf life to be donated safely.</p>
      </div>
    `;
  } else {
    eligible.forEach(item => {
      const daysLeft = getDaysRemaining(item.expiryDate);
      const row = document.createElement("div");
      row.className = "eligible-item";
      row.innerHTML = `
        <div class="eligible-item-details">
          <h4>${item.name}</h4>
          <span class="text-muted text-small">${item.category} • Shelf-life: ${daysLeft} days left</span>
        </div>
        <button class="btn btn-secondary btn-small" onclick="handleQuickDonate('${item.id}')">Donate Now</button>
      `;
      container.appendChild(row);
    });
  }
  
  // Render Scheduled Pickups
  ticketContainer.innerHTML = "";
  if (state.pickups.length === 0) {
    ticketContainer.innerHTML = `
      <div class="empty-state">
        <p class="text-secondary text-small">No pickups scheduled yet.</p>
      </div>
    `;
  } else {
    state.pickups.forEach(ticket => {
      const ticketCard = document.createElement("div");
      const ticketTypeClass = ticket.category === 'Medicine' ? 'med-pickup' : '';
      ticketCard.className = `pickup-ticket ${ticketTypeClass}`;
      
      ticketCard.innerHTML = `
        <div class="ticket-main">
          <h4>${ticket.org}</h4>
          <div class="ticket-meta">
            <span>📅 Pickup Date: <strong>${ticket.date}</strong></span>
            <span>🕒 Time: ${ticket.time}</span>
            <span>📍 Address: ${ticket.address}</span>
          </div>
        </div>
        <div style="text-align: right;">
          <span class="badge ${ticket.category === 'Medicine' ? 'badge-purple' : 'badge-cyan'}">${ticket.category}</span>
          <p class="text-muted text-micro" style="margin-top:0.35rem;">${ticket.itemsCount} items</p>
        </div>
      `;
      ticketContainer.appendChild(ticketCard);
    });
  }
}

// ANALYTICS PANEL CONTROLLER
function renderAnalytics() {
  refreshItemsStatus();
  
  const allItems = state.items;
  const finished = allItems.filter(i => i.consumed || i.donated);
  const consumedCount = allItems.filter(i => i.consumed).length;
  const donatedCount = allItems.filter(i => i.donated).length;
  const expiredAndWasted = allItems.filter(i => i.status === 'expired' && !i.consumed && !i.donated).length;
  
  // Waste Saved pct
  let wasteSavedPct = 0;
  const totalResolution = finished.length + expiredAndWasted;
  if (totalResolution > 0) {
    wasteSavedPct = Math.round((finished.length / totalResolution) * 100);
  } else {
    wasteSavedPct = 100;
  }
  
  // Carbon calculation: 1.5kg CO2e per item average
  const carbonSavedVal = (consumedCount * 1.8 + donatedCount * 2.2).toFixed(1);
  
  // Money saved calculation
  // Assume: Food unit cost average = $4.50, Med cost average = $15.00
  let cashSaved = 0;
  finished.forEach(i => {
    cashSaved += i.category === 'Food' ? 4.50 : 18.00;
  });
  
  // Bind Analytics UI Numbers
  document.getElementById("anal-total-saved-pct").textContent = `${wasteSavedPct}%`;
  document.getElementById("anal-carbon-saved").textContent = `${carbonSavedVal} kg CO₂e`;
  document.getElementById("anal-cash-saved").textContent = `$${cashSaved.toFixed(2)}`;
  
  // Draw Custom bar charts
  const totalCount = allItems.filter(i => !i.consumed && !i.donated).length;
  const foodCount = allItems.filter(i => i.category === 'Food' && !i.consumed && !i.donated).length;
  const medicineCount = allItems.filter(i => i.category === 'Medicine' && !i.consumed && !i.donated).length;
  const expiredCount = allItems.filter(i => i.status === 'expired' && !i.consumed && !i.donated).length;
  
  let foodPct = 0, medPct = 0, expiredPct = 0;
  if (totalCount > 0) {
    foodPct = Math.round((foodCount / totalCount) * 100);
    medPct = Math.round((medicineCount / totalCount) * 100);
    expiredPct = Math.round((expiredCount / totalCount) * 100);
  }
  
  document.getElementById("chart-food-bar").style.width = `${foodPct}%`;
  document.getElementById("chart-food-val").textContent = `${foodCount} Items (${foodPct}%)`;
  
  document.getElementById("chart-medicine-bar").style.width = `${medPct}%`;
  document.getElementById("chart-medicine-val").textContent = `${medicineCount} Items (${medPct}%)`;
  
  document.getElementById("chart-expired-bar").style.width = `${expiredPct}%`;
  document.getElementById("chart-expired-val").textContent = `${expiredCount} Items (${expiredPct}%)`;
  
  // Predictive Consumption Velocity list
  const velocityContainer = document.getElementById("analytics-velocity-list");
  velocityContainer.innerHTML = "";
  
  const activeItems = allItems.filter(i => !i.consumed && !i.donated);
  
  if (activeItems.length === 0) {
    velocityContainer.innerHTML = `
      <div class="empty-state">
        <p class="text-secondary">No items in stock. Add items to review predictive consumption pattern details.</p>
      </div>
    `;
    return;
  }
  
  activeItems.forEach(item => {
    const daysLeft = getDaysRemaining(item.expiryDate);
    
    // Consumption prediction velocity
    // If rate is 0.5 unit/day, quantity is 2 -> depletion takes 4 days.
    // Compare depletion days with shelf-life (days remaining)
    const depletionDays = Math.ceil(item.quantity / item.rate);
    const difference = daysLeft - depletionDays;
    
    const row = document.createElement("div");
    row.className = "velocity-row";
    
    let indicatorText = "";
    let indicatorColor = "";
    let rateLabel = "Normal";
    if (item.rate <= 0.2) rateLabel = "Slow";
    if (item.rate >= 1.0) rateLabel = "Fast";
    
    if (daysLeft <= 0) {
      indicatorText = "⚠️ Expired. Already wasted.";
      indicatorColor = "text-rose";
    } else if (difference < 0) {
      // depletes after expiry, warning
      const overflowQty = Math.round(Math.abs(difference) * item.rate * 10) / 10;
      indicatorText = `⚠️ Depletion alert: Will expire with approx ${overflowQty} ${item.unit} remaining!`;
      indicatorColor = "text-amber";
    } else {
      indicatorText = `✓ Safe pattern: Depletes ${difference} days before expiry date.`;
      indicatorColor = "text-green";
    }
    
    row.innerHTML = `
      <div class="velocity-header">
        <span>${item.name}</span>
        <span class="text-muted">Rate: ${rateLabel} (${item.rate}/day)</span>
      </div>
      <div class="velocity-bar-track">
        <div class="bar-fill bg-cyan" style="width: ${Math.min(100, Math.round((daysLeft / 60) * 100))}%;" title="Shelf Life"></div>
      </div>
      <span class="velocity-indicator-txt ${indicatorColor}">${indicatorText}</span>
    `;
    velocityContainer.appendChild(row);
  });
}

// SETTINGS VIEW CONTROLLERS
function initSettings() {
  const saveKeyBtn = document.getElementById("save-api-key-btn");
  const keyInput = document.getElementById("settings-gemini-key");
  const warnFood = document.getElementById("warn-food-days");
  const warnMed = document.getElementById("warn-medicine-days");
  const enablePush = document.getElementById("enable-browser-notifications");
  const clearDataBtn = document.getElementById("clear-all-data-btn");

  // Load current setting values
  if (state.settings.geminiApiKey) {
    keyInput.value = state.settings.geminiApiKey;
  }
  warnFood.value = state.settings.warnFoodDays;
  warnMed.value = state.settings.warnMedicineDays;
  enablePush.checked = state.settings.pushNotifications;

  // Save API Key
  saveKeyBtn.addEventListener("click", () => {
    state.settings.geminiApiKey = keyInput.value.trim();
    saveState();
    syncApiStatusBadge();
    showToast("Settings Updated", "Gemini API Key configuration saved successfully.", "success");
  });

  // Settings Change Handlers
  warnFood.addEventListener("change", () => {
    state.settings.warnFoodDays = parseInt(warnFood.value);
    saveState();
    showToast("Settings Updated", "Food warning threshold updated.", "success");
  });

  warnMed.addEventListener("change", () => {
    state.settings.warnMedicineDays = parseInt(warnMed.value);
    saveState();
    showToast("Settings Updated", "Medicine warning threshold updated.", "success");
  });

  enablePush.addEventListener("change", () => {
    state.settings.pushNotifications = enablePush.checked;
    if (enablePush.checked) {
      if (Notification.permission === "default") {
        Notification.requestPermission().then(permission => {
          if (permission !== "granted") {
            enablePush.checked = false;
            state.settings.pushNotifications = false;
            showToast("Notifications Blocked", "Please grant notification permission in your browser.", "warning");
          } else {
            showToast("Notifications Enabled", "You will now receive desktop alerts for expiring items.", "success");
          }
          saveState();
        });
      } else if (Notification.permission === "denied") {
        enablePush.checked = false;
        state.settings.pushNotifications = false;
        saveState();
        showToast("Notifications Blocked", "Permission denied. Enable it in browser settings.", "warning");
      }
    } else {
      saveState();
      showToast("Notifications Disabled", "Desktop notifications turned off.", "success");
    }
  });

  // Reset Storage
  clearDataBtn.addEventListener("click", () => {
    if (confirm("Are you sure you want to wipe all local data? This deletes the entire inventory list, pickups, and settings!")) {
      localStorage.removeItem("ai_expiry_guardian_state");
      state = {
        items: [],
        pickups: [],
        settings: {
          geminiApiKey: '',
          warnFoodDays: 7,
          warnMedicineDays: 30,
          pushNotifications: false
        }
      };
      saveState();
      keyInput.value = "";
      warnFood.value = 7;
      warnMed.value = 30;
      enablePush.checked = false;
      syncApiStatusBadge();
      
      showToast("Database Reset", "All local inventory has been wiped.", "warning");
      renderDashboard();
      renderInventory();
      renderKitchen();
      renderDonations();
    }
  });
}
