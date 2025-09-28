// Prevent duplicate loading
if (window.PowerPlayApp) {
  console.warn("⚠️ PowerPlayApp already loaded, skipping...");
} else {
  class PowerPlayApp {
    constructor() {
      this.socket = null;
      this.charts = {};
      this.currentData = null;
      this.initialized = false;
      this.notifications = [];
      this.notificationCount = 0;
      this.lastNotificationTime = Date.now();
      this.dailyEnergyInterval = null;
      this.lastDailyUpdate = 0;

      console.log("🏗️ PowerPlayApp constructor called");
      console.log("📊 Initial charts object:", this.charts);

      this.init();
    }

    async init() {
      try {
        console.log("🚀 Starting PowerPlay initialization...");

        // Initialize loading screen
        this.showLoadingScreen();

        // Initialize UI components first (non-blocking)
        console.log("🎨 Initializing UI components...");
        this.initializeUI();

        console.log("🔗 Binding events...");
        this.bindEvents();

        console.log("📊 Initializing charts...");
        this.initializeCharts();

        // Ensure charts are fully ready before proceeding
        console.log("⏳ Waiting for charts to be fully initialized...");
        setTimeout(() => {
          console.log("✅ Charts should be ready");
          this.hideLoadingScreen();
        }, 500);

        // Loading screen will be hidden by timeout above

        // Load data in background (non-blocking) - but only after charts are ready
        console.log("📡 Loading initial data in background...");
        setTimeout(() => {
          this.loadInitialData().catch((error) => {
            console.warn(
              "⚠️ Initial data loading failed, continuing with basic functionality:",
              error
            );
          });
        }, 600);

        // Initialize socket in background (non-blocking)
        console.log("🔌 Initializing socket in background...");
        this.initializeSocket()
          .catch((error) => {
            console.warn(
              "⚠️ Socket initialization failed, using polling mode:",
              error
            );
            this.startPollingUpdates();
          })
          .then(() => {
            this.startRealTimeUpdates();
          });

        // Start daily energy usage tracking immediately
        console.log("⚡ Starting daily energy usage tracking...");

        // Force an immediate update to test
        setTimeout(() => {
          console.log("🔧 Forcing immediate daily energy update...");
          this.updateDailyEnergyUsage().catch((e) =>
            console.error("❌ Immediate update failed:", e)
          );
        }, 2000);

        setTimeout(() => {
          this.startDailyEnergyTracking();
        }, 3000); // Give the UI time to load

        this.initialized = true;
        console.log("🎯 PowerPlay initialized successfully!");
      } catch (error) {
        console.error("❌ Initialization failed:", error);
        this.handleInitializationError(error);
      }
    }

    showLoadingScreen() {
      const loadingScreen = document.getElementById("loading-screen");
      if (loadingScreen) {
        loadingScreen.style.display = "flex";
      }
    }

    hideLoadingScreen() {
      console.log("🔄 Hiding loading screen...");
      const loadingScreen = document.getElementById("loading-screen");
      if (loadingScreen) {
        // Hide immediately for faster experience
        setTimeout(() => {
          loadingScreen.classList.add("hidden");
          setTimeout(() => {
            loadingScreen.style.display = "none";
            console.log("✅ Loading screen hidden");
          }, 300);
        }, 100); // Reduced from 500ms to 100ms
      }
    }

    handleInitializationError(error) {
      console.error("🚨 Handling initialization error:", error);
      const loadingScreen = document.getElementById("loading-screen");
      if (loadingScreen) {
        const loadingContent = loadingScreen.querySelector(".loading-content");
        if (loadingContent) {
          loadingContent.innerHTML = `
                    <div class="loading-spinner" style="border-top-color: #ef4444;"></div>
                    <h2 style="color: #ef4444;">Connection Error</h2>
                    <p>Unable to connect to the energy monitoring system.</p>
                    <button onclick="location.reload()" style="
                        background: #ef4444; 
                        color: white; 
                        border: none; 
                        padding: 10px 20px; 
                        border-radius: 8px; 
                        cursor: pointer;
                        margin-top: 20px;
                    ">Retry</button>
                `;
        }
      }

      // Try to initialize in fallback mode after 3 seconds
      setTimeout(() => {
        this.initializeFallbackMode();
      }, 3000);
    }

    initializeFallbackMode() {
      console.log("🔄 Initializing fallback mode...");
      try {
        // Hide loading screen and show basic interface
        const loadingScreen = document.getElementById("loading-screen");
        if (loadingScreen) {
          loadingScreen.style.display = "none";
        }

        // Initialize basic functionality without websockets
        this.initializeUI();
        this.initializeCharts();
        this.bindEvents();

        // Start polling instead of websockets
        this.startPollingUpdates();

        // Also start daily energy tracking in fallback mode
        setTimeout(() => {
          console.log("🔧 Starting daily energy tracking in fallback mode...");
          this.updateDailyEnergyUsage().catch((e) =>
            console.error("❌ Fallback daily update failed:", e)
          );
          this.startDailyEnergyTracking();
        }, 2000);

        console.log("✅ Fallback mode initialized");
      } catch (error) {
        console.error("❌ Fallback mode failed:", error);
      }
    }

    startPollingUpdates() {
      console.log("🔄 Starting polling updates (fallback mode)...");
      // Poll for updates every 10 seconds
      setInterval(() => {
        this.fetchCurrentConsumption();
        // Also update daily energy usage
        this.updateDailyEnergyUsage().catch((e) =>
          console.error("❌ Polling daily update failed:", e)
        );
      }, 10000);

      // Initial fetch
      this.fetchCurrentConsumption();
      // Initial daily energy fetch
      setTimeout(() => {
        this.updateDailyEnergyUsage().catch((e) =>
          console.error("❌ Initial daily update failed:", e)
        );
      }, 1000);
    }

    async initializeSocket() {
      return new Promise((resolve) => {
        try {
          console.log("🔌 Attempting socket connection...");
          this.socket = io({
            timeout: 5000,
            transports: ["websocket", "polling"],
          });

          // Set up connection timeout
          const connectionTimeout = setTimeout(() => {
            console.log(
              "⚠️ Socket connection timeout, continuing without real-time updates"
            );
            resolve(); // Don't reject, just continue
          }, 3000);

          this.socket.on("connect", () => {
            console.log("✅ Connected to server via socket");
            clearTimeout(connectionTimeout);
            this.updateConnectionStatus("Connected", true);
            resolve();
          });

          this.socket.on("disconnect", () => {
            console.log("🔌 Disconnected from server");
            this.updateConnectionStatus("Disconnected", false);
          });

          this.socket.on("energy_update", (data) => {
            console.log("📊 Received energy update:", data);
            this.updateRealTimeData(data);
          });

          this.socket.on("connect_error", (error) => {
            console.log(
              "⚠️ Socket connection error, continuing in polling mode:",
              error
            );
            clearTimeout(connectionTimeout);
            this.updateConnectionStatus("Polling Mode", false);
            resolve(); // Don't fail initialization due to socket issues
          });
        } catch (error) {
          console.error("❌ Socket initialization failed:", error);
          this.updateConnectionStatus("Connection Failed", false);
          resolve(); // Don't fail initialization
        }
      });
    }

    initializeUI() {
      try {
        console.log("🎨 Initializing navigation...");
        // Navigation
        this.initializeNavigation();

        console.log("📱 Initializing mobile menu...");
        // Mobile menu
        this.initializeMobileMenu();

        console.log("🗂️ Initializing modals...");
        // Modals
        this.initializeModals();

        console.log("🔔 Initializing notifications...");
        // Notifications
        this.initializeNotifications();

        console.log("📝 Initializing forms...");
        // Form handling
        this.initializeFormHandling();

        console.log("🔧 Initializing device interactions...");
        // Device interactions
        this.initializeDeviceInteractions();

        console.log("⚙️ Initializing settings...");
        // Settings functionality
        this.initializeSettings();

        console.log("⏰ Updating timestamps...");
        // Update timestamps
        this.updateLastUpdateTime();
        setInterval(() => this.updateLastUpdateTime(), 30000); // Update every 30 seconds

        console.log("✅ UI initialization complete");
      } catch (error) {
        console.error("❌ UI initialization failed:", error);
        // Continue anyway - basic UI should still work

        // Try to initialize mobile menu as a fallback
        try {
          console.log("🔧 Attempting fallback mobile menu initialization...");
          this.initializeMobileMenuFallback();
        } catch (fallbackError) {
          console.error("❌ Fallback mobile menu failed:", fallbackError);
        }
      }
    }

    initializeNavigation() {
      const navLinks = document.querySelectorAll(".nav-link");
      navLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
          e.preventDefault();

          // Remove active class from all links
          navLinks.forEach((l) => l.classList.remove("active"));

          // Add active class to clicked link
          link.classList.add("active");

          // Smooth scroll to section (if exists)
          const target = link.getAttribute("href");
          if (target.startsWith("#")) {
            const section = document.querySelector(target);
            if (section) {
              section.scrollIntoView({ behavior: "smooth" });
            }
          }
        });
      });
    }

    initializeMobileMenu() {
      console.log("🔧 Initializing mobile menu...");

      const mobileToggle = document.getElementById("mobile-menu-toggle");
      const navMenu = document.getElementById("nav-menu");

      console.log("📱 Mobile toggle element:", mobileToggle);
      console.log("📱 Nav menu element:", navMenu);

      if (mobileToggle && navMenu) {
        console.log("✅ Mobile menu elements found, adding event listeners...");

        // Remove any existing event listeners by cloning the element
        const newMobileToggle = mobileToggle.cloneNode(true);
        mobileToggle.parentNode.replaceChild(newMobileToggle, mobileToggle);

        // Add click event listener with debugging
        newMobileToggle.addEventListener("click", (e) => {
          console.log("🖱️ Mobile menu toggle clicked!");
          e.preventDefault();
          e.stopPropagation();

          const isActive = navMenu.classList.contains("mobile-active");
          console.log("📱 Menu currently active:", isActive);

          navMenu.classList.toggle("mobile-active");
          console.log(
            "📱 Menu active after toggle:",
            navMenu.classList.contains("mobile-active")
          );

          // Update hamburger icon
          const icon = newMobileToggle.querySelector("i");
          if (navMenu.classList.contains("mobile-active")) {
            icon.classList.remove("fa-bars");
            icon.classList.add("fa-times");
            console.log("🔄 Changed icon to X");
          } else {
            icon.classList.remove("fa-times");
            icon.classList.add("fa-bars");
            console.log("🔄 Changed icon to hamburger");
          }
        });

        // Close mobile menu when clicking nav links
        const navLinks = navMenu.querySelectorAll(".nav-link");
        console.log("🔗 Found nav links:", navLinks.length);

        navLinks.forEach((link) => {
          link.addEventListener("click", () => {
            console.log("🔗 Nav link clicked, closing mobile menu");
            navMenu.classList.remove("mobile-active");
            const icon = newMobileToggle.querySelector("i");
            icon.classList.remove("fa-times");
            icon.classList.add("fa-bars");
          });
        });

        // Handle window resize - ensure desktop menu is visible
        window.addEventListener("resize", () => {
          if (window.innerWidth > 768) {
            // Desktop view - ensure menu is visible and reset mobile state
            navMenu.classList.remove("mobile-active");
            navMenu.style.display = "";
            const icon = newMobileToggle.querySelector("i");
            icon.classList.remove("fa-times");
            icon.classList.add("fa-bars");
          } else {
            // Mobile view - hide menu unless actively toggled
            if (!navMenu.classList.contains("mobile-active")) {
              navMenu.style.display = "";
            }
          }
        });

        // Close mobile menu when clicking outside
        document.addEventListener("click", (e) => {
          if (window.innerWidth <= 768) {
            const isClickInsideNav = navMenu.contains(e.target);
            const isClickOnToggle = newMobileToggle.contains(e.target);

            if (
              !isClickInsideNav &&
              !isClickOnToggle &&
              navMenu.classList.contains("mobile-active")
            ) {
              console.log("👆 Clicked outside, closing mobile menu");
              navMenu.classList.remove("mobile-active");
              const icon = newMobileToggle.querySelector("i");
              icon.classList.remove("fa-times");
              icon.classList.add("fa-bars");
            }
          }
        });

        console.log("✅ Mobile menu initialization complete!");
      } else {
        console.error("❌ Mobile menu elements not found!");
        console.error("Mobile toggle:", mobileToggle);
        console.error("Nav menu:", navMenu);
      }
    }

    initializeMobileMenuFallback() {
      console.log("🆘 Initializing fallback mobile menu...");

      // Simple fallback that uses direct DOM manipulation
      setTimeout(() => {
        const mobileToggle = document.querySelector(
          "#mobile-menu-toggle, .mobile-menu-toggle"
        );
        const navMenu = document.querySelector("#nav-menu, .nav-menu");

        if (mobileToggle && navMenu) {
          console.log("✅ Fallback: Found mobile elements");

          mobileToggle.onclick = function (e) {
            console.log("📱 Fallback: Mobile toggle clicked");
            e.preventDefault();

            if (navMenu.style.display === "block") {
              navMenu.style.display = "none";
              navMenu.classList.remove("mobile-active");
            } else {
              navMenu.style.display = "block";
              navMenu.classList.add("mobile-active");
            }

            // Update icon
            const icon = mobileToggle.querySelector("i");
            if (icon) {
              if (navMenu.classList.contains("mobile-active")) {
                icon.className = "fas fa-times";
              } else {
                icon.className = "fas fa-bars";
              }
            }
          };

          console.log("✅ Fallback mobile menu initialized");
        } else {
          console.error("❌ Fallback: Mobile elements not found");
        }
      }, 1000); // Give DOM time to fully load
    }

    initializeModals() {
      // Limit Modal
      const limitModal = document.getElementById("limit-modal");
      const closeLimitModal = document.getElementById("close-limit-modal");
      const cancelLimit = document.getElementById("cancel-limit");

      if (closeLimitModal) {
        closeLimitModal.addEventListener("click", () => {
          this.hideModal("limit-modal");
        });
      }

      if (cancelLimit) {
        cancelLimit.addEventListener("click", () => {
          this.hideModal("limit-modal");
        });
      }

      // Close modal when clicking outside
      if (limitModal) {
        limitModal.addEventListener("click", (e) => {
          if (e.target === limitModal) {
            this.hideModal("limit-modal");
          }
        });
      }
    }

    initializeNotifications() {
      console.log("🔔 Setting up dynamic notification system...");

      const notificationBtn = document.getElementById("notifications-btn");
      const notificationPanel = document.getElementById("notification-panel");
      const closeNotifications = document.getElementById("close-notifications");

      if (notificationBtn) {
        notificationBtn.addEventListener("click", () => {
          notificationPanel.classList.toggle("active");
          this.markNotificationsAsRead();
        });
      }

      if (closeNotifications) {
        closeNotifications.addEventListener("click", () => {
          notificationPanel.classList.remove("active");
        });
      }

      // Close notifications when clicking outside
      document.addEventListener("click", (e) => {
        if (
          !notificationBtn.contains(e.target) &&
          !notificationPanel.contains(e.target)
        ) {
          notificationPanel.classList.remove("active");
        }
      });

      // Initialize with some sample notifications
      this.initializeNotificationData();

      // Start real-time notification generation
      this.startNotificationGenerator();

      // Update badge count
      this.updateNotificationBadge();

      console.log("✅ Dynamic notification system initialized");
    }

    initializeNotificationData() {
      this.notifications = [
        {
          id: 1,
          type: "warning",
          title: "High Usage Alert",
          message: "AC consumption exceeded daily limit by 15%",
          timestamp: new Date(Date.now() - 5 * 60 * 1000),
          read: false,
          persistent: true,
        },
        {
          id: 2,
          type: "success",
          title: "Energy Goal Achieved",
          message: "You saved 25% energy this week!",
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
          read: false,
          persistent: true,
        },
        {
          id: 3,
          type: "info",
          title: "Maintenance Reminder",
          message: "Schedule AC filter cleaning for optimal efficiency",
          timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
          read: false,
          persistent: true,
        },
      ];
      this.notificationCount = this.notifications.filter((n) => !n.read).length;
    }

    startNotificationGenerator() {
      // Generate notifications based on energy consumption patterns
      setInterval(() => {
        this.generateSmartNotification();
      }, 30000); // Check every 30 seconds

      // Generate time-based notifications
      setInterval(() => {
        this.generateTimeBasedNotification();
      }, 60000); // Check every minute
    }

    generateSmartNotification() {
      if (!this.currentData) return;

      const now = new Date();
      const notifications = [];

      // High consumption alert
      if (this.currentData.total_consumption > 25) {
        notifications.push({
          type: "warning",
          title: "High Energy Usage Detected",
          message: `Current consumption: ${this.currentData.total_consumption}kWh. Consider reducing usage.`,
          priority: "high",
        });
      }

      // Device specific alerts
      if (this.currentData.current_consumption?.ac > 15) {
        notifications.push({
          type: "info",
          title: "AC Running High",
          message: `AC consuming ${Math.round(
            this.currentData.current_consumption.ac
          )}kWh. Check temperature settings.`,
          priority: "medium",
        });
      }

      // Prediction alerts
      if (
        this.currentData.prediction &&
        this.currentData.prediction > this.currentData.total_consumption * 1.2
      ) {
        notifications.push({
          type: "warning",
          title: "Usage Spike Predicted",
          message: `Predicted consumption: ${this.currentData.prediction}kWh in next hour.`,
          priority: "medium",
        });
      }

      // Add random notification (max 1 per 5 minutes)
      if (
        notifications.length > 0 &&
        Date.now() - this.lastNotificationTime > 300000
      ) {
        const notification =
          notifications[Math.floor(Math.random() * notifications.length)];
        this.addNotification(notification);
      }
    }

    generateTimeBasedNotification() {
      const now = new Date();
      const hour = now.getHours();

      // Peak hour notifications
      if ((hour === 18 || hour === 19) && Math.random() < 0.1) {
        this.addNotification({
          type: "info",
          title: "Peak Hour Alert",
          message:
            "You're entering peak energy consumption hours. Consider delaying non-essential appliances.",
          priority: "low",
        });
      }

      // Energy saving tips
      if (hour === 22 && Math.random() < 0.2) {
        const tips = [
          "Consider switching to energy-saving mode on your AC tonight",
          "Unplug electronics not in use to save standby power",
          "Set your water heater to a lower temperature before bed",
          "Remember to turn off unnecessary lights",
        ];

        this.addNotification({
          type: "success",
          title: "Energy Saving Tip",
          message: tips[Math.floor(Math.random() * tips.length)],
          priority: "low",
        });
      }
    }

    addNotification(notificationData) {
      const notification = {
        id: Date.now() + Math.random(),
        type: notificationData.type || "info",
        title: notificationData.title,
        message: notificationData.message,
        timestamp: new Date(),
        read: false,
        persistent: notificationData.persistent || false,
        priority: notificationData.priority || "medium",
      };

      // Add to notifications array
      this.notifications.unshift(notification);

      // Keep only last 20 notifications
      if (this.notifications.length > 20) {
        this.notifications = this.notifications.slice(0, 20);
      }

      // Update UI
      this.updateNotificationBadge();
      this.updateNotificationPanel();
      this.animateNotificationIcon();
      this.playNotificationSound();

      this.lastNotificationTime = Date.now();

      console.log("🔔 New notification added:", notification.title);
    }

    updateNotificationBadge() {
      const badge = document.querySelector(".notification-badge");
      const unreadCount = this.notifications.filter((n) => !n.read).length;

      if (badge) {
        badge.textContent = unreadCount;
        badge.style.display = unreadCount > 0 ? "flex" : "none";

        // Add pulsing animation for new notifications
        if (unreadCount > this.notificationCount) {
          badge.classList.add("notification-pulse");
          setTimeout(() => badge.classList.remove("notification-pulse"), 2000);
        }
      }

      this.notificationCount = unreadCount;
    }

    updateNotificationPanel() {
      const notificationsList = document.querySelector(".notifications-list");
      if (!notificationsList) return;

      notificationsList.innerHTML = "";

      this.notifications.forEach((notification) => {
        const notificationElement =
          this.createNotificationElement(notification);
        notificationsList.appendChild(notificationElement);
      });

      // Add empty state if no notifications
      if (this.notifications.length === 0) {
        notificationsList.innerHTML = `
                <div class="empty-notifications">
                    <i class="fas fa-bell-slash" style="font-size: 2rem; color: var(--text-muted); margin-bottom: 1rem;"></i>
                    <p style="color: var(--text-muted); text-align: center;">No notifications yet</p>
                </div>
            `;
      }
    }

    createNotificationElement(notification) {
      const div = document.createElement("div");
      div.className = `notification-item ${
        notification.read ? "read" : "unread"
      }`;
      div.setAttribute("data-id", notification.id);

      const iconClass = this.getNotificationIcon(notification.type);
      const timeAgo = this.formatTimeAgo(notification.timestamp);

      div.innerHTML = `
            <div class="notification-icon ${notification.type}">
                <i class="${iconClass}"></i>
            </div>
            <div class="notification-content">
                <h4>${notification.title}</h4>
                <p>${notification.message}</p>
                <span class="notification-time">${timeAgo}</span>
            </div>
            <div class="notification-actions">
                <button class="notification-dismiss" title="Dismiss">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;

      // Add click handler for dismiss button
      const dismissBtn = div.querySelector(".notification-dismiss");
      dismissBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.dismissNotification(notification.id);
      });

      // Mark as read on click
      div.addEventListener("click", () => {
        this.markNotificationAsRead(notification.id);
      });

      return div;
    }

    getNotificationIcon(type) {
      const icons = {
        warning: "fas fa-exclamation-triangle",
        error: "fas fa-exclamation-circle",
        success: "fas fa-check-circle",
        info: "fas fa-info-circle",
        energy: "fas fa-bolt",
        device: "fas fa-microchip",
      };
      return icons[type] || icons.info;
    }

    formatTimeAgo(timestamp) {
      const now = new Date();
      const diff = now - timestamp;
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(diff / 3600000);
      const days = Math.floor(diff / 86400000);

      if (minutes < 1) return "Just now";
      if (minutes < 60)
        return `${minutes} minute${minutes !== 1 ? "s" : ""} ago`;
      if (hours < 24) return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
      return `${days} day${days !== 1 ? "s" : ""} ago`;
    }

    markNotificationsAsRead() {
      this.notifications.forEach((notification) => {
        if (!notification.read) {
          notification.read = true;
        }
      });
      this.updateNotificationBadge();
      this.updateNotificationPanel();
    }

    markNotificationAsRead(id) {
      const notification = this.notifications.find((n) => n.id === id);
      if (notification && !notification.read) {
        notification.read = true;
        this.updateNotificationBadge();
        this.updateNotificationPanel();
      }
    }

    dismissNotification(id) {
      const index = this.notifications.findIndex((n) => n.id === id);
      if (index !== -1 && !this.notifications[index].persistent) {
        this.notifications.splice(index, 1);
        this.updateNotificationBadge();
        this.updateNotificationPanel();
      }
    }

    animateNotificationIcon() {
      const notificationBtn = document.getElementById("notifications-btn");
      if (notificationBtn) {
        notificationBtn.classList.add("notification-shake");
        setTimeout(
          () => notificationBtn.classList.remove("notification-shake"),
          1000
        );
      }
    }

    playNotificationSound() {
      // Create a subtle notification sound using Web Audio API
      try {
        const audioContext = new (window.AudioContext ||
          window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        oscillator.frequency.setValueAtTime(
          600,
          audioContext.currentTime + 0.1
        );

        gainNode.gain.setValueAtTime(0, audioContext.currentTime);
        gainNode.gain.linearRampToValueAtTime(
          0.1,
          audioContext.currentTime + 0.01
        );
        gainNode.gain.linearRampToValueAtTime(
          0,
          audioContext.currentTime + 0.2
        );

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.2);
      } catch (error) {
        // Fallback: no sound if Web Audio API is not supported
        console.log("🔇 Audio notification not supported");
      }
    }

    checkDataBasedNotifications(data) {
      // Immediate high consumption alert
      if (data.total_consumption > 30) {
        const recentHighUsage = this.notifications.find(
          (n) =>
            n.title.includes("Critical Energy Usage") &&
            Date.now() - n.timestamp < 300000 // Within 5 minutes
        );

        if (!recentHighUsage) {
          this.addNotification({
            type: "error",
            title: "Critical Energy Usage Alert",
            message: `Extremely high consumption: ${data.total_consumption}kWh! Immediate action recommended.`,
            priority: "critical",
          });
        }
      }

      // Device malfunction detection
      if (data.current_consumption?.ac > 20) {
        this.addNotification({
          type: "warning",
          title: "AC Efficiency Alert",
          message: `AC consuming ${Math.round(
            data.current_consumption.ac
          )}kWh. Check for maintenance needs.`,
          priority: "high",
        });
      }

      // Positive reinforcement
      if (data.total_consumption < 15 && Math.random() < 0.05) {
        this.addNotification({
          type: "success",
          title: "Great Energy Management!",
          message: `Excellent job! Your consumption is at ${data.total_consumption}kWh - well within efficient range.`,
          priority: "low",
        });
      }

      // Update notification timestamps periodically
      this.updateNotificationTimestamps();
    }

    updateNotificationTimestamps() {
      // Update the displayed timestamps every minute
      const notificationElements =
        document.querySelectorAll(".notification-time");
      notificationElements.forEach((element, index) => {
        if (this.notifications[index]) {
          element.textContent = this.formatTimeAgo(
            this.notifications[index].timestamp
          );
        }
      });
    }

    initializeFormHandling() {
      const limitForm = document.getElementById("limit-form");
      if (limitForm) {
        limitForm.addEventListener("submit", (e) => {
          e.preventDefault();
          this.handleSetLimit();
        });
      }

      const downloadBtn = document.getElementById("download-data-btn");
      if (downloadBtn) {
        // Remove any existing event listeners to prevent duplicates
        const newDownloadBtn = downloadBtn.cloneNode(true);
        downloadBtn.parentNode.replaceChild(newDownloadBtn, downloadBtn);

        // Add single event listener
        newDownloadBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.downloadData();
        });
      }

      const timeRangeSelect = document.getElementById("time-range");
      if (timeRangeSelect) {
        timeRangeSelect.addEventListener("change", () => {
          this.updateChartsTimeRange();
        });
      }
    }

    initializeDeviceInteractions() {
      // Device limit buttons
      const limitButtons = document.querySelectorAll(".btn-limit");
      limitButtons.forEach((button) => {
        button.addEventListener("click", (e) => {
          const device = e.target.getAttribute("data-device");
          this.showLimitModal(device);
        });
      });

      // Device hover effects
      const deviceItems = document.querySelectorAll(".device-item");
      deviceItems.forEach((item) => {
        item.addEventListener("mouseenter", () => {
          this.highlightDeviceInChart(item.getAttribute("data-device"));
        });

        item.addEventListener("mouseleave", () => {
          this.resetChartHighlight();
        });
      });

      // Usage bar segment interactions
      const usageSegments = document.querySelectorAll(".usage-segment");
      usageSegments.forEach((segment) => {
        segment.addEventListener("click", () => {
          const device = segment.getAttribute("data-device");
          this.showDeviceDetails(device);
        });
      });
    }

    initializeCharts() {
      try {
        console.log("📊 Starting charts initialization...");
        console.log("📊 Charts object before init:", this.charts);

        console.log("📊 Initializing consumption chart...");
        const consumptionResult = this.initializeConsumptionChart();
        console.log("📊 Consumption chart init result:", consumptionResult);

        console.log("📊 Initializing cost breakdown chart...");
        // Cost Breakdown Chart
        this.initializeCostBreakdownChart();

        console.log("📊 Initializing prediction chart...");
        // Prediction Chart
        this.initializePredictionChart();

        console.log("📊 Initializing yearly chart...");
        // Yearly Comparison Chart
        this.initializeYearlyChart();

        // Small delay to ensure DOM is ready
        console.log("⏳ Waiting for DOM to be ready...");
        setTimeout(() => {
          console.log("✅ Charts should be ready");
        }, 200);

        // Verify charts are actually created
        console.log("🔍 Final charts object:", this.charts);
        console.log("🔍 Consumption chart exists:", !!this.charts.consumption);
        console.log(
          "🔍 Consumption chart type:",
          typeof this.charts.consumption
        );

        if (this.charts.consumption) {
          console.log("✅ Consumption chart verified successfully");
          console.log("📊 Chart data:", this.charts.consumption.data);
        } else {
          console.error("❌ CRITICAL: Consumption chart failed to initialize!");
          console.error("Charts object:", this.charts);
        }

        console.log("✅ All charts initialization completed");
      } catch (error) {
        console.error("❌ Chart initialization failed:", error);
        console.error("Error stack:", error.stack);
      }
    }

    initializeConsumptionChart() {
      console.log("🎯 Canvas-based chart initialization started");

      // Get canvas element
      const canvas = document.getElementById("consumption-chart");
      if (!canvas) {
        console.error("❌ Canvas element not found!");
        return false;
      }

      console.log("✅ Canvas element found");

      // Store chart data and context
      this.charts.consumption = {
        canvas: canvas,
        ctx: canvas.getContext("2d"),
        currentData: [],
        currentPeriod: "Last 24 Hours",
      };

      // Draw initial chart with real-time data (24 hours)
      this.loadRealTimeChartData("24");

      console.log("✅ Canvas chart created successfully!");
      return true;
    }

    drawCanvasChart(period) {
      const chart = this.charts.consumption;
      if (!chart || !chart.canvas || !chart.ctx) {
        console.error("❌ Chart not initialized");
        return;
      }

      const canvas = chart.canvas;
      const ctx = chart.ctx;

      // Get DPI scaling factor for crisp rendering
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();

      // Set actual size in memory (scaled to account for extra pixel density)
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;

      // Scale the canvas back down using CSS
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";

      // Scale the drawing context so everything draws at the higher resolution
      ctx.scale(dpr, dpr);

      // Generate data based on period
      let data = [];
      let labels = [];
      let title = "";

      if (period === "24") {
        title = "Last 24 Hours - Power Consumption";
        for (let i = 0; i < 24; i++) {
          data.push(Math.random() * 2 + 1);
          labels.push(i.toString().padStart(2, "0") + ":00");
        }
      } else if (period === "168") {
        title = "Last 7 Days - Power Consumption";
        const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
        for (let i = 0; i < 7; i++) {
          data.push(Math.random() * 3 + 2);
          labels.push(days[i]);
        }
      } else if (period === "720") {
        title = "Last 30 Days - Power Consumption";
        for (let i = 1; i <= 30; i++) {
          data.push(Math.random() * 2.5 + 1.5);
          labels.push("D" + i);
        }
      }

      // Store current data
      chart.currentData = data;
      chart.currentPeriod = title;

      // Use CSS dimensions for calculations (not canvas.width/height which is scaled)
      const canvasWidth = rect.width;
      const canvasHeight = rect.height;

      // Chart dimensions with better space utilization
      const paddingLeft = 70; // More space for Y-axis labels
      const paddingRight = 40;
      const paddingTop = 50; // Space for title
      const paddingBottom = 60; // Space for X-axis labels

      const width = canvasWidth - paddingLeft - paddingRight;
      const height = canvasHeight - paddingTop - paddingBottom;

      const maxValue = Math.max(...data);
      const minValue = Math.min(...data);
      const range = maxValue - minValue || 1;

      // Clear canvas with dark background
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Draw title with better font
      ctx.fillStyle = "#f8fafc";
      ctx.font =
        'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(title, canvasWidth / 2, 30);

      // Draw axes
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(paddingLeft, paddingTop);
      ctx.lineTo(paddingLeft, canvasHeight - paddingBottom);
      ctx.lineTo(canvasWidth - paddingRight, canvasHeight - paddingBottom);
      ctx.stroke();

      // Draw grid lines
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const y = paddingTop + (height / 4) * i;
        ctx.beginPath();
        ctx.moveTo(paddingLeft, y);
        ctx.lineTo(canvasWidth - paddingRight, y);
        ctx.stroke();
      }

      // Draw data line
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 3;
      ctx.beginPath();

      for (let i = 0; i < data.length; i++) {
        const x = paddingLeft + (i / Math.max(data.length - 1, 1)) * width;
        const y =
          canvasHeight -
          paddingBottom -
          ((data[i] - minValue) / range) * height;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      // Draw data points
      ctx.fillStyle = "#3b82f6";
      for (let i = 0; i < data.length; i++) {
        const x = paddingLeft + (i / Math.max(data.length - 1, 1)) * width;
        const y =
          canvasHeight -
          paddingBottom -
          ((data[i] - minValue) / range) * height;

        ctx.beginPath();
        ctx.arc(x, y, 4, 0, 2 * Math.PI);
        ctx.fill();
      }

      // Draw Y-axis labels with better font
      ctx.fillStyle = "#cbd5e1";
      ctx.font =
        '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "right";
      for (let i = 0; i <= 4; i++) {
        const value = minValue + (range / 4) * (4 - i);
        const y = paddingTop + (height / 4) * i;
        ctx.fillText(value.toFixed(1) + " kW", paddingLeft - 15, y + 5);
      }

      // Draw X-axis labels with better spacing
      ctx.textAlign = "center";
      ctx.font =
        '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      const labelStep = Math.max(1, Math.floor(data.length / 6)); // Show fewer labels for clarity
      for (let i = 0; i < data.length; i += labelStep) {
        const x = paddingLeft + (i / Math.max(data.length - 1, 1)) * width;
        ctx.fillText(labels[i], x, canvasHeight - 25);
      }

      // Add first and last labels if not already shown
      if (data.length > labelStep) {
        const firstX = paddingLeft;
        const lastX = paddingLeft + width;
        ctx.fillText(labels[0], firstX, canvasHeight - 25);
        ctx.fillText(labels[labels.length - 1], lastX, canvasHeight - 25);
      }

      console.log(
        `✅ Canvas chart drawn: ${data.length} points, period: ${period}`
      );
    }

    drawRealTimeChart(period, data, labels, title) {
      const chart = this.charts.consumption;
      if (!chart || !chart.canvas || !chart.ctx) {
        console.error("❌ Chart not initialized");
        return;
      }

      const canvas = chart.canvas;
      const ctx = chart.ctx;

      // Get DPI scaling factor for crisp rendering
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();

      // Set actual size in memory (scaled to account for extra pixel density)
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;

      // Scale the canvas back down using CSS
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";

      // Scale the drawing context so everything draws at the higher resolution
      ctx.scale(dpr, dpr);

      // Use CSS dimensions for calculations (not canvas.width/height which is scaled)
      const canvasWidth = rect.width;
      const canvasHeight = rect.height;

      // Chart dimensions with better space utilization
      const paddingLeft = 70; // More space for Y-axis labels
      const paddingRight = 40;
      const paddingTop = 50; // Space for title
      const paddingBottom = 60; // Space for X-axis labels

      const width = canvasWidth - paddingLeft - paddingRight;
      const height = canvasHeight - paddingTop - paddingBottom;

      // Store current data
      chart.currentData = data;
      chart.currentPeriod = title;

      // Clear canvas with dark background
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      // Draw title with better font
      ctx.fillStyle = "#f8fafc";
      ctx.font =
        'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(title, canvasWidth / 2, 30);

      // Handle empty data case
      if (!data || data.length === 0) {
        ctx.fillStyle = "#94a3b8";
        ctx.font =
          '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.fillText(
          "No data available for this time period",
          canvasWidth / 2,
          canvasHeight / 2
        );
        console.log(`⚠️ No data to display for period: ${period}`);
        return;
      }

      const maxValue = Math.max(...data);
      const minValue = Math.min(...data);
      const range = maxValue - minValue || 1;

      // Draw axes
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(paddingLeft, paddingTop);
      ctx.lineTo(paddingLeft, canvasHeight - paddingBottom);
      ctx.lineTo(canvasWidth - paddingRight, canvasHeight - paddingBottom);
      ctx.stroke();

      // Draw grid lines
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        const y = paddingTop + (height / 4) * i;
        ctx.beginPath();
        ctx.moveTo(paddingLeft, y);
        ctx.lineTo(canvasWidth - paddingRight, y);
        ctx.stroke();
      }

      // Draw data line
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 3;
      ctx.beginPath();

      for (let i = 0; i < data.length; i++) {
        const x = paddingLeft + (i / Math.max(data.length - 1, 1)) * width;
        const y =
          canvasHeight -
          paddingBottom -
          ((data[i] - minValue) / range) * height;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      // Draw data points
      ctx.fillStyle = "#3b82f6";
      for (let i = 0; i < data.length; i++) {
        const x = paddingLeft + (i / Math.max(data.length - 1, 1)) * width;
        const y =
          canvasHeight -
          paddingBottom -
          ((data[i] - minValue) / range) * height;

        ctx.beginPath();
        ctx.arc(x, y, 4, 0, 2 * Math.PI);
        ctx.fill();
      }

      // Draw Y-axis labels with better font
      ctx.fillStyle = "#cbd5e1";
      ctx.font =
        '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "right";
      for (let i = 0; i <= 4; i++) {
        const value = minValue + (range / 4) * (4 - i);
        const y = paddingTop + (height / 4) * i;
        ctx.fillText(value.toFixed(1) + " kW", paddingLeft - 15, y + 5);
      }

      // Draw X-axis labels with better spacing
      ctx.textAlign = "center";
      ctx.font =
        '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      const labelStep = Math.max(1, Math.floor(data.length / 6)); // Show fewer labels for clarity
      for (let i = 0; i < data.length; i += labelStep) {
        const x = paddingLeft + (i / Math.max(data.length - 1, 1)) * width;
        if (labels && labels[i]) {
          ctx.fillText(labels[i], x, canvasHeight - 25);
        }
      }

      // Add first and last labels if not already shown
      if (data.length > labelStep && labels && labels.length > 0) {
        const firstX = paddingLeft;
        const lastX = paddingLeft + width;
        ctx.fillText(labels[0], firstX, canvasHeight - 25);
        ctx.fillText(labels[labels.length - 1], lastX, canvasHeight - 25);
      }

      console.log(
        `✅ Real-time chart drawn: ${data.length} points, period: ${period}`
      );
    }

    async loadRealTimeChartData(period) {
      console.log(`📡 Loading real-time data for period: ${period}`);

      try {
        // Map period values to API format
        const periodMapping = {
          24: "24",
          168: "168",
          720: "720",
        };

        const apiPeriod = periodMapping[period] || "24";
        const response = await fetch(
          `/api/power-consumption-trends?period=${apiPeriod}`
        );

        if (!response.ok) {
          throw new Error(`API call failed: ${response.status}`);
        }

        const realData = await response.json();
        console.log("📈 Real-time data received:", realData);

        if (realData.error) {
          console.error("❌ API returned error:", realData.error);
          // Fallback to drawing empty chart with message
          this.drawRealTimeChart(period, [], [], "Data not available");
          return;
        }

        if (
          !realData.labels ||
          !realData.data ||
          realData.labels.length === 0
        ) {
          console.warn("⚠️ No data received from API");
          this.drawRealTimeChart(period, [], [], "No data available");
          return;
        }

        // Draw chart with real data
        this.drawRealTimeChart(
          period,
          realData.data,
          realData.labels,
          realData.period || `Period: ${period}`
        );
      } catch (error) {
        console.error("❌ Failed to load real-time data:", error);
        // Fallback to empty chart
        this.drawRealTimeChart(period, [], [], "Failed to load data");
      }
    }

    initializeCostBreakdownChart() {
        const canvas = document.getElementById("cost-breakdown-chart");
        if (!canvas) {
            console.error("❌ Cost breakdown chart canvas element not found!");
            return false;
        }

        console.log("✅ Cost breakdown chart canvas element found");

        this.charts.costBreakdown = {
            canvas: canvas,
            ctx: canvas.getContext("2d"),
            data: this.generateCostBreakdownData(),
        };

        this.drawCostBreakdownChart();
        return true;
    }

    initializePredictionChart() {
      const canvas = document.getElementById("prediction-chart");
      if (!canvas) {
        console.error("❌ Prediction chart canvas element not found!");
        return false;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        console.error("❌ Cannot get 2D context for prediction chart");
        return false;
      }

      this.charts.prediction = {
        canvas: canvas,
        ctx: ctx,
        data: this.generatePredictionData()
      };

      this.drawPredictionChart();
      console.log("✅ Prediction chart initialized successfully");
      return true;
    }

    initializeYearlyChart() {
      const canvas = document.getElementById("yearly-chart");
      if (!canvas) {
        console.error("❌ Yearly chart canvas element not found!");
        return false;
      }

      this.charts.yearly = {
        canvas: canvas,
        ctx: canvas.getContext("2d"),
        data: this.generateYearlyData(),
      };

      this.drawYearlyChart();
      return true;
    }

    generateWeeklyData() {
      const labels = [];
      const data = [];
      const now = new Date();

      for (let i = 6; i >= 0; i--) {
        const date = new Date(now);
        date.setDate(date.getDate() - i);
        labels.push(
          date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
        );
        data.push(Math.random() * 50 + 200);
      }

      return { labels, data };
    }



    generatePredictionData() {
      const labels = [];
      const data = [];
      const now = new Date();

      for (let i = 1; i <= 7; i++) {
        const date = new Date(now);
        date.setDate(date.getDate() + i);
        labels.push(
          date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
        );
        data.push(Math.random() * 40 + 220); // Random prediction data
      }

      return { labels, data };
    }

    generateYearlyData() {
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      const estimated = [];
      const actual = [];

      months.forEach((_, index) => {
        const baseValue =
          1000 + Math.sin((index * Math.PI) / 6) * 100 + Math.random() * 50;
        estimated.push(Math.round(baseValue));

        const variance = (Math.random() - 0.5) * 100;
        actual.push(Math.round(baseValue + variance));
      });

      return { labels: months, estimated, actual };
    }

    drawYearlyChart() {
      const chart = this.charts.yearly;
      if (!chart || !chart.canvas || !chart.ctx) {
        console.error("❌ Yearly chart not initialized");
        return;
      }

      const canvas = chart.canvas;
      const ctx = chart.ctx;
      const data = chart.data;

      setTimeout(() => {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();

        if (rect.width === 0 || rect.height === 0) {
          setTimeout(() => this.drawYearlyChart(), 100);
          return;
        }

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        canvas.style.width = rect.width + "px";
        canvas.style.height = rect.height + "px";

        ctx.scale(dpr, dpr);

        const canvasWidth = rect.width;
        const canvasHeight = rect.height;
        const paddingLeft = 80;
        const paddingRight = 50;
        const paddingTop = 60;
        const paddingBottom = 70;

        const width = canvasWidth - paddingLeft - paddingRight;
        const height = canvasHeight - paddingTop - paddingBottom;

        const allValues = [...data.estimated, ...data.actual];
        const maxValue = Math.max(...allValues);
        const minValue = Math.min(...allValues);
        const range = maxValue - minValue || 1;

        ctx.fillStyle = "#334155";
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        ctx.textBaseline = "middle";
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";

        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(paddingLeft, paddingTop);
        ctx.lineTo(paddingLeft, canvasHeight - paddingBottom);
        ctx.lineTo(canvasWidth - paddingRight, canvasHeight - paddingBottom);
        ctx.stroke();

        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1;
        for (let i = 1; i < 5; i++) {
          const y = paddingTop + (height / 4) * i;
          ctx.beginPath();
          ctx.moveTo(paddingLeft, y);
          ctx.lineTo(canvasWidth - paddingRight, y);
          ctx.stroke();
        }

        ctx.strokeStyle = "#3b82f6";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();

        for (let i = 0; i < data.estimated.length; i++) {
          const x =
            paddingLeft + (i / Math.max(data.labels.length - 1, 1)) * width;
          const y =
            canvasHeight -
            paddingBottom -
            ((data.estimated[i] - minValue) / range) * height;

          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();

        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();

        for (let i = 0; i < data.actual.length; i++) {
          const x =
            paddingLeft + (i / Math.max(data.labels.length - 1, 1)) * width;
          const y =
            canvasHeight -
            paddingBottom -
            ((data.actual[i] - minValue) / range) * height;

          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();

        ctx.fillStyle = "#3b82f6";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        for (let i = 0; i < data.estimated.length; i++) {
          const x =
            paddingLeft + (i / Math.max(data.labels.length - 1, 1)) * width;
          const y =
            canvasHeight -
            paddingBottom -
            ((data.estimated[i] - minValue) / range) * height;

          ctx.beginPath();
          ctx.arc(x, y, 5, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = "#ef4444";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        for (let i = 0; i < data.actual.length; i++) {
          const x =
            paddingLeft + (i / Math.max(data.labels.length - 1, 1)) * width;
          const y =
            canvasHeight -
            paddingBottom -
            ((data.actual[i] - minValue) / range) * height;

          ctx.beginPath();
          ctx.arc(x, y, 5, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }

        ctx.fillStyle = "#cbd5e1";
        ctx.font =
          '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        for (let i = 0; i <= 4; i++) {
          const value = minValue + (range / 4) * (4 - i);
          const y = paddingTop + (height / 4) * i;
          ctx.fillText(Math.round(value), paddingLeft - 15, y);
        }

        ctx.textAlign = "center";
        ctx.font =
          '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textBaseline = "top";
        for (let i = 0; i < data.labels.length; i++) {
          const x =
            paddingLeft + (i / Math.max(data.labels.length - 1, 1)) * width;
          ctx.fillText(data.labels[i], x, canvasHeight - paddingBottom + 15);
        }

        const legendY = paddingTop + 15;
        const legendSpacing = 120;

        ctx.fillStyle = "#3b82f6";
        ctx.fillRect(paddingLeft, legendY, 20, 4);
        ctx.fillStyle = "#f8fafc";
        ctx.font =
          'bold 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("Estimated", paddingLeft + 30, legendY + 2);

        ctx.fillStyle = "#ef4444";
        ctx.fillRect(paddingLeft + legendSpacing, legendY, 20, 4);
        ctx.fillStyle = "#f8fafc";
        ctx.fillText("Actual", paddingLeft + legendSpacing + 30, legendY + 2);
      }, 100);
    }

    generatePredictionData() {
      const days = ['Today', 'Tomorrow'];
      const nextFiveDays = [];
      const today = new Date();
      
      // Add next 5 days
      for (let i = 2; i < 7; i++) {
        const nextDay = new Date(today);
        nextDay.setDate(today.getDate() + i);
        const dayName = nextDay.toLocaleDateString('en-US', { weekday: 'short' });
        nextFiveDays.push(dayName);
      }
      
      const labels = [...days, ...nextFiveDays];
      
      // Generate random prediction data (5-15 kWh range)
      const baseUsage = 8; // Base daily usage
      const variationRange = 6; // ±3 kWh variation
      
      const data = labels.map(() => {
        const randomVariation = (Math.random() - 0.5) * variationRange;
        return Math.max(2, baseUsage + randomVariation); // Minimum 2 kWh
      });
      
      return {
        labels: labels,
        data: data,
        totalPredicted: data.reduce((sum, value) => sum + value, 0).toFixed(1)
      };
    }

    drawPredictionChart() {
      const chart = this.charts.prediction;
      if (!chart || !chart.canvas || !chart.ctx) {
        console.error("❌ Prediction chart not initialized");
        return;
      }

      const canvas = chart.canvas;
      const ctx = chart.ctx;
      const data = chart.data;

      // Get DPI scaling factor for crisp rendering (same as drawRealTimeChart)
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      
      // Set actual size in memory (scaled to account for extra pixel density)
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      
      // Scale the canvas back down using CSS
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";

      // Scale the drawing context so everything drawn will be scaled automatically
      ctx.scale(dpr, dpr);

      const canvasWidth = rect.width;
      const canvasHeight = rect.height;
      const paddingLeft = 80;  // More space for day labels
      const paddingRight = 60; // Space for value labels
      const paddingTop = 60;   // Space for total section
      const paddingBottom = 45; // Reduced space for X-axis label

      const width = canvasWidth - paddingLeft - paddingRight;
      const height = canvasHeight - paddingTop - paddingBottom;

      const maxValue = Math.max(...data.data);
      const minValue = 0; // Start from 0 for better bar chart visualization
      const range = maxValue || 1;

      // Clear canvas with dark background
      ctx.fillStyle = "#334155";
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      // Calculate bar dimensions with proper spacing
      const totalBars = data.labels.length;
      const barSpacing = height / totalBars;
      const barMargin = barSpacing * 0.7; // 40% margin between bars for much better spacing
      const barHeight = barSpacing - barMargin; // Bar height minus margin

      // Draw vertical grid lines for kWh values
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 5; i++) {
        const x = paddingLeft + (i / 5) * width;
        ctx.beginPath();
        ctx.moveTo(x, paddingTop);
        ctx.lineTo(x, canvasHeight - paddingBottom);
        ctx.stroke();
      }

      // Draw axes
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(paddingLeft, paddingTop);
      ctx.lineTo(paddingLeft, canvasHeight - paddingBottom);
      ctx.lineTo(canvasWidth - paddingRight, canvasHeight - paddingBottom);
      ctx.stroke();

      // Create gradient for bars
      const gradient = ctx.createLinearGradient(paddingLeft, 0, canvasWidth - paddingRight, 0);
      gradient.addColorStop(0, "#10b981");
      gradient.addColorStop(1, "#059669");

      // Draw horizontal bars with proper spacing
      for (let i = 0; i < data.data.length; i++) {
        const barWidth = (data.data[i] / maxValue) * width;
        const y = paddingTop + i * barSpacing + barMargin / 2; // Add margin offset
        
        // Draw bar with gradient
        ctx.fillStyle = gradient;
        ctx.fillRect(paddingLeft + 2, y, barWidth - 2, barHeight);

        // Add subtle border
        ctx.strokeStyle = "#059669";
        ctx.lineWidth = 1;
        ctx.strokeRect(paddingLeft + 2, y, barWidth - 2, barHeight);

        // Draw value labels at the end of bars
        ctx.fillStyle = "#f8fafc";
        ctx.font = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(`${data.data[i].toFixed(1)} kWh`, paddingLeft + barWidth + 8, y + barHeight / 2);
      }

      // Draw day labels on Y-axis with proper alignment
      ctx.fillStyle = "#cbd5e1";
      ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      for (let i = 0; i < data.labels.length; i++) {
        const y = paddingTop + i * barSpacing + barMargin / 2 + barHeight / 2;
        ctx.fillText(data.labels[i], paddingLeft - 10, y);
      }

      // Draw X-axis labels (kWh values)
      ctx.textAlign = "center";
      ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textBaseline = "top";
      
      for (let i = 0; i <= 5; i++) {
        const value = (maxValue / 5) * i;
        const x = paddingLeft + (i / 5) * width;
        ctx.fillText(value.toFixed(1), x, canvasHeight - paddingBottom + 10);
      }

      // Draw X-axis label with proper spacing
      ctx.fillStyle = "#cbd5e1";
      ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText("Energy Consumption (kWh)", canvasWidth / 2, canvasHeight - paddingBottom + 25);

      // Draw total prediction summary in dedicated section
      const totalSectionHeight = 40;
      const totalY = 20;
      
      // Draw total section background
      ctx.fillStyle = "rgba(16, 185, 129, 0.1)";
      ctx.fillRect(paddingLeft, totalY - 5, width, totalSectionHeight);
      
      // Draw total text
      ctx.fillStyle = "#10b981";
      ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`Total: ${data.totalPredicted} kWh`, paddingLeft + width / 2, totalY + totalSectionHeight / 2);
      
      // Add subtitle
      ctx.fillStyle = "#cbd5e1";
      ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.fillText("", paddingLeft + width / 2, totalY + totalSectionHeight / 2 + 15);
    }

    generateCostBreakdownData() {
        const totalBill = 1000; // Total bill in Taka
        const ratePerKwh = 4.63; // Rate per kWh in Taka
        const totalKwh = totalBill / ratePerKwh; // 216.0 kWh total
        
        const devices = [
            { name: "AC", percentage: 35.2, color: "#3b82f6" },
            { name: "Lights", percentage: 18.5, color: "#10b981" },
            { name: "Fans", percentage: 15.8, color: "#f59e0b" },
            { name: "Cooker", percentage: 12.4, color: "#ef4444" },
            { name: "Refrigerator", percentage: 9.3, color: "#8b5cf6" },
            { name: "Washing Machine", percentage: 4.2, color: "#06b6d4" },
            { name: "TV", percentage: 2.8, color: "#84cc16" },
            { name: "Others", percentage: 1.8, color: "#64748b" }
        ];

        devices.forEach(device => {
            // Calculate kWh first, then cost from kWh
            device.kwh = Math.round((device.percentage / 100) * totalKwh * 10) / 10; // Round to 1 decimal
            device.cost = Math.round(device.kwh * ratePerKwh); // Calculate cost from kWh
        });

        return { devices, totalBill, ratePerKwh, totalKwh };
    }

    drawCostBreakdownChart() {
        const chart = this.charts.costBreakdown;
        if (!chart || !chart.canvas || !chart.ctx) {
            console.error("❌ Cost breakdown chart not initialized");
            return;
        }

        const canvas = chart.canvas;
        const ctx = chart.ctx;
        const data = chart.data;

        setTimeout(() => {
            const dpr = window.devicePixelRatio || 1;
            const rect = canvas.getBoundingClientRect();

            if (rect.width === 0 || rect.height === 0) {
                setTimeout(() => this.drawCostBreakdownChart(), 100);
                return;
            }

            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            canvas.style.width = rect.width + "px";
            canvas.style.height = rect.height + "px";

            ctx.scale(dpr, dpr);

            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const outerRadius = Math.min(centerX, centerY) - 20;
            const innerRadius = outerRadius * 0.5; // Donut hole size

            // Clear canvas with dark background
            ctx.fillStyle = "#334155";
            ctx.fillRect(0, 0, rect.width, rect.height);

            // Draw donut chart
            let currentAngle = -Math.PI / 2; // Start from top

            data.devices.forEach(device => {
                const sliceAngle = (device.percentage / 100) * 2 * Math.PI;
                
                // Draw slice
                ctx.beginPath();
                ctx.arc(centerX, centerY, outerRadius, currentAngle, currentAngle + sliceAngle);
                ctx.arc(centerX, centerY, innerRadius, currentAngle + sliceAngle, currentAngle, true);
                ctx.closePath();
                ctx.fillStyle = device.color;
                ctx.fill();
                
                // Add subtle stroke
                ctx.strokeStyle = "#475569";
                ctx.lineWidth = 2;
                ctx.stroke();

                currentAngle += sliceAngle;
            });

            // Draw center circle for inner donut
            ctx.beginPath();
            ctx.arc(centerX, centerY, innerRadius, 0, 2 * Math.PI);
            ctx.fillStyle = "#334155";
            ctx.fill();
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 2;
            ctx.stroke();

            // Add center text
            ctx.fillStyle = "#f8fafc";
            ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("216.0 kWh", centerX, centerY - 12);
            
            ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
            ctx.fillStyle = "#3b82f6";
            ctx.fillText("৳1,000", centerX, centerY + 6);
            
            ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
            ctx.fillStyle = "#cbd5e1";
            ctx.fillText("@4.63/kWh", centerX, centerY + 22);

        }, 100);
    }

    async loadInitialData() {
      console.log("📡 Loading initial data...");
      try {
        // Load system status first
        console.log("🔍 Checking system status...");
        const statusResponse = await fetch("/api/system-status");
        if (statusResponse.ok) {
          const status = await statusResponse.json();
          console.log("📋 System status:", status);
        }

        // Load current consumption
        console.log("⚡ Fetching current consumption...");
        const consumptionResponse = await fetch("/api/current-consumption");
        if (consumptionResponse.ok) {
          const data = await consumptionResponse.json();
          console.log("📊 Current consumption data:", data);
          this.updateRealTimeData(data);
        } else {
          console.warn("⚠️ Failed to load current consumption");
        }

        // Load insights
        console.log("💡 Fetching insights...");
        try {
          const insightsResponse = await fetch("/api/insights");
          if (insightsResponse.ok) {
            const insights = await insightsResponse.json();
            console.log("💡 Insights loaded:", insights);
            this.updateInsights(insights);
          } else {
            console.warn("⚠️ Failed to load insights");
          }
        } catch (insightsError) {
          console.warn("⚠️ Insights API error:", insightsError);
        }

        // Charts should be initialized and working with random data
        console.log("📊 Charts initialized with random data");

        if (this.charts.consumption) {
          console.log("✅ Power Consumption chart is ready with random data");
        } else {
          console.warn("⚠️ Power Consumption chart failed to initialize");
        }

        // Also load historical data for other charts (keeping existing functionality)
        console.log("📈 Fetching historical data...");
        try {
          const historicalResponse = await fetch(
            "/api/historical-data?hours=24"
          );
          if (historicalResponse.ok) {
            const historical = await historicalResponse.json();
            console.log("📈 Historical data loaded:", historical);
            // Only update other charts, not the main consumption chart
            // this.updateHistoricalCharts(historical);
          } else {
            console.warn("⚠️ Failed to load historical data");
          }
        } catch (historicalError) {
          console.warn("⚠️ Historical data API error:", historicalError);
        }

        console.log("✅ Initial data loading completed");
      } catch (error) {
        console.error("❌ Critical error loading initial data:", error);
        // Don't throw the error, just show a warning
        this.showError(
          "Some features may not be available. The system will continue to function."
        );
      }
    }

    startRealTimeUpdates() {
      // Update consumption data every 5 seconds
      setInterval(() => {
        this.fetchCurrentConsumption();
      }, 5000);
    }

    async fetchCurrentConsumption() {
      try {
        const response = await fetch("/api/current-consumption");
        if (response.ok) {
          const data = await response.json();
          this.updateRealTimeData(data);
        }
      } catch (error) {
        console.error("Failed to fetch current consumption:", error);
      }
    }

    updateRealTimeData(data) {
      this.currentData = data;

      // Update current usage display
      const currentUsageEl = document.getElementById("current-usage");
      if (currentUsageEl) {
        currentUsageEl.textContent = `${data.total_consumption} kWh`;
      }

      // Update device consumptions
      this.updateDeviceConsumptions(data.current_consumption);

      // Update usage bar
      this.updateUsageBar(data.current_consumption, data.total_consumption);

      // Update charts with new data point
      this.updateChartsWithNewData(data);

      // Update last update time
      this.updateLastUpdateTime();

      // Check for notification triggers based on new data
      this.checkDataBasedNotifications(data);
    }

    updateDeviceConsumptions(consumption) {
      const updates = [
        { id: "ac-consumption", value: consumption.ac },
        { id: "washing-consumption", value: consumption.washing_machine },
        { id: "cooking-consumption", value: consumption.rice_cooker },
        { id: "others-consumption", value: consumption.others },
      ];

      updates.forEach(({ id, value }) => {
        const element = document.getElementById(id);
        if (element) {
          element.textContent = `${Math.round(value)} kWh`;
        }
      });
    }

    updateUsageBar(consumption, total) {
      if (total === 0) return;

      const segments = [
        { class: "ac", value: consumption.ac },
        { class: "washing", value: consumption.washing_machine },
        { class: "cooking", value: consumption.rice_cooker },
        { class: "others", value: consumption.others },
      ];

      segments.forEach((segment) => {
        const element = document.querySelector(
          `.usage-segment.${segment.class}`
        );
        if (element) {
          const percentage = (segment.value / total) * 100;
          element.style.width = `${Math.max(percentage, 1)}%`;
          element.setAttribute(
            "title",
            `${segment.class}: ${Math.round(segment.value)} kWh (${Math.round(
              percentage
            )}%)`
          );
        }
      });
    }

    updateChartsWithNewData(data) {
      // Canvas-based charts are updated via real-time API calls
      console.log(
        "📊 Real-time data received, charts will be updated via loadRealTimeChartData"
      );
    }

    updateHistoricalCharts(historical) {
      // Canvas-based charts use real-time API for updates
      console.log(
        "📊 Historical data available, using real-time API for chart updates"
      );
    }

    updateInsights(insights) {
      // Update insight cards
      const insightUpdates = [
        {
          id: "usage-insight",
          text: insights.tips[0] || "No usage insight available",
        },
        {
          id: "savings-insight",
          text: insights.tips[1] || "No savings data available",
        },
        { id: "alert-insight", text: insights.tips[2] || "No alerts" },
        { id: "tip-insight", text: insights.tips[3] || "No tips available" },
      ];

      insightUpdates.forEach(({ id, text }) => {
        const element = document.getElementById(id);
        if (element) {
          element.textContent = text;
        }
      });
    }

    updateChartsTimeRange() {
      const timeRange = document.getElementById("time-range").value;
      console.log(`📊 Updating charts for time range: ${timeRange}`);

      if (!this.charts.consumption) {
        console.log("⚠️ Chart not initialized yet");
        return;
      }

      // Load real-time data for new period
      this.loadRealTimeChartData(timeRange);

      console.log(`✅ Chart updated for period: ${timeRange}`);
    }

    updatePowerConsumptionTrendsChart(trendsData) {
      // This method is legacy Chart.js code - now handled by Canvas implementation
      console.log(
        "📊 Legacy Chart.js method called - using Canvas implementation instead"
      );

      if (!trendsData || !trendsData.labels || !trendsData.data) {
        console.warn("⚠️ Invalid data received for canvas chart");
        return;
      }

      // Map to canvas chart update
      const timeRange = document.getElementById("time-range")?.value || "24";
      this.drawRealTimeChart(
        timeRange,
        trendsData.data,
        trendsData.labels,
        trendsData.period
      );
    }

    showLimitModal(device) {
      const modal = document.getElementById("limit-modal");
      const deviceNameInput = document.getElementById("device-name");

      if (modal && deviceNameInput) {
        deviceNameInput.value =
          device.charAt(0).toUpperCase() + device.slice(1);
        modal.classList.add("active");
      }
    }

    hideModal(modalId) {
      const modal = document.getElementById(modalId);
      if (modal) {
        modal.classList.remove("active");
      }
    }

    async handleSetLimit() {
      const deviceName = document.getElementById("device-name").value;
      const dailyLimit = document.getElementById("daily-limit").value;
      const monthlyLimit = document.getElementById("monthly-limit").value;

      try {
        const response = await fetch("/api/set-limit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            device: deviceName.toLowerCase(),
            limit: {
              daily: parseFloat(dailyLimit),
              monthly: parseFloat(monthlyLimit),
            },
          }),
        });

        if (response.ok) {
          const result = await response.json();
          this.showSuccess(result.message);
          this.hideModal("limit-modal");
        } else {
          throw new Error("Failed to set limit");
        }
      } catch (error) {
        console.error("Error setting limit:", error);
        this.showError("Failed to set device limit. Please try again.");
      }
    }

    async downloadData() {
      // Prevent double clicks
      const downloadBtn = document.getElementById("download-data-btn");
      if (downloadBtn.disabled) {
        console.log("🔒 Download already in progress, ignoring click");
        return;
      }

      try {
        // Disable button to prevent double downloads
        downloadBtn.disabled = true;
        downloadBtn.innerHTML =
          '<i class="fas fa-spinner fa-spin"></i> Exporting...';

        console.log("📥 Starting daily data export...");

        const response = await fetch("/api/export-daily-data");
        if (response.ok) {
          const blob = await response.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.style.display = "none";
          a.href = url;

          // Extract filename from response headers if available
          const contentDisposition = response.headers.get(
            "content-disposition"
          );
          let filename = `energy_data_year_2025_to_${
            new Date().toISOString().split("T")[0]
          }.csv`;
          if (contentDisposition) {
            const filenameMatch = contentDisposition.match(/filename=(.+)/);
            if (filenameMatch) {
              filename = filenameMatch[1].replace(/"/g, "");
            }
          }

          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);

          this.showSuccess("Daily energy data exported successfully");
          console.log("✅ Export completed successfully");
        } else {
          const errorData = await response.json();
          throw new Error(errorData.error || "Export failed");
        }
      } catch (error) {
        console.error("❌ Export error:", error);
        this.showError(`Failed to export data: ${error.message}`);
      } finally {
        // Re-enable button and restore original text
        downloadBtn.disabled = false;
        downloadBtn.innerHTML = '<i class="fas fa-download"></i> Export Data';
      }
    }

    highlightDeviceInChart(device) {
      // Add visual highlight effects for device in charts
      console.log(`Highlighting ${device} in charts`);
    }

    resetChartHighlight() {
      // Reset chart highlighting
      console.log("Reset chart highlighting");
    }

    showDeviceDetails(device) {
      // Show detailed information about the device
      console.log(`Show details for ${device}`);
    }

    updateConnectionStatus(status, isConnected) {
      const statusElement = document.getElementById("connection-status");
      if (statusElement) {
        statusElement.textContent = status;
        statusElement.className = isConnected
          ? "status-value connected"
          : "status-value disconnected";
      }
    }

    updateLastUpdateTime() {
      const lastUpdateElement = document.getElementById("last-update");
      if (lastUpdateElement) {
        lastUpdateElement.textContent = "Just now";
      }
    }

    showSuccess(message) {
      this.showNotification(message, "success");
    }

    showError(message) {
      this.showNotification(message, "error");
    }

    showNotification(message, type = "info") {
      // Create notification element
      const notification = document.createElement("div");
      notification.className = `toast-notification ${type}`;
      notification.innerHTML = `
            <i class="fas fa-${
              type === "success"
                ? "check-circle"
                : type === "error"
                ? "exclamation-circle"
                : "info-circle"
            }"></i>
            <span>${message}</span>
            <button class="toast-close"><i class="fas fa-times"></i></button>
        `;

      // Add to page
      document.body.appendChild(notification);

      // Auto remove
      setTimeout(() => {
        notification.remove();
      }, 5000);

      // Manual close
      notification
        .querySelector(".toast-close")
        .addEventListener("click", () => {
          notification.remove();
        });
    }

    initializeSettings() {
      // Notifications toggle
      const notificationsToggle = document.getElementById(
        "notifications-toggle"
      );
      if (notificationsToggle) {
        notificationsToggle.addEventListener("change", (e) => {
          const enabled = e.target.checked;
          console.log("Notifications:", enabled ? "enabled" : "disabled");
          this.showNotification(
            enabled ? "Notifications enabled" : "Notifications disabled",
            enabled ? "success" : "info"
          );
          // Store setting in localStorage
          localStorage.setItem("notifications-enabled", enabled);
        });

        // Load saved setting
        const savedNotifications = localStorage.getItem(
          "notifications-enabled"
        );
        if (savedNotifications !== null) {
          notificationsToggle.checked = savedNotifications === "true";
        }
      }

      // Update frequency selector
      const updateFrequency = document.getElementById("update-frequency");
      if (updateFrequency) {
        updateFrequency.addEventListener("change", (e) => {
          const frequency = parseInt(e.target.value);
          console.log("Update frequency changed to:", frequency, "seconds");
          this.showNotification(
            `Update frequency set to ${frequency} seconds`,
            "success"
          );

          // Store setting in localStorage
          localStorage.setItem("update-frequency", frequency);

          // Update the real-time update interval (if implemented)
          if (this.updateInterval) {
            clearInterval(this.updateInterval);
            this.updateInterval = setInterval(() => {
              this.fetchCurrentConsumption();
            }, frequency * 1000);
          }
        });

        // Load saved setting
        const savedFrequency = localStorage.getItem("update-frequency");
        if (savedFrequency !== null) {
          updateFrequency.value = savedFrequency;
        }
      }

      // Theme selector
      const themeSelector = document.getElementById("theme-selector");
      if (themeSelector) {
        themeSelector.addEventListener("change", (e) => {
          const theme = e.target.value;
          console.log("Theme changed to:", theme);
          this.showNotification(`Theme changed to ${theme}`, "success");

          // Store setting in localStorage
          localStorage.setItem("selected-theme", theme);

          // Apply theme to body
          this.applyTheme(theme);
        });

        // Load saved setting or default to 'dark-blue'
        const savedTheme =
          localStorage.getItem("selected-theme") || "dark-blue";
        themeSelector.value = savedTheme;
        this.applyTheme(savedTheme);
        console.log("🎨 Theme initialized on page load:", savedTheme);
      }

      // Export all data button
      const exportAllBtn = document.getElementById("export-all-data");
      if (exportAllBtn) {
        exportAllBtn.addEventListener("click", () => {
          console.log("Exporting all data...");
          this.exportAllData();
        });
      }

      // Clear data button
      const clearDataBtn = document.getElementById("clear-data");
      if (clearDataBtn) {
        clearDataBtn.addEventListener("click", () => {
          if (
            confirm(
              "Are you sure you want to clear all data? This action cannot be undone."
            )
          ) {
            console.log("Clearing all data...");
            this.clearAllData();
          }
        });
      }

      // Energy alert threshold
      const alertThreshold = document.getElementById("alert-threshold");
      if (alertThreshold) {
        alertThreshold.addEventListener("change", (e) => {
          const threshold = parseFloat(e.target.value);
          console.log("Energy alert threshold set to:", threshold, "kWh");
          this.showNotification(
            `Energy alert set for ${threshold} kWh daily usage`,
            "success"
          );

          // Store setting in localStorage
          localStorage.setItem("energy-alert-threshold", threshold);

          // Update alert system (if implemented)
          this.updateEnergyAlertThreshold(threshold);
        });

        // Load saved setting
        const savedThreshold = localStorage.getItem("energy-alert-threshold");
        if (savedThreshold !== null) {
          alertThreshold.value = savedThreshold;
        }
      }

      // Chart animations toggle
      const chartAnimations = document.getElementById("chart-animations");
      if (chartAnimations) {
        chartAnimations.addEventListener("change", (e) => {
          const enabled = e.target.checked;
          console.log("Chart animations:", enabled ? "enabled" : "disabled");
          this.showNotification(
            enabled ? "Chart animations enabled" : "Chart animations disabled",
            "info"
          );

          // Store setting in localStorage
          localStorage.setItem("chart-animations", enabled);

          // Apply to charts immediately
          this.toggleChartAnimations(enabled);
        });

        // Load saved setting
        const savedAnimations = localStorage.getItem("chart-animations");
        if (savedAnimations !== null) {
          chartAnimations.checked = savedAnimations === "true";
        }
      }

      // Chart color scheme
      const chartColorScheme = document.getElementById("chart-color-scheme");
      if (chartColorScheme) {
        chartColorScheme.addEventListener("change", (e) => {
          const scheme = e.target.value;
          console.log("Chart color scheme changed to:", scheme);
          this.showNotification(`Chart colors changed to ${scheme}`, "success");

          // Store setting in localStorage
          localStorage.setItem("chart-color-scheme", scheme);

          // Apply color scheme immediately
          this.applyChartColorScheme(scheme);
        });

        // Load saved setting
        const savedScheme = localStorage.getItem("chart-color-scheme");
        if (savedScheme) {
          chartColorScheme.value = savedScheme;
          this.applyChartColorScheme(savedScheme);
        }
      }
    }

    exportAllData() {
      // Create a comprehensive data export
      const exportData = {
        timestamp: new Date().toISOString(),
        settings: {
          notifications:
            localStorage.getItem("notifications-enabled") === "true",
          updateFrequency: localStorage.getItem("update-frequency") || "5",
          theme: localStorage.getItem("selected-theme") || "dark-blue",
        },
        currentData: this.currentData,
        exportedAt: new Date().toLocaleString(),
      };

      // Create and download file
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `energy-data-export-${
        new Date().toISOString().split("T")[0]
      }.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      this.showNotification("All data exported successfully", "success");
    }

    clearAllData() {
      // Clear localStorage settings
      localStorage.removeItem("notifications-enabled");
      localStorage.removeItem("update-frequency");
      localStorage.removeItem("selected-theme");

      // Reset UI elements
      const notificationsToggle = document.getElementById(
        "notifications-toggle"
      );
      const updateFrequency = document.getElementById("update-frequency");
      const themeSelector = document.getElementById("theme-selector");

      if (notificationsToggle) notificationsToggle.checked = true;
      if (updateFrequency) updateFrequency.value = "5";
      if (themeSelector) themeSelector.value = "dark-blue";

      // Reset theme
      document.body.className = "";

      this.showNotification("All data cleared successfully", "success");
    }

    applyTheme(theme) {
      console.log("🎨 Applying theme:", theme);

      // Remove any existing theme classes
      document.body.classList.remove(
        "theme-dark-blue",
        "theme-dark",
        "theme-light"
      );
      console.log("🗑️ Removed existing theme classes");

      // Force a small delay to ensure class removal takes effect
      setTimeout(() => {
        // Apply theme class for all themes (including dark-blue)
        if (theme) {
          const themeClass = `theme-${theme}`;
          document.body.classList.add(themeClass);
          console.log("✅ Added theme class:", themeClass);
        } else {
          // Default to dark-blue if no theme specified
          document.body.classList.add("theme-dark-blue");
          console.log("📘 Applied default dark-blue theme");
        }

        // Force reflow to ensure styles are applied
        document.body.offsetHeight;

        // Debug: show current body classes
        console.log("📋 Current body classes:", document.body.className);

        // Debug: check if CSS variables are being applied
        const computedStyle = window.getComputedStyle(document.body);
        console.log(
          "🎨 Current --primary-dark:",
          computedStyle.getPropertyValue("--primary-dark")
        );
        console.log(
          "🎨 Current --text-primary:",
          computedStyle.getPropertyValue("--text-primary")
        );
        console.log(
          "🎨 Current background:",
          computedStyle.getPropertyValue("background")
        );
      }, 10);
    }

    // Settings helper methods
    updateEnergyAlertThreshold(threshold) {
      // Store threshold for future alert checking
      this.energyAlertThreshold = threshold;

      // Check current consumption against threshold
      if (this.currentData && this.currentData.daily_total > threshold) {
        this.showNotification(
          `⚠️ Energy usage (${this.currentData.daily_total.toFixed(
            1
          )} kWh) exceeds your limit!`,
          "error"
        );
      }
    }

    toggleChartAnimations(enabled) {
      // Canvas-based charts don't use Chart.js animations
      console.log(
        "📊 Chart animations setting:",
        enabled ? "enabled" : "disabled"
      );
      // Store for future canvas animation implementations
      this.chartAnimationsEnabled = enabled;
    }

    applyChartColorScheme(scheme) {
      const colorSchemes = {
        blue: {
          primary: "#3b82f6",
          secondary: "#60a5fa",
          tertiary: "#93c5fd",
          background: "rgba(59, 130, 246, 0.1)",
        },
        green: {
          primary: "#10b981",
          secondary: "#34d399",
          tertiary: "#6ee7b7",
          background: "rgba(16, 185, 129, 0.1)",
        },
        purple: {
          primary: "#8b5cf6",
          secondary: "#a78bfa",
          tertiary: "#c4b5fd",
          background: "rgba(139, 92, 246, 0.1)",
        },
        orange: {
          primary: "#f59e0b",
          secondary: "#fbbf24",
          tertiary: "#fde047",
          background: "rgba(245, 158, 11, 0.1)",
        },
      };

      const colors = colorSchemes[scheme] || colorSchemes.blue;

      // Store colors for canvas chart implementations
      this.chartColorScheme = colors;

      // Update CSS variables for device colors
      const root = document.documentElement;
      root.style.setProperty("--accent-blue", colors.primary);
      root.style.setProperty("--light-blue", colors.secondary);

      // Redraw current chart with new colors
      const timeRange = document.getElementById("time-range")?.value || "24";
      if (this.charts.consumption) {
        this.loadRealTimeChartData(timeRange);
      }
    }

    // Daily Energy Usage Tracking Methods
    startDailyEnergyTracking() {
      console.log("⚡ Starting daily energy usage tracking...");

      // Load initial daily usage immediately
      setTimeout(() => {
        this.updateDailyEnergyUsage();
      }, 500);

      // Also call it again after 2 seconds to make sure it works
      setTimeout(() => {
        this.updateDailyEnergyUsage();
      }, 2000);

      // Set up interval to update every 15 seconds for testing
      this.dailyEnergyInterval = setInterval(() => {
        this.updateDailyEnergyUsage();
      }, 15000); // Update every 15 seconds for testing

      console.log("✅ Daily energy tracking started");
    }

    async updateDailyEnergyUsage() {
      try {
        console.log("⚡ Fetching daily energy usage...");

        // Check if the element exists first
        const currentUsageElement = document.getElementById("current-usage");
        if (!currentUsageElement) {
          console.error("❌ Element #current-usage not found in DOM");
          return;
        }

        console.log("✅ Found current-usage element:", currentUsageElement);

        const response = await fetch("/api/daily-energy-usage");
        if (!response.ok) {
          throw new Error(`API call failed: ${response.status}`);
        }

        const dailyData = await response.json();
        console.log("📊 Daily energy data received:", dailyData);

        // Update the UI element - Step 1: Display raw CSV data
        if (dailyData.raw_value !== undefined) {
          // For now, just display the raw power value from CSV
          const rawValue = dailyData.raw_value.toFixed(3);
          currentUsageElement.textContent = `${rawValue} kW (raw)`;

          // Add visual feedback for updates
          currentUsageElement.classList.add("updated");
          setTimeout(() => {
            currentUsageElement.classList.remove("updated");
          }, 500);

          // Store the last update time
          this.lastDailyUpdate = Date.now();

          console.log(`✅ Raw CSV data updated: ${rawValue} kW`);
          console.log("📊 Full data received:", dailyData);

          // Show detailed info in console for debugging
          if (dailyData.status === "success") {
            console.log(`📍 Current time: ${dailyData.current_time}`);
            console.log(`📊 CSV row index: ${dailyData.csv_row_index}`);
            console.log(`📈 Total CSV rows: ${dailyData.total_csv_rows}`);
            console.log(`⚡ Raw power: ${dailyData.raw_power_kw} kW`);
          }
        } else if (dailyData.status === "error") {
          currentUsageElement.textContent = "CSV Error";
          console.error("❌ CSV Data Error:", dailyData.message);
          console.error("❌ Error details:", dailyData.error_details);
        }
      } catch (error) {
        console.error("❌ Failed to update daily energy usage:", error);

        // Show error state in UI
        const currentUsageElement = document.getElementById("current-usage");
        if (currentUsageElement) {
          currentUsageElement.textContent = "Error loading";
          currentUsageElement.classList.add("error");
          setTimeout(() => {
            currentUsageElement.classList.remove("error");
          }, 2000);
        }
      }
    }

    checkDailyUsageNotifications(dailyEnergyKwh) {
      // Get saved energy alert threshold
      const savedThreshold = localStorage.getItem("energy-alert-threshold");
      const threshold = savedThreshold ? parseFloat(savedThreshold) : null;

      if (threshold && dailyEnergyKwh > threshold) {
        // Check if we haven't already sent this alert today
        const lastAlertDate = localStorage.getItem("daily-usage-alert-date");
        const today = new Date().toDateString();

        if (lastAlertDate !== today) {
          this.addNotification({
            type: "warning",
            title: "Daily Energy Limit Exceeded",
            message: `Today's usage (${dailyEnergyKwh.toFixed(
              3
            )} kWh) has exceeded your daily limit of ${threshold} kWh`,
            priority: "high",
          });

          // Mark that we've sent the alert for today
          localStorage.setItem("daily-usage-alert-date", today);
        }
      }

      // Positive reinforcement for low usage
      if (dailyEnergyKwh > 0 && dailyEnergyKwh < 5 && Math.random() < 0.1) {
        const now = new Date();
        const hour = now.getHours();

        // Only show positive reinforcement after 6 PM when usage is more meaningful
        if (hour >= 18) {
          this.addNotification({
            type: "success",
            title: "Great Energy Conservation!",
            message: `Excellent! You've used only ${dailyEnergyKwh.toFixed(
              3
            )} kWh today. Keep it up!`,
            priority: "low",
          });
        }
      }
    }

    stopDailyEnergyTracking() {
      if (this.dailyEnergyInterval) {
        clearInterval(this.dailyEnergyInterval);
        this.dailyEnergyInterval = null;
        console.log("🛑 Daily energy tracking stopped");
      }
    }
  }

  // Initialize app when DOM is loaded
  document.addEventListener("DOMContentLoaded", () => {
    new PowerPlayApp();
  });

  // Add toast notification styles
  const style = document.createElement("style");
  style.textContent = `
    .toast-notification {
        position: fixed;
        top: 20px;
        right: 20px;
        background: var(--glass-bg);
        border: 1px solid var(--border-color);
        border-radius: 12px;
        padding: 1rem;
        display: flex;
        align-items: center;
        gap: 12px;
        z-index: 3000;
        min-width: 300px;
        backdrop-filter: blur(10px);
        animation: slideInRight 0.3s ease;
    }
    
    .toast-notification.success {
        border-color: var(--success-green);
        color: var(--success-green);
    }
    
    .toast-notification.error {
        border-color: var(--error-red);
        color: var(--error-red);
    }
    
    .toast-notification.info {
        border-color: var(--accent-blue);
        color: var(--accent-blue);
    }
    
    .toast-close {
        background: none;
        border: none;
        color: inherit;
        cursor: pointer;
        margin-left: auto;
        padding: 0.25rem;
        border-radius: 4px;
    }
    
    .toast-close:hover {
        background: rgba(255, 255, 255, 0.1);
    }
    
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    
    /* Daily Energy Usage Update Animation */
    #current-usage.updated {
        animation: pulseGreen 0.5s ease;
    }
    
    #current-usage.error {
        color: var(--error-red) !important;
        animation: pulseRed 0.5s ease;
    }
    
    @keyframes pulseGreen {
        0% { transform: scale(1); color: inherit; }
        50% { transform: scale(1.05); color: var(--success-green); }
        100% { transform: scale(1); color: inherit; }
    }
    
    @keyframes pulseRed {
        0% { transform: scale(1); }
        50% { transform: scale(1.05); }
        100% { transform: scale(1); }
    }
`;
  document.head.appendChild(style);
} // End of if statement to prevent duplicate loading

// Standalone function to update daily energy - works without class instance
async function updateDailyEnergyStandalone() {
  try {
    console.log("🔧 STANDALONE: Fetching daily energy usage...");

    const element = document.getElementById("current-usage");
    if (!element) {
      console.error("❌ STANDALONE: Element #current-usage not found");
      return;
    }

    const response = await fetch("/api/daily-energy-usage");
    if (!response.ok) {
      throw new Error(`API failed: ${response.status}`);
    }

    const data = await response.json();
    console.log("📊 STANDALONE: Data received:", data);

    if (data.daily_energy_kwh !== undefined) {
      const dailyEnergy = data.daily_energy_kwh.toFixed(3);
      element.textContent = `${dailyEnergy} kWh`;
      element.style.color = "#10b981"; // Green to show it worked
      console.log(`✅ STANDALONE: Updated to ${dailyEnergy} kWh`);
      console.log(
        `📊 STANDALONE: Minutes processed: ${data.minutes_processed}`
      );
      console.log(`📊 STANDALONE: Current power: ${data.current_power_kw} kW`);
      console.log(`📊 STANDALONE: Formula used: ${data.formula_used}`);
    } else if (data.status === "error") {
      element.textContent = "CSV Error";
      element.style.color = "#ef4444"; // Red for error
      console.error("❌ STANDALONE: CSV Error:", data.message);
    }
  } catch (error) {
    console.error("❌ STANDALONE: Error:", error);
    const element = document.getElementById("current-usage");
    if (element) {
      element.textContent = "Fetch Error";
      element.style.color = "#ef4444";
    }
  }
}

// Call the standalone function immediately when script loads
document.addEventListener("DOMContentLoaded", () => {
  console.log("🔧 DOM loaded, calling standalone daily energy update...");
  setTimeout(() => {
    updateDailyEnergyStandalone();
  }, 2000);

  // Update every minute (60 seconds) as requested
  setInterval(() => {
    updateDailyEnergyStandalone();
  }, 60000);
});

// Make it globally available for testing
window.updateDailyEnergyStandalone = updateDailyEnergyStandalone;
